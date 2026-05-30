// OpStreamFormSession — the TypeScript port of OpStream.BlazorComponents'
// CollabForm logic. It speaks the *form* document protocol (DocumentType "form"):
// ops are keyed by `fieldName`, the snapshot lives under `fields`, and awareness
// carries { name, color, lastAction, editingField, lastActionAt }.
//
// It owns the SignalR transport + handshake and exposes a tiny callback surface so
// the React <CollabForm> (or any framework) only has to map fieldName <-> the DOM.
//
// Wire-compatible with the C# CollabForm and the OpStream server's form handler,
// so a Blazor tab and a React tab edit the same document live.

import * as signalR from "@microsoft/signalr";

export type CollabStatus = "connecting" | "online" | "offline" | "error";

export interface Peer {
  /** Server connection id (awareness key). */
  peerId: string;
  name: string;
  color: string;
  lastAction: string;
  editingField: string;
}

export interface OpStreamFormOptions {
  /** SignalR hub URL. Defaults to "/collab". */
  hubUrl?: string;
  documentId: string;
  /** Defaults to "form" — keep it to interop with the Blazor form handler. */
  documentType?: string;
  /** Display name others see. Defaults to "Anonymous". */
  name?: string;
  /** Override the auto-picked color. */
  color?: string;
  /** Override the generated app peer id. */
  peerId?: string;
  presenceHeartbeatMs?: number;

  /** A field value arrived (from the snapshot or a remote op). */
  onField?: (fieldName: string, value: unknown, ctx: { fromSnapshot: boolean }) => void;
  /** Roster changed. */
  onPeers?: (peers: Peer[]) => void;
  /** Connection status changed. */
  onStatus?: (status: CollabStatus, message: string) => void;
  /** Human-readable last activity line ("Ana edited Email"). */
  onActivity?: (text: string) => void;
  /** Server revision advanced. */
  onRevision?: (revision: number) => void;
}

const PALETTE = [
  "#e57373", "#64b5f6", "#81c784", "#ffb74d", "#ba68c8", "#4db6ac",
  "#f06292", "#9575cd", "#7986cb", "#a1887f", "#90a4ae", "#dce775",
];

export function pickColor(seed: string): string {
  let hash = 17;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

/** "firstName" -> "First Name" — mirrors CollabForm.Humanize. */
export function humanize(name: string): string {
  let out = "";
  for (let i = 0; i < name.length; i++) {
    const c = name[i];
    if (i > 0 && c >= "A" && c <= "Z" && !(name[i - 1] >= "A" && name[i - 1] <= "Z")) out += " ";
    out += i === 0 ? c.toUpperCase() : c;
  }
  return out;
}

// SignalR's JSON hub protocol sends byte[] params as base64. Ops travel as
// base64(JSON); the snapshot arrives the same way.
const b64ToUtf8 = (b64: string): string =>
  new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

const utf8ToB64 = (str: string): string => {
  const arr = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin);
};

const randomPeerId = () => "peer-" + Math.random().toString(36).slice(2, 10);
const noop = () => {};

interface AwarenessPayload {
  name: string;
  color: string;
  lastAction: string;
  editingField: string;
  lastActionAt: string;
}

export class OpStreamFormSession {
  readonly hubUrl: string;
  readonly documentId: string;
  readonly documentType: string;
  readonly peerId: string;
  name: string;
  color: string;

  revision = 0;
  joined = false;

  private readonly heartbeatMs: number;
  private readonly onField: NonNullable<OpStreamFormOptions["onField"]>;
  private readonly onPeers: NonNullable<OpStreamFormOptions["onPeers"]>;
  private readonly onStatus: NonNullable<OpStreamFormOptions["onStatus"]>;
  private readonly onActivity: NonNullable<OpStreamFormOptions["onActivity"]>;
  private readonly onRevision: NonNullable<OpStreamFormOptions["onRevision"]>;

  private connection: signalR.HubConnection | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private editingField = "";
  private readonly peers = new Map<string, Peer>();

  constructor(opts: OpStreamFormOptions) {
    this.hubUrl = opts.hubUrl || "/collab";
    this.documentId = opts.documentId;
    this.documentType = opts.documentType || "form";
    this.peerId = opts.peerId || randomPeerId();
    this.name = opts.name?.trim() || "Anonymous";
    this.color = opts.color || pickColor(this.name);
    this.heartbeatMs = opts.presenceHeartbeatMs ?? 8000;

    this.onField = opts.onField || noop;
    this.onPeers = opts.onPeers || noop;
    this.onStatus = opts.onStatus || noop;
    this.onActivity = opts.onActivity || noop;
    this.onRevision = opts.onRevision || noop;
  }

  getPeers(): Peer[] {
    return [...this.peers.values()];
  }

  /** The remote peer currently editing a field, or null (mirrors EditorOf). */
  editorOf(fieldName: string): Peer | null {
    for (const p of this.peers.values()) {
      if (p.editingField === fieldName) return p;
    }
    return null;
  }

