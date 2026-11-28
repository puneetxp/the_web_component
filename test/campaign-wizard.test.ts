// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import "../src/mail/the-campaign-wizard";

type Call = { url: string; method: string; body: any };
let calls: Call[] = [];

function backend(opts: { accounts?: boolean } = {}) {
  calls = [];
  globalThis.fetch = vi.fn(async (u: any, init: any = {}) => {
    const url = new URL(String(u), "http://x");
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url: url.pathname + url.search, method, body });
    const p = url.pathname.replace("/api/isuper/mail/campaign", "");
    const ok = (data: any) => new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });
    if (p === "/providers") {
      return ok({
        configured: true,
        providers: opts.accounts === false ? [] : [{ id: "p1", name: "Zoho", from_email: "hi@x.in", purpose: "marketing", status: "active" }],
        total: { accounts: 1, active: 1, per_day: 100, no_limit_set: [], warmup_today: 40, sent_today: 0, total_cap: 900, daily_cap: 250 },
        presets: [], sender_roles: [],
      });
    }
    if (p === "/v1/templates") {
      return ok({ templates: [
        { tpl_key: "cat-education", name: "Category: Education & Training", subject: "Fees" },
        { tpl_key: "cat-trading", name: "Category: Trading, Wholesale & Retail", subject: "Stock" },
        { tpl_key: "std-billing-intro", name: "Intro", subject: "Hi" },
      ] });
    }
    if (p.startsWith("/v1/templates/")) return ok({ template: { subject: "Fees for {{ lead.business_name }}", html: "<p>{{ greeting }}</p>" } });
    if (p === "/v1/leads/facets") {
      const prot = url.searchParams.has("own_gap_days");
      return ok({
        total: 300, never_mailed: 200, states: [{ value: "Delhi", count: 100 }], source_types: [{ value: "GST", count: 300 }],
        categories: [
          { value: "Education & Training", count: prot ? 80 : 100 },
          { value: "Trading, Wholesale & Retail", count: prot ? 150 : 180 },
          { value: "General / Unclassified", count: 20 },
        ],
      });
    }
    if (p === "/v1/schedules" && method === "POST") return ok({ schedule: { id: `s-${body.filter.category.length}` } });
    if (p.startsWith("/v1/schedules/") && method === "PATCH") return ok({ cancelled: 0 });
    return new Response("{}", { status: 404 });
  }) as any;
}

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() {
  for (let i = 0; i < 10; i++) await tick();
}
async function mount() {
  const el = document.createElement("the-campaign-wizard");
  el.setAttribute("endpoint", "/api/isuper/mail/campaign");
  document.body.appendChild(el);
  await settle();
  return el;
}
const $ = (el: Element, sel: string) => el.shadowRoot!.querySelector<HTMLElement>(sel);
const $$ = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll<HTMLElement>(sel)];
async function click(el: Element, sel: string) {
  $(el, sel)!.click();
  await settle();
}

describe("<the-campaign-wizard>", () => {
  it("asks for a sending account when there is none and stops there", async () => {
    backend({ accounts: false });
    const el = await mount();
    expect($(el, "the-mail-accounts")).not.toBeNull();
    await click(el, '[data-action="next"]');
    expect(el.shadowRoot!.textContent).toContain("Add a sending account first.");
  });

  it("creates one schedule per ticked category with its own template and the protection filter", async () => {
    backend();
    const el = await mount();
    expect(el.shadowRoot!.textContent).toContain("hi@x.in");
    await click(el, '[data-action="next"]'); // → what
    await click(el, '[data-action="next"]'); // → who
    const cats = $$(el, '[data-action="pick"]').map((b) => [b.dataset["cat"], b.classList.contains("on")]);
    // Unclassified has no template saved here, so it is not offered; the others start ticked.
    expect(cats).toEqual([["Education & Training", true], ["Trading, Wholesale & Retail", true]]);
    await click(el, '[data-action="next"]'); // → protection
    await click(el, '[data-action="next"]'); // → check
    expect(el.shadowRoot!.textContent).toContain("230"); // 80 + 150 will get it
    expect(calls.some((c) => c.url.includes("/v1/leads/facets") && c.url.includes("own_gap_days=30") && c.url.includes("cooldown_days=365"))).toBe(true);
    expect($(el, "iframe")).not.toBeNull();
    await click(el, '[data-action="start"]');
    const posts = calls.filter((c) => c.method === "POST" && c.url.endsWith("/v1/schedules"));
    expect(posts.map((c) => c.body.template)).toEqual(["cat-education", "cat-trading"]);
    expect(posts[0].body.filter).toEqual({ category: "Education & Training", own_gap_days: 30, cooldown_days: 365 });
    expect(posts[0].body.window).toEqual({ days: [1, 2, 3, 4, 5, 6], from: "09:00", to: "19:00" });
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    expect(el.shadowRoot!.textContent).toContain("Campaign started");
  });

  it("one template for all, created paused", async () => {
    backend();
    const el = await mount();
    await click(el, '[data-action="next"]');
    await click(el, '[data-mode="one"]');
    await click(el, '[data-action="next"]');
    await click(el, '[data-action="pickNone"]');
    await click(el, '[data-cat="General / Unclassified"]');
    await click(el, '[data-action="next"]');
    await click(el, '[data-action="next"]');
    const box = $(el, 'input[data-model="startNow"]') as HTMLInputElement;
    box.checked = false;
    box.dispatchEvent(new Event("change", { bubbles: true }));
    await click(el, '[data-action="start"]');
    const posts = calls.filter((c) => c.method === "POST" && c.url.endsWith("/v1/schedules"));
    expect(posts.map((c) => [c.body.template, c.body.filter.category])).toEqual([["std-billing-intro", "General / Unclassified"]]);
    expect(calls.filter((c) => c.method === "PATCH").map((c) => c.body)).toEqual([{ status: "paused" }]);
    expect(el.shadowRoot!.textContent).toContain("Campaign created (paused)");
  });
});
