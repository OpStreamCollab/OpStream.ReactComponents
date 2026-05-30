# opstream-react

Collaborative form components for **React**, powered by [OpStream](https://github.com/OpStreamCollab/OpStream).

Wrap a plain form **once** with `<CollabForm>` and every named field becomes
real-time multiplayer — live value sync, presence, and soft locks — with **no
per-field wiring**. It's the React counterpart of
[`OpStream.BlazorComponents`](https://github.com/OpStreamCollab/OpStream.BlazorComponents),
and it speaks the same wire protocol, so a Blazor tab and a React tab can edit the
**same document** side by side.

## How it stays "wrap once"

Blazor gets drop-in collaboration through *component shadowing*: a single `@using`
makes every `<InputText>` resolve to the collaborative version, so existing markup
is untouched.

React has no name-based component resolution, so `opstream-react` uses the idiomatic
equivalent — **event delegation**. `<CollabForm>` listens for `input` / `focusin` /
`focusout` bubbling up from its subtree, reads each control's `name`, and syncs it.
You don't wrap or rename a single field.

> Use **uncontrolled** inputs (`defaultValue`, no `value` prop). `CollabForm` writes
> remote values straight into the DOM nodes, exactly like the Blazor inputs
> re-render from the shared `EditContext`.

## Install

```bash
npm install opstream-react @microsoft/signalr
```

`react` / `react-dom` are peer dependencies.

## Usage

```tsx
import { CollabForm } from "opstream-react";

function CustomerForm() {
  return (
    <CollabForm documentId="customer-profile" hubUrl="/collab">
      <form>
        <input name="firstName" defaultValue="" />
        <input name="email" type="email" defaultValue="" />
        <select name="state" defaultValue="">
          <option value="">Select…</option>
          <option value="CA">California</option>
        </select>
        <textarea name="notes" defaultValue="" />
        <input name="isSubscribed" type="checkbox" defaultChecked />
        <button type="submit">Save</button>
      </form>
    </CollabForm>
  );
}
```

That's it. Open the page in two tabs — typing in one updates the other, peer dots
appear in the status bar, and a field a remote peer is focused on shows a colored
"… is editing" badge and locks until they leave.

## `<CollabForm>` props

| Prop | Default | Description |
| --- | --- | --- |
| `documentId` *(required)* | — | Shared document id. |
| `hubUrl` | `"/collab"` | OpStream SignalR hub URL. |
| `documentType` | `"form"` | Keep it to interop with the Blazor form handler. |
| `name` | prompts once | Display name others see. |
| `color` | hashed from name | Presence color. |
| `showBar` | `true` | Show the status / peers / revision bar. |
| `promptForName` | `true` | Prompt for a name if `name` is omitted. |
| `onModelChange` | — | `(fieldName, value)` on every remote/snapshot change. |

## Advanced

The transport + protocol live in `OpStreamFormSession`, exported for non-`<form>`
UIs (custom widgets, headless integrations):

```ts
import { OpStreamFormSession } from "opstream-react";

const session = new OpStreamFormSession({
  documentId: "customer-profile",
  onField: (name, value) => { /* apply to your widget */ },
  onPeers: (peers) => { /* render roster */ },
});
await session.connect();
session.sendField("email", "a@b.com");
```

## Run the demo

```bash
# 1. start an OpStream server on http://localhost:5555 (see the OpStream repo)
cd example
npm install
npm run dev   # http://localhost:5175 — the /collab calls are proxied to :5555
```

## License

MIT © jvera71
