// <CollabForm> — wrap a plain form once and it becomes collaborative.
//
// This is the React analogue of OpStream.BlazorComponents' CollabForm + CollabField.
// Blazor gets "wrap once" via component shadowing; React gets it via *event
// delegation*: CollabForm listens for input/focusin/focusout bubbling up from its
// subtree, reads each control's `name`, and syncs it. You change nothing per field.
//
//   <CollabForm documentId="customer-profile">
//     <form>
//       <input name="firstName" defaultValue="" />
//       <input name="email" type="email" defaultValue="" />
//     </form>
//   </CollabForm>
//
// Fields should be *uncontrolled* (defaultValue / no value prop): CollabForm writes
// remote values straight into the DOM nodes, just like the Blazor inputs re-render
// from the shared EditContext.

import { useEffect, useRef, useState } from "react";
import {
  OpStreamFormSession,
  type CollabStatus,
  type OpStreamFormOptions,
  type Peer,
} from "./session";
import { injectStyles } from "./styles";

export interface CollabFormProps
  extends Pick<
    OpStreamFormOptions,
    "hubUrl" | "documentId" | "documentType" | "name" | "color" | "peerId" | "presenceHeartbeatMs"
  > {
  /** Form markup. Controls must carry a `name`. */
  children: React.ReactNode;
  /** Show the status / peers / revision bar. Default true. */
  showBar?: boolean;
  /** Called whenever a remote op or the snapshot changes a field. */
  onModelChange?: (fieldName: string, value: unknown) => void;
  /** If no `name` is given, CollabForm prompts once. Pass false to skip the prompt. */
  promptForName?: boolean;
  className?: string;
}

function controlValue(el: Element): unknown {
  if (el instanceof HTMLInputElement) {
    if (el.type === "checkbox") return el.checked;
    if (el.type === "radio") return el.checked ? el.value : undefined;
    return el.value;
  }
  if (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) return el.value;
  return undefined;
}

function writeValue(root: HTMLElement, name: string, value: unknown): void {
  const nodes = root.querySelectorAll<HTMLElement>(`[name="${CSS.escape(name)}"]`);
  for (const el of Array.from(nodes)) {
    if (el instanceof HTMLInputElement) {
      if (el.type === "checkbox") el.checked = value === true || value === "true";
      else if (el.type === "radio") el.checked = el.value === String(value);
      else if (document.activeElement !== el) el.value = value == null ? "" : String(value);
    } else if (
      (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) &&
      document.activeElement !== el
    ) {
      el.value = value == null ? "" : String(value);
    }
  }
}

