// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../src/mail/the-mail-schedules";
import "../src/mail/the-mail-log";

let calls: { url: string; method: string; body: any }[] = [];
function backend(route: (url: URL, method: string, body: any) => any) {
  calls = [];
  globalThis.fetch = vi.fn(async (u: any, init: any = {}) => {
    const url = new URL(String(u));
    const body = init.body ? JSON.parse(init.body) : undefined;
    const method = init.method ?? "GET";
    calls.push({ url: url.pathname.replace(/^.*\/campaign/, "") + url.search, method, body });
    const out = route(url, method, body) ?? { success: false, message: "Not allowed" };
    return new Response(JSON.stringify(out), { status: out.success === false ? 400 : 200 });
  }) as any;
}
const tick = async (n = 10) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
async function mount(before?: (el: Element) => void) {
  document.body.innerHTML = "";
  const el = document.createElement("the-mail-schedules");
  el.setAttribute("api", "https://app.test");
  before?.(el);
  document.body.append(el);
  await tick();
  return el;
}
const text = (el: Element) => el.shadowRoot!.textContent!.replace(/\s+/g, " ");
const q = <T extends HTMLElement>(el: Element, s: string) => el.shadowRoot!.querySelector<T>(s)!;
const click = async (el: Element, s: string) => { q(el, s).click(); await tick(); };
function set(el: Element, model: string, value: string) {
  const f = q<HTMLInputElement>(el, `[data-model="${model}"]`);
  f.value = value;
  f.dispatchEvent(new Event("input", { bubbles: true }));
}

const base = (id: string, status: string, o: any = {}) => ({
  id, template_key: "tpl-" + id, status, start_date: "2026-11-23", reserve: 40, filter: { min_score: 50 },
  window: { days: [1, 2], from: "09:00", to: "19:00", timezone: "Asia/Kolkata" },
  today: { date: "2026-11-23", planned: 60, queued: 38, sent: 20, failed: 0, next_send: null },
  totals: { sent: 200, queued: 38, failed: 0, bounced: 2 }, left: null, responses: null, ...o,
});
const R = { opened: 50, clicked: 4, replied: 6, unsubscribed: 1, spam: 0 };
let list: any[];
let limits: any;
const newer = (u: URL, m: string, b: any) => {
  const p = u.pathname.replace(/^.*\/campaign/, "");
  if (p === "/v1/templates") return { templates: [{ tpl_key: "a", name: "A", subject: "S" }] };
  if (p === "/v1/limits") { if (m === "PATCH") Object.assign(limits, { daily_cap: b.daily_cap, total_cap: b.total_cap }); return { limits }; }
  if (p === "/v1/health") return { accounts: [{ status: "active", ramp_level: 90, per_day: 80 }, { status: "active", ramp_level: 40, per_day: null }, { status: "paused", ramp_level: 500, per_day: null }] };
  if (p === "/v1/schedules") return { schedules: structuredClone(list) };
  if (p.endsWith("/responses")) return { responses: [{ email: "<b>x@co.in", kind: "replied", at: "2026-11-23T08:00:00Z", times: 1 }, { email: "y@co.in", kind: "opened", at: "2026-11-23T07:00:00Z", times: 3 }] };
  const id = p.split("/").pop();
  if (m === "GET") return { schedule: { ...list.find((x) => x.id === id), left: 700, responses: R } };
  if (m === "DELETE") { list = list.filter((x) => x.id !== id); return { ok: true, cancelled: 38 }; }
  if (m === "PATCH") { const x = list.find((y) => y.id === id); if (b.status) x.status = b.status; return { schedule: x, cancelled: b.status === "paused" ? 38 : 0 }; }
  return null;
};