  // ── lifecycle ──────────────────────────────────────────────────────────────
  async connect(): Promise<void> {
    this.onStatus("connecting", "Connecting…");
    const conn = new signalR.HubConnectionBuilder()
      .withUrl(this.hubUrl)
      .withAutomaticReconnect()
      .build();
    this.connection = conn;

    conn.on("ReceiveOp", (payload: string, revision: number) => {
      this.revision = revision;
      this.onRevision(revision);
      this.applyBatch(JSON.parse(b64ToUtf8(payload)), false);
    });
    conn.on("ReceiveAwarenessUpdate", (state: unknown) => this.applyAwareness(state));
    conn.on("PeerDisconnected", (connId: string) => this.peerGone(connId));
    conn.onreconnecting(() => this.onStatus("connecting", "Reconnecting…"));
    conn.onreconnected(() => this.onStatus("online", "Connected"));
    conn.onclose((err) => {
      this.joined = false;
      this.onStatus("offline", err ? `Disconnected: ${err.message}` : "Disconnected");
    });

    try {
      await conn.start();
      const join = await conn.invoke("JoinDocument", this.documentId, this.documentType, 1);
      this.revision = join.revision ?? join.Revision ?? 0;
      this.onRevision(this.revision);

      this.loadSnapshot(join.snapshot ?? join.Snapshot);
      const aw = join.currentAwareness ?? join.CurrentAwareness ?? join.awareness ?? [];
      for (const s of aw) this.applyAwareness(s);

      this.joined = true;
      this.onStatus("online", "Connected");

      await this.publishAwareness("joined");
      this.heartbeat = setInterval(() => this.publishAwareness(""), this.heartbeatMs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.onStatus("error", `Error: ${msg}`);
    }
  }

  async dispose(): Promise<void> {
    if (this.heartbeat) {
      clearInterval(this.heartbeat);
      this.heartbeat = null;
    }
    if (this.connection) {
      try {
        await this.connection.stop();
      } catch {
        /* ignore */
      }
      this.connection = null;
    }
  }

  // ── local field edit → server ───────────────────────────────────────────────
  async sendField(fieldName: string, value: unknown): Promise<void> {
    if (!this.joined || !this.connection) return;

    const isEmpty = value === null || value === undefined || value === "";
    const op: Record<string, unknown> = {
      $type: isEmpty ? "clr" : "set",
      fieldName,
      timestamp: Date.now(),
      peerId: this.peerId,
    };
    if (!isEmpty) op.value = value;

    const payload = utf8ToB64(JSON.stringify({ operations: [op] }));
    try {
      const r = await this.connection.invoke("SendOp", this.documentId, payload, this.revision);
      if (r && (r.success ?? r.Success)) {
        this.revision = r.newRevision ?? r.NewRevision;
        this.onRevision(this.revision);
        await this.publishAwareness(`edited ${humanize(fieldName)}`);
      } else {
        console.error("[opstream] SendOp rejected:", r && (r.errorMessage ?? r.ErrorMessage));
      }
    } catch (err) {
      console.error("[opstream] SendOp failed:", err);
    }
  }

  // ── server → fields ───────────────────────────────────────────────────────────
  private loadSnapshot(snapshotB64?: string | null): void {
    if (!snapshotB64) return;
    const doc = JSON.parse(b64ToUtf8(snapshotB64));
    const fields = doc.fields ?? doc.Fields;
    if (!fields) return;
    for (const [name, entry] of Object.entries<any>(fields)) {
      const value = entry && (entry.value ?? entry.Value);
      this.onField(name, value ?? "", { fromSnapshot: true });
    }
  }

  private applyBatch(batch: any, fromSnapshot: boolean): void {
    for (const op of batch.operations ?? batch.Operations ?? []) {
      const fieldName = op.fieldName ?? op.FieldName;
      if (!fieldName) continue;
      const hasValue = "value" in op || "Value" in op;
      const value = hasValue ? op.value ?? op.Value : "";
      this.onField(fieldName, value, { fromSnapshot });
    }
  }

  // ── focus locks ────────────────────────────────────────────────────────────────
  async notifyFocus(fieldName: string): Promise<void> {
    this.editingField = fieldName;
    await this.publishAwareness(`is editing ${humanize(fieldName)}`);
  }

  async notifyBlur(fieldName: string): Promise<void> {
    if (this.editingField === fieldName) this.editingField = "";
    await this.publishAwareness("");
  }

  // ── awareness ────────────────────────────────────────────────────────────────
  private async publishAwareness(action: string): Promise<void> {
    if (!this.connection) return;
    const data: AwarenessPayload = {
      name: this.name,
      color: this.color,
      lastAction: action,
      editingField: this.editingField,
      lastActionAt: new Date().toISOString(),
    };
    try {
      await this.connection.invoke("UpdateAwareness", this.documentId, data);
    } catch (err) {
      console.warn("[opstream] UpdateAwareness failed:", err);
    }
  }

  private applyAwareness(state: any): void {
    // SignalR pushes one state; the join handshake gives an array — normalize.
    if (Array.isArray(state)) {
      for (const s of state) this.applyAwareness(s);
      return;
    }
    const connId: string = state?.peerId ?? state?.PeerId;
    if (!connId) return;
    const raw = state?.data ?? state?.Data ?? state;
    let payload: Partial<AwarenessPayload> = {};
    try {
      payload = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      /* tolerate */
    }

    const peer: Peer = {
      peerId: connId,
      name: payload.name ?? "anonymous",
      color: payload.color ?? "#888",
      lastAction: payload.lastAction ?? "",
      editingField: payload.editingField ?? "",
    };
    this.peers.set(connId, peer);
    if (peer.lastAction) this.onActivity(`${peer.name} ${peer.lastAction}`);
    this.onPeers(this.getPeers());
  }

  private peerGone(connId: string): void {
    if (this.peers.delete(connId)) this.onPeers(this.getPeers());
  }
}
