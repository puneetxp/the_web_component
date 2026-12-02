# the web components

Framework-free custom elements (plain TypeScript, no Angular / Solid / React inside), so the
same component works in intaxing (Angular), INTAX (SolidJS), 0op (Go pages) or plain HTML.
Every app loads the same built file, `dist-lib/the-web-components.js`.

```
src/core/the-element.ts   base class: state, view(), set(), data-action / data-model hooks, emit(), api()
src/core/api.ts           calls the host app's backend with the user's session (no keys in the browser)
src/core/theme.ts         shared look; colours, radius, font from CSS variables
src/mail/              mail components (the-template-studio, …)
src/index.ts          registers everything
```

## Using one

```html
<the-template-studio api="https://intaxing.in"></the-template-studio>
<script type="module">
  const el = document.querySelector("the-template-studio");
  el.addEventListener("the-use-template", (e) => openEditor(e.detail.id));
  el.addEventListener("the-save-draft", (e) => saveTemplate(e.detail));
</script>
```

In Angular: load the built file (or import `src/index.ts`), add `CUSTOM_ELEMENTS_SCHEMA` to the
host component, and bind events as `(the-save-draft)="save($event)"`. In SolidJS / plain HTML:
`addEventListener("the-save-draft", …)`.

Attributes every component understands: `api` (backend base URL, default same site),
`session-key` (localStorage key sent as `X-Session-Id`, default `session_id`), `theme`
(`light` / `dark`, default follows the system), and `no-dark` / `dark="false"` (disables OS dark
mode for light-only apps; you can also set `data-the-theme="light"` or `data-the-no-dark` on a
parent container to apply it to all child components).

## Mail components and the_campaign

Mail components talk to the host app, never to the_campaign directly: the host keeps the
the_campaign site key and forwards an allow-list of paths:

| Component | Calls (on the host) | Forwarded to the_campaign |
|---|---|---|
| the-mail-accounts | `{endpoint}/providers…` | `/v1/presets`, `/v1/providers…` |
| the-mail-health | `{endpoint}/v1/health` | `/v1/health` |
| the-mail-schedules | `{endpoint}/v1/schedules`, `/v1/templates` | same |
| the-mail-log | `{endpoint}/v1/sends`, `/v1/events`, `/v1/suppressions` | same |
| the-mail-templates | `{endpoint}/v1/templates…`, `ai-endpoint`, `test-endpoint` | `/v1/templates`, `/v1/templates/:key` |
| the-template-studio | `/api/isuper/email-template/ai-*`, `/api/isuper/email/ai-template` | (app's own AI) |

`endpoint` defaults to intaxing's `/api/isuper/email-template/campaign`. Reference PHP for intaxing:
`docs/intaxing-backend.php` (not installed).

## Look per app

Only CSS variables change; the rest is inside the component's shadow DOM:

```css
the-template-studio {
  --the-primary: #4f46e5;   --the-on-primary: #fff;
  --the-surface: #fff;      --the-surface-2: #f8fafc;
  --the-text: #0f172a;      --the-muted: #64748b;   --the-border: #e2e8f0;
  --the-radius: 12px;       --the-font: Inter, sans-serif;
  --the-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
  --the-input-bg: #fff;     --the-label-color: #64748b; --the-gap: 10px;
  /* dark: --the-surface-dark, --the-surface-2-dark, --the-text-dark, --the-muted-dark, --the-border-dark */
}
```

Components also expose semantic `part="..."` attributes (`card`, `header`, `field`, `label`, `input`, `select`, `textarea`, `button`, `button-primary`, `chips-box`, `chip`, `chip-remove`, `notice`, `hint`) so a host stylesheet can fine-tune layout with `::part(...)` without breaking internal structure.

## Catalog components (`src/catalog/`)

| Component | Key Attributes | Events |
|---|---|---|
| `<the-chips-input>` | `label`, `name`, `value` (JSON array or comma-separated), `placeholder`, `hint` | `the-chips-change` `{ name, items }` |
| `<the-category-form>` | `endpoint` (`/api/islogin/category`), `heading`, `category-id`, `show-specs` (`"false"` to hide) | `the-category-saved` `{ category, payload }`, `the-cancel` |
| `<the-product-form>` | `endpoint`, `categories-endpoint`, `brands-endpoint`, `units-endpoint`, `ai-endpoint`, `stock-endpoint`, `accounts-endpoint`, `heading` (with inline `+ Add` for Category, Brand, Unit) | `the-product-saved` `{ product, payload }`, `the-cancel` |
| `<the-brand-form>` | `endpoint` (`/api/islogin/brand`), `heading` | `the-brand-saved` `{ brand, payload }`, `the-cancel` |
| `<the-unit-form>` | `endpoint` (`/api/islogin/unit`), `heading` | `the-unit-saved` `{ unit, payload }`, `the-cancel` |
| `<the-account-form>` | `endpoint`, `types-endpoint`, `company-types-endpoint`, `gstns-endpoint`, `attributes-endpoint`, `preset` (`supplier`/`customer`/`bank`/`cash`/`expense`/`income`/`asset`/`stock`), `initial-name`, `heading` (with inline `+ Add` for Group, GSTN, Attribute) | `the-account-saved` `{ account, payload }`, `the-cancel` |

## WhatsApp components (`src/whatsapp/`)

| Component | Key Attributes | Events |
|---|---|---|
| `<the-whatsapp-settings>` | `endpoint` (`/api/islogin/book/:id/whatsapp`) | `the-whatsapp-settings-saved`, `the-whatsapp-tested` |
| `<the-whatsapp-inbox>` | `endpoint`, `poll` (seconds, default `15`), `initial-wa-id` | `the-whatsapp-selected`, `the-whatsapp-sent`, `the-whatsapp-error` |
| `<the-whatsapp-templates>` | `endpoint` | `the-whatsapp-template-created`, `the-whatsapp-template-deleted`, `the-whatsapp-bulk-done` |
| `<the-whatsapp-log>` | `endpoint` | `the-whatsapp-open-chat` `{ wa_id }` |

See `demo/catalog.html` for a live multi-theme CSS switcher across all catalog components.

## Writing a new component

```ts
import { define, esc, TheElement } from "../core/the-element";

class TheHello extends TheElement<{ name: string; error: string }> {
  protected state = { name: "", error: "" };
  protected override actions = { greet: () => this.emit("the-greet", { name: this.state.name }) };
  protected view() {
    return `<div class="card row"><input data-model="name" value="${esc(this.state.name)}">
      <button class="primary" data-action="greet">Greet</button></div>${this.errorView()}`;
  }
}
define("the-hello", TheHello);
```

Don't name methods or fields like built-in element members (`role`, `remove`, `title`,
`hidden`, `id`, `style`, `slot`, `dataset`…): a component is an HTMLElement and would replace them.

Rules: data in `state`, markup from `view()` (escape every value with `esc`), changes through
`set()`, results to the host as `the-…` events, server calls through `this.api()` to the host's
own backend. No keys in attributes.
