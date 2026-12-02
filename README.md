# the_web_component

Framework-free web components (custom elements) for every app built on the "the" framework:
the same component works in intaxing (Angular), INTAX (SolidJS), 0op (Go pages) or plain HTML.
Each app only changes colours and fonts (CSS variables); behaviour stays the same.

| Component | What it does | Backend it needs |
|---|---|---|
| `<the-template-studio>` | AI template studio: pick the audience; the AI ranks your templates for it or drafts a new email; preview; hand it to the app | `docs/intaxing-backend.php` (2 endpoints) + the app's existing AI writer |
| `<the-mail-accounts>` | Sending accounts in the_campaign: pick the service, login + password, sender type with its reason; list with limits, warm-up, sends today, how bounces are seen, cooldowns; Test / Pause / Resume / Remove; totals | the host's proxy to the_campaign `/v1/providers` (intaxing has it: `/api/isuper/email-template/campaign/providers…`) |
| `<the-mail-health>` | Admin banner: all sending, or which accounts are paused / cooling down and when they come back; today against the cap; 7-day bounce and complaint rates against the safe lines; alerts. `compact` = one line; `refresh="60"` | `{endpoint}/v1/health` |
| `<the-mail-schedules>` | Outreach schedules: create (template, segment, days, hours, start, app-mail reserve), today's planned / queued / sent / failed, next send, pause (cancels queued) / resume | `{endpoint}/v1/schedules`, `/v1/templates` |
| `<the-mail-log>` | Sends, events, block list; search one address: did it go, did it bounce, is it blocked and why; unblock only what was blocked by hand | `{endpoint}/v1/sends`, `/v1/events`, `/v1/suppressions` |
| `<the-chips-input>` | Tag/chip list input replacing legacy `<editable-list>` with Shadow DOM + `--the-*` tokens | none |
| `<the-category-form>` | Create or edit categories with parent hierarchy, slug, and asset/consumable/spec chip templates | `{endpoint}` (`/api/islogin/category`) |
| `<the-product-form>` | Create products with category/brand/unit selectors, optional AI autofill, and optional opening stock | `{endpoint}`, `{categories,brands,units}-endpoint` |
| `<the-brand-form>` | Create catalog brands | `{endpoint}` (`/api/islogin/brand`) |
| `<the-unit-form>` | Create measurement units | `{endpoint}` (`/api/islogin/unit`) |
| `<the-account-form>` | Create ledger accounts & suppliers (`Supplier / Vendor`, `Customer`, `Bank`, `Cash`, `Expense`, `Income`, `Asset`, `Stock`) with inline prerequisite creation for Company Groups, GSTNs, and Account Attributes | `{endpoint}`, `account_type`, `account_type_company`, `gstn`, `account_attribute` |
| `<the-whatsapp-settings>` | Connect Meta WhatsApp Cloud API (token, Phone Number ID, WABA ID, webhook URL & test), voice calling toggle, Telegram alerts | `{endpoint}/settings`, `/settings/test`, `/call-settings` |
| `<the-whatsapp-inbox>` | 2-way WhatsApp inbox & chat: search/filters, 24h window check, media attachments, approved templates, voice calls, offline queue | `{endpoint}/messages`, `/send`, `/send-media`, `/send-template`, `/read/:wa_id`, `/media/:id`, `/call/*` |
| `<the-whatsapp-templates>` | Meta WhatsApp template builder, 1-click OTP template, review status catalog, and bulk template sender with `{{n}}` variable mapping | `{endpoint}/templates`, `/contacts`, `/send-template` |
| `<the-whatsapp-log>` | Searchable WhatsApp messages & voice call table with filters, status legend, CSV export, bulk mark-read, and detail modal | `{endpoint}/messages`, `/calls`, `/read/:wa_id` |
| `<editable-list>`, `<wysiwyg-bs>` | the first prototypes (root of this repo) | none |

```bash
npm install
npm run demo        # demo pages with a fake backend, no app needed (demo/index.html)
npm test            # component tests (happy-dom)
npm run check       # TypeScript
npm run build:lib   # dist-lib/the-web-components.js: the one file apps load
```

Mail components and their backend: the host app forwards `{endpoint}/v1/…` to the_campaign with
its site key (an allow-list; reference for intaxing in `docs/intaxing-backend.php`, `campaignProxy`).
`demo/mail-admin.html` shows all of them on one page.

How components are built (base class, events, theming, writing a new one): `docs/COMPONENTS.md`.

Rules shared by every component:
- No keys in the browser: a component calls its host app's own backend with the user's session.
- Results go to the host as `the-…` DOM events; the host decides what they do.
- Look comes only from `--the-…` CSS variables; everything else is inside the shadow DOM.
