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
      const fresh = url.searchParams.get("pool") === "fresh";
      return ok({
        total: 300, never_mailed: 200, states: [{ value: "Delhi", count: 100 }],
        source_types: [{ value: "gst", count: 220 }, { value: "mca", count: 80 }],
        categories: [
          { value: "Education & Training", count: fresh ? 30 : prot ? 80 : 100 },
          { value: "Trading, Wholesale & Retail", count: fresh ? 50 : prot ? 150 : 180 },
          { value: "General / Unclassified", count: 20 },
        ],
      });
    }
    if (p === "/v1/schedules" && method === "POST") return ok({ schedule: { id: `s-${calls.length}` } });
    if (p.startsWith("/v1/schedules/") && method === "PATCH") return ok({ cancelled: 0 });
    return new Response("{}", { status: 404 });
  }) as any;
}

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() {
  for (let i = 0; i < 10; i++) await tick();
}
async function mount(attrs: Record<string, string> = {}) {
  const el = document.createElement("the-campaign-wizard");
  el.setAttribute("endpoint", "/api/isuper/mail/campaign");
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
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

  it("creates a fresh (70%) and a backlog (30%) schedule per ticked category, with its own template and protection", async () => {
    backend();
    const el = await mount();
    expect(el.shadowRoot!.textContent).toContain("hi@x.in");
    await click(el, '[data-action="next"]'); // → what
    await click(el, '[data-action="next"]'); // → who
    expect(el.shadowRoot!.textContent).toContain("220 leads"); // GST button count (case-insensitive)
    await click(el, '[data-src="GST"]');
    expect(calls.at(-1)!.url).toContain("source_type=GST");
    const reg = $(el, 'select[data-model="registered"]') as HTMLSelectElement;
    reg.value = "90";
    reg.dispatchEvent(new Event("change", { bubbles: true }));
    const cats = $$(el, '[data-action="pick"]').map((b) => [b.dataset["cat"], b.classList.contains("on")]);
    // Unclassified has no template saved here, so it is not offered; the others start ticked.
    expect(cats).toEqual([["Education & Training", true], ["Trading, Wholesale & Retail", true]]);
    await click(el, '[data-action="next"]'); // → protection
    await click(el, '[data-action="next"]'); // → check
    expect(el.shadowRoot!.textContent).toContain("230"); // 80 + 150 will get it
    expect(el.shadowRoot!.textContent).toContain("80 fresh"); // 30 + 50
    expect(calls.some((c) => c.url.includes("pool=fresh") && c.url.includes("registered_within_days=90"))).toBe(true);
    expect(calls.some((c) => c.url.includes("/v1/leads/facets") && c.url.includes("own_gap_days=30") && c.url.includes("cooldown_days=365"))).toBe(true);
    expect($(el, "iframe")).not.toBeNull();
    const now = $(el, 'input[data-model="startNow"]') as HTMLInputElement;
    expect(now.checked).toBe(false); // paused unless ticked
    now.checked = true;
    now.dispatchEvent(new Event("change", { bubbles: true }));
    await click(el, '[data-action="start"]');
    const posts = calls.filter((c) => c.method === "POST" && c.url.endsWith("/v1/schedules"));
    expect(posts.map((c) => [c.body.template, c.body.filter.pool, c.body.filter.share])).toEqual([
      ["cat-education", "fresh", 7], ["cat-education", "backlog", 3],
      ["cat-trading", "fresh", 7], ["cat-trading", "backlog", 3],
    ]);
    expect(posts[0].body.filter).toEqual({
      category: "Education & Training", pool: "fresh", fresh_days: 30, share: 7, source_type: "GST",
      registered_within_days: 90, own_gap_days: 30, cooldown_days: 365,
    });
    expect(posts[0].body.window).toEqual({ days: [1, 2, 3, 4, 5, 6], from: "09:00", to: "19:00" });
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    expect(el.shadowRoot!.textContent).toContain("Campaign started");
  });

  it("one template for all, no split, created paused", async () => {
    backend();
    const el = await mount();
    await click(el, '[data-action="next"]');
    await click(el, '[data-mode="one"]');
    await click(el, '[data-action="next"]');
    await click(el, '[data-action="pickNone"]');
    await click(el, '[data-cat="General / Unclassified"]');
    await click(el, '[data-action="next"]');
    await click(el, '[data-order="score"]');
    await click(el, '[data-action="next"]');
    // Left as it is: paused by default.
    expect(el.shadowRoot!.textContent).toContain("Create campaign, paused");
    await click(el, '[data-action="start"]');
    const posts = calls.filter((c) => c.method === "POST" && c.url.endsWith("/v1/schedules"));
    expect(posts.map((c) => [c.body.template, c.body.filter.category])).toEqual([["std-billing-intro", "General / Unclassified"]]);
    expect(calls.filter((c) => c.method === "PATCH").map((c) => c.body)).toEqual([{ status: "paused" }]);
    expect(el.shadowRoot!.textContent).toContain("Campaign created (paused)");
  });

  it("start-now ticks Start sending now from the beginning", async () => {
    backend();
    const el = await mount({ "start-now": "" });
    for (let i = 0; i < 4; i++) await click(el, '[data-action="next"]');
    expect(($(el, 'input[data-model="startNow"]') as HTMLInputElement).checked).toBe(true);
    expect(el.shadowRoot!.textContent).toContain("Start campaign (");
  });

  it("default-order=oldest sends oldest first with 1 schedule per category", async () => {
    backend();
    const el = await mount({ "default-order": "oldest", "start-now": "" });
    await click(el, '[data-action="next"]'); // → what
    await click(el, '[data-action="next"]'); // → who
    await click(el, '[data-action="next"]'); // → protection
    expect($(el, '[data-order="oldest"]')?.classList.contains("on")).toBe(true);
    await click(el, '[data-action="next"]'); // → check
    expect(calls.some((c) => c.url.includes("pool=fresh"))).toBe(false);
    expect(el.shadowRoot!.textContent).toContain("Sending oldest leads first");
    await click(el, '[data-action="start"]');
    const posts = calls.filter((c) => c.method === "POST" && c.url.endsWith("/v1/schedules"));
    expect(posts.map((c) => [c.body.template, c.body.filter.order, c.body.filter.pool])).toEqual([
      ["cat-education", "oldest", undefined],
      ["cat-trading", "oldest", undefined],
    ]);
    expect(el.shadowRoot!.textContent).toContain("(oldest first)");
  });

  it("allows custom per-category template mapping, older:90 filter, and newest order", async () => {
    backend();
    const el = await mount({ "start-now": "" });
    await click(el, '[data-action="next"]'); // → what
    await click(el, '[data-action="next"]'); // → who
    const sel = $(el, 'select[data-cat-tpl="Education & Training"]') as HTMLSelectElement;
    sel.value = "std-billing-intro";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    const reg = $(el, 'select[data-model="registered"]') as HTMLSelectElement;
    reg.value = "older:90";
    reg.dispatchEvent(new Event("change", { bubbles: true }));
    await click(el, '[data-action="next"]'); // → protection
    await click(el, '[data-order="newest"]');
    await click(el, '[data-action="next"]'); // → check
    expect(el.shadowRoot!.textContent).toContain("Sending newest leads first");
    await click(el, '[data-action="start"]');
    const posts = calls.filter((c) => c.method === "POST" && c.url.endsWith("/v1/schedules"));
    expect(posts.map((c) => [c.body.template, c.body.filter.order, c.body.filter.registered_older_than_days])).toEqual([
      ["std-billing-intro", "newest", 90],
      ["cat-trading", "newest", 90],
    ]);
  });

  it("auto-matches custom-prefixed category templates (e.g. q2-trading) and reloads after provisioning", async () => {
    let tplList = [
      { tpl_key: "q2-trading", name: "Q2 Trading", subject: "Stock" },
      { tpl_key: "std-billing-intro", name: "Intro", subject: "Hi" },
    ];
    backend();
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (u: any, init: any = {}) => {
      const url = new URL(String(u), "http://x");
      if (url.pathname.endsWith("/v1/templates")) {
        return new Response(JSON.stringify({ templates: tplList }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return origFetch(u, init);
    }) as any;
    const el = (await mount({ "can-create-category-templates": "" })) as any;
    await click(el, '[data-action="next"]'); // → what (auto-selected category mode because q2-trading matched)
    expect($(el, '[data-mode="category"]')?.classList.contains("on")).toBe(true);
    await click(el, '[data-action="next"]'); // → who
    // Education & Training has no template yet -> shown in missing box with Create missing curated templates button
    const addEvents: any[] = [];
    el.addEventListener("the-add-category-templates", (e: Event) => addEvents.push((e as CustomEvent).detail));
    await click(el, '[data-action="addCurated"]');
    expect(addEvents.length).toBe(1);
    tplList = [
      ...tplList,
      { tpl_key: "cat-education", name: "cat-education", subject: "Fees" },
    ];
    await el.reloadTemplates(true);
    await settle();
    const cats = $$(el, '[data-action="pick"]').map((b) => [b.dataset["cat"], b.classList.contains("on")]);
    expect(cats).toEqual([["Education & Training", true], ["Trading, Wholesale & Retail", true]]);
  });
});