describe("<the-mail-schedules> controls", () => {
  beforeEach(() => {
    list = [base("s1", "active"), base("s2", "paused")];
    limits = { daily_cap: 250, total_cap: 300, max_daily_cap: 5000, max_total_cap: 1500, today: { sent: 40, remaining: 210 } };
  });

  it("shows how many campaigns there are, totals and responses", async () => {
    backend(newer);
    const loaded: any[] = [];
    const el = await mount((e) => e.addEventListener("the-schedules-loaded", (x) => loaded.push((x as CustomEvent).detail)));
    const t = text(el);
    expect(t).toMatch(/2\s*campaigns\s*1 running, 1 paused/);
    expect(t).toMatch(/400\s*sent so far/);
    expect(t).toMatch(/12\s*replied/); // both added up
    expect(t).toContain("50 opened 25.0%");
    expect(t).toContain("700 matching leads");
    expect(loaded).toEqual([{ total: 2, active: 1, paused: 1 }]);
    await click(el, '[data-action="show"][data-show="paused"]');
    expect(text(el)).not.toContain("tpl-s1");
    expect(text(el)).toContain("tpl-s2");
  });

  it("changes the daily limits", async () => {
    backend(newer);
    const el = await mount();
    expect(text(el)).toContain("Daily limit 250");
    await click(el, '[data-action="editLimits"]');
    expect(text(el)).toContain("about 120 outreach mails today"); // 80 + 40, not the paused one
    set(el, "dailyCap", "800");
    set(el, "totalCap", "600");
    await click(el, '[data-action="saveLimits"]');
    expect(calls.find((c) => c.method === "PATCH")).toMatchObject({ url: "/v1/limits", body: { daily_cap: 800, total_cap: 600, plan_now: true } });
    expect(text(el)).toContain("Daily limit 800");
  });

  it("an empty limit is not sent as 0", async () => {
    backend(newer);
    const el = await mount();
    await click(el, '[data-action="editLimits"]');
    set(el, "dailyCap", "");
    await click(el, '[data-action="saveLimits"]');
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    expect(text(el)).toContain("Fill in both limits");
  });

  it("lists who responded, by kind", async () => {
    backend(newer);
    const el = await mount();
    await click(el, '[data-action="responses"][data-id="s1"]');
    expect(text(el)).toContain("<b>x@co.in"); // escaped
    expect(text(el)).toContain("3 times");
    await click(el, '[data-action="kind"][data-kind="replied"]');
    expect(calls.at(-1)!.url).toBe("/v1/schedules/s1/responses?limit=200&kind=replied");
  });

  it("deletes only after asking", async () => {
    backend(newer);
    const el = await mount();
    await click(el, '[data-action="askDelete"][data-id="s1"]');
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    await click(el, '[data-action="delete"][data-id="s1"]');
    expect(calls.find((c) => c.method === "DELETE")!.url).toBe("/v1/schedules/s1");
    expect(text(el)).toContain("38 queued mails cancelled");
    expect(text(el)).not.toContain("tpl-s1");
  });

  it("resume all changes only paused ones, and plans them today", async () => {
    backend(newer);
    const el = await mount();
    await click(el, '[data-action="resumeAll"]');
    expect(calls.filter((c) => c.method === "PATCH")).toEqual([{ url: "/v1/schedules/s2", method: "PATCH", body: { status: "active", plan_now: true } }]);
    expect(text(el)).toContain("1 resumed");
  });

  it("edits a campaign's own daily limit and clears a filter", async () => {
    backend(newer);
    const el = await mount();
    await click(el, '[data-action="edit"][data-id="s1"]');
    set(el, "editMaxPerDay", "40");
    set(el, "editMinScore", "");
    await click(el, '[data-action="saveEdit"]');
    expect(calls.find((c) => c.method === "PATCH")!.body).toEqual({ filter: { max_per_day: 40 }, window: { days: [1, 2], from: "09:00", to: "19:00" }, reserve: 40 });
  });

  it("follow-ups: on open, next mails and retries; rows survive a redraw", async () => {
    list[0].followups = null;
    backend(newer);
    const el = await mount();
    expect(q(el, '[data-action="follow"][data-id="s2"]')).toBeNull(); // no followups field: older the_campaign
    await click(el, '[data-action="follow"][data-id="s1"]');
    set(el, "onOpen", "a");
    set(el, "onOpenMinutes", "0");
    await click(el, '[data-action="addStep"]');
    q<HTMLInputElement>(el, '[data-f="days"]').value = "5";
    await click(el, '[data-action="addStep"]'); // redraws
    expect(q<HTMLInputElement>(el, '[data-f="days"]').value).toBe("5");
    await click(el, '[data-action="show"][data-show="all"]'); // any other redraw
    expect(q<HTMLInputElement>(el, '[data-f="days"]').value).toBe("5");
    await click(el, '[data-action="dropStep"][data-i="1"]');
    set(el, "retrySubjects", "Did you see this?\n\n Last try ");
    await click(el, '[data-action="saveFollowups"]');
    expect(calls.find((c) => c.method === "PATCH")!.body).toEqual({ followups: {
      steps: [{ template: "a", after_days: 5, when: "opened" }],
      retry: { subjects: ["Did you see this?", "Last try"], gap_days: 3 },
      on_open: { template: "a", after_minutes: 0, reserve: 20 }, share: 50 } });
  });

  it("follow-ups: shown in words; emptied means off", async () => {
    list[0].followups = { steps: [{ template: "a", after_days: 1, when: "opened" }], retry: null, on_open: null, share: 50 };
    backend(newer);
    const el = await mount();
    expect(text(el)).toContain("Follow-ups: if opened: a after 1 day");
    await click(el, '[data-action="follow"][data-id="s1"]');
    await click(el, '[data-action="dropStep"][data-i="0"]');
    await click(el, '[data-action="saveFollowups"]');
    expect(calls.find((c) => c.method === "PATCH")!.body).toEqual({ followups: null });
  });

  it("an older backend or a stricter proxy: same list, no new parts", async () => {
    backend((u, m) => {
      if (u.pathname.endsWith("/v1/templates")) return { templates: [{ tpl_key: "a", name: "A", subject: "S" }] };
      if (u.pathname.endsWith("/v1/schedules") && m === "GET") {
        const { responses: _r, ...x } = base("s1", "active", { left: 9 });
        return { schedules: [x] };
      }
      return null;
    });
    const el = await mount();
    const t = text(el);
    expect(t).toContain("tpl-s1");
    expect(t).toContain("9 matching leads");
    expect(t).not.toContain("Not allowed");
    for (const a of ["editLimits", "responses", "askDelete", "follow"]) expect(q(el, `[data-action="${a}"]`)).toBeNull();
    expect(calls.some((c) => /\/v1\/schedules\/s1/.test(c.url))).toBe(false);
  });
});