export function CollabForm({
  children,
  showBar = true,
  onModelChange,
  promptForName = true,
  className,
  ...sessionOpts
}: CollabFormProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<OpStreamFormSession | null>(null);

  const [status, setStatus] = useState<CollabStatus>("connecting");
  const [statusMessage, setStatusMessage] = useState("Connecting…");
  const [revision, setRevision] = useState(0);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [activity, setActivity] = useState("");
  const [me, setMe] = useState<{ name: string; color: string } | null>(null);

  useEffect(() => {
    injectStyles();
    const root = rootRef.current;
    if (!root) return;

    let name = sessionOpts.name;
    if (!name && promptForName && typeof window !== "undefined") {
      // Some embedded webviews/sandboxes block prompt() and throw — never let
      // picking a name take the whole form down.
      try {
        name = window.prompt("What name should others see?", "") || "Anonymous";
      } catch {
        name = "Anonymous";
      }
    }

    const session = new OpStreamFormSession({
      ...sessionOpts,
      name,
      onStatus: (s, msg) => {
        setStatus(s);
        setStatusMessage(msg);
      },
      onRevision: setRevision,
      onActivity: setActivity,
      onPeers: (p) => {
        setPeers(p);
        applyLocks(root, p, session);
      },
      onField: (fieldName, value) => {
        writeValue(root, fieldName, value);
        onModelChange?.(fieldName, value);
      },
    });
    sessionRef.current = session;
    setMe({ name: session.name, color: session.color });

    // Event delegation — the whole point. No per-field wiring.
    const onInput = (e: Event) => {
      const t = e.target as Element | null;
      const fieldName = t?.getAttribute?.("name");
      if (!fieldName) return;
      const v = controlValue(t!);
      if (v !== undefined) session.sendField(fieldName, v);
    };
    const onFocusIn = (e: Event) => {
      const fieldName = (e.target as Element | null)?.getAttribute?.("name");
      if (fieldName) session.notifyFocus(fieldName);
    };
    const onFocusOut = (e: Event) => {
      const fieldName = (e.target as Element | null)?.getAttribute?.("name");
      if (fieldName) session.notifyBlur(fieldName);
    };

    root.addEventListener("input", onInput);
    root.addEventListener("change", onInput);
    root.addEventListener("focusin", onFocusIn);
    root.addEventListener("focusout", onFocusOut);

    session.connect();

    return () => {
      root.removeEventListener("input", onInput);
      root.removeEventListener("change", onInput);
      root.removeEventListener("focusin", onFocusIn);
      root.removeEventListener("focusout", onFocusOut);
      session.dispose();
      sessionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionOpts.documentId, sessionOpts.hubUrl]);

  const joined = status === "online";

  return (
    <div className={className}>
      {showBar && (
        <div className="opstream-bar">
          <span className={`opstream-status ${joined ? "ok" : "wait"}`}>{statusMessage}</span>
          <span className="opstream-rev">
            doc: <code>{sessionOpts.documentId}</code> · rev: <code>{revision}</code>
          </span>
          <span className="opstream-peers">
            {peers.map((p) => (
              <span key={p.peerId} className="peer-dot" style={{ background: p.color }} title={p.name} />
            ))}
            {me && joined && (
              <span
                className="peer-dot me"
                style={{ background: me.color, color: me.color }}
                title={`${me.name} (you)`}
              />
            )}
          </span>
          {activity && <span className="opstream-activity">{activity}</span>}
        </div>
      )}
      <div ref={rootRef} className={`opstream-fieldset ${joined ? "" : "opstream-disabled"}`}>
        {children}
      </div>
    </div>
  );
}

// Disable + badge the fields a remote peer is editing (the soft lock).
function applyLocks(root: HTMLElement, peers: Peer[], session: OpStreamFormSession): void {
  const locked = new Map<string, Peer>();
  for (const p of peers) {
    if (p.editingField) locked.set(p.editingField, p);
  }

  // Clear stale badges/disables we previously set.
  root.querySelectorAll<HTMLElement>("[data-opstream-locked]").forEach((el) => {
    const field = el.getAttribute("data-opstream-locked")!;
    if (!locked.has(field)) {
      el.removeAttribute("data-opstream-locked");
      el.style.removeProperty("--lock-color");
      el.classList.remove("opstream-field-locked");
      el.querySelector(":scope > .opstream-lock-badge")?.remove();
      el.querySelectorAll<HTMLElement>("input,select,textarea").forEach((c) => {
        if (c.dataset.opstreamLockedDisabled) {
          (c as HTMLInputElement).disabled = false;
          delete c.dataset.opstreamLockedDisabled;
        }
      });
    }
  });

  for (const [field, peer] of locked) {
    const control = root.querySelector<HTMLElement>(`[name="${CSS.escape(field)}"]`);
    if (!control) continue;
    const wrapper = (control.closest("[data-collab-field]") as HTMLElement) || control.parentElement;
    if (!wrapper) continue;

    wrapper.setAttribute("data-opstream-locked", field);
    wrapper.classList.add("opstream-field-locked");
    wrapper.style.setProperty("--lock-color", peer.color);

    if (!wrapper.querySelector(":scope > .opstream-lock-badge")) {
      const badge = document.createElement("span");
      badge.className = "opstream-lock-badge";
      badge.style.background = peer.color;
      badge.textContent = `${peer.name} is editing…`;
      wrapper.insertBefore(badge, wrapper.firstChild);
    } else {
      const badge = wrapper.querySelector<HTMLElement>(":scope > .opstream-lock-badge")!;
      badge.style.background = peer.color;
      badge.textContent = `${peer.name} is editing…`;
    }

    wrapper.querySelectorAll<HTMLInputElement>("input,select,textarea").forEach((c) => {
      if (!c.disabled) {
        c.disabled = true;
        c.dataset.opstreamLockedDisabled = "1";
      }
    });
  }
  void session;
}
