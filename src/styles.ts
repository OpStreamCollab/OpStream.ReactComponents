// Minimal scoped styles, injected once. Mirrors the look of the Blazor CollabForm
// (status bar, peer dots, soft-lock badge/outline).

let injected = false;

const CSS = `
.opstream-bar {
  display: flex; align-items: center; flex-wrap: wrap; gap: 0.75rem;
  padding: 0.5rem 0.75rem; margin-bottom: 1.5rem;
  background: #f6f8fa; border: 1px solid #e0e0e0; border-radius: 8px;
  font-size: 0.85rem; color: #555;
}
.opstream-status { font-weight: 600; padding: 0.15rem 0.5rem; border-radius: 999px; }
.opstream-status.ok { background: #d4edda; color: #155724; }
.opstream-status.wait { background: #fff3cd; color: #856404; }
.opstream-rev code { color: #007bff; }
.opstream-peers { display: flex; align-items: center; gap: 0.3rem; }
.opstream-peers .peer-dot {
  width: 12px; height: 12px; border-radius: 50%;
  display: inline-block; border: 1px solid rgba(0,0,0,0.15);
}
.opstream-peers .peer-dot.me { box-shadow: 0 0 0 2px #fff, 0 0 0 3px currentColor; }
.opstream-activity { margin-left: auto; font-style: italic; color: #888; }

.opstream-disabled { opacity: 0.6; pointer-events: none; }

.opstream-field-locked {
  position: relative;
  border: 2px solid var(--lock-color, #888) !important;
  border-radius: 8px;
  background-color: color-mix(in srgb, var(--lock-color, #888) 8%, transparent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--lock-color, #888) 25%, transparent);
}
.opstream-lock-badge {
  display: inline-block;
  font-size: 0.72rem; font-weight: 600; color: #fff;
  padding: 0.1rem 0.5rem; border-radius: 999px; white-space: nowrap;
  margin-bottom: 0.3rem;
}
`;

export function injectStyles(): void {
  if (injected || typeof document === "undefined") return;
  injected = true;
  const style = document.createElement("style");
  style.setAttribute("data-opstream", "react");
  style.textContent = CSS;
  document.head.appendChild(style);
}