describe("<the-mail-log can-mark-undelivered>", () => {
  const mail = { id: "m1", email: "a@co.in", template_key: "t", status: "sent", error: null, provider_id: "p", purpose: "marketing", schedule_id: "x", due_at: null, created_at: "2026-11-23T05:00:00Z" };
  const route = (u: URL, m: string) =>
    u.pathname.endsWith("/undelivered") && m === "POST" ? (mail.status = "bounced", { blocked: true })
      : u.pathname.endsWith("/v1/sends") ? { sends: [{ ...mail }] } : { events: [] };
  const log = async (attr: boolean) => {
    mail.status = "sent";
    document.body.innerHTML = `<the-mail-log api="https://app.test" ${attr ? "can-mark-undelivered" : ""}></the-mail-log>`;
    await tick();
    return document.querySelector("the-mail-log")!;
  };
  it("marks a sent mail, with the reason and the block", async () => {
    backend(route);
    const el = await log(true);
    await click(el, '[data-action="mark"]');
    set(el, "markReason", "never came");
    const box = q<HTMLInputElement>(el, '[data-model="markBlock"]');
    box.checked = true;
    box.dispatchEvent(new Event("change", { bubbles: true }));
    await click(el, '[data-action="saveMark"]');
    expect(calls.find((c) => c.method === "POST")).toMatchObject({ url: "/v1/sends/m1/undelivered", body: { reason: "never came", block: true } });
    expect(text(el)).toContain("marked undelivered, and the address is blocked");
    expect(q(el, '[data-action="mark"]')).toBeNull(); // no longer "sent"
  });
  it("hosts that did not ask for it see no button", async () => {
    backend(route);
    expect(q(await log(false), '[data-action="mark"]')).toBeNull();
  });
});

describe("can-view-content", () => {
  const mail = { id: "m1", email: "a@co.in", template_key: "t", status: "sent", error: null, provider_id: "p", purpose: "marketing", schedule_id: "x", due_at: null, created_at: "2026-11-23T05:00:00Z" };
  const open = async (attr: boolean, exact = true) => {
    backend((u: URL) => u.pathname.endsWith("/content") ? { subject: "Hi <b>", html: '<p title="q">Body</p><script>1</script>', exact, status: "sent" }
      : u.pathname.endsWith("/v1/sends") ? { sends: [mail] } : { events: [] });
    document.body.innerHTML = `<the-mail-log api="https://app.test" ${attr ? "can-view-content" : ""}></the-mail-log>`;
    await tick();
    return document.querySelector("the-mail-log")!;
  };
  it("shows subject and body in a frame that can run nothing", async () => {
    const el = await open(true);
    await click(el, '[data-action="content"]');
    const f = q<HTMLIFrameElement>(el, "iframe");
    expect(f.getAttribute("sandbox")).toBe("");
    expect(f.getAttribute("srcdoc")).toContain('<base target="_blank"><p title="q">Body</p>');
    expect(text(el)).toContain("Hi <b>");
    expect(text(el)).not.toContain("No copy of this mail");
    await click(el, '[data-action="content"]');
    expect(q(el, "iframe")).toBeNull();
  });
  it("says when it is not the exact mail, and stays away unless asked for", async () => {
    const el = await open(true, false);
    await click(el, '[data-action="content"]');
    expect(text(el)).toContain("No copy of this mail was kept");
    expect(q(await open(false), '[data-action="content"]')).toBeNull();
  });
});
