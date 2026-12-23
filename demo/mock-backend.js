// Fake backend for the demo pages: answers the component's calls in the browser, so a
// component can be tried with no app behind it. Remove this script to use a real backend.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

const templates = [
  { id: 1, name: "gst-registration-compliance", subject: "Welcome {business_name}: stay GST compliant", enabled: true,
    summary: "Congratulations on your new GST registration. We file GSTR-1 and GSTR-3B on time…" },
  { id: 2, name: "service-gst-return-filing", subject: "GST returns for {business_name}, filed on time", enabled: true,
    summary: "Monthly GST returns handled by a CA team, reminders before due dates…" },
  { id: 3, name: "mca-company-compliance", subject: "Post-incorporation compliance for {business_name}", enabled: true,
    summary: "INC-20A, ADT-1, first board meeting, bank account and GST for your new company…" },
  { id: 4, name: "service-website-development", subject: "A website that brings enquiries", enabled: false,
    summary: "Fast, mobile website with your services and a contact form…" },
];

const real = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url, location.href);
  const body = init.body ? JSON.parse(init.body) : {};
  if (url.pathname.endsWith("/email-template/ai-context")) {
    await wait(300);
    return json({
      success: true,
      sources: {
        gst_new: "Newly registered GST businesses (registered in the last weeks)",
        mca_new: "Newly incorporated companies / LLPs (MCA)",
        existing: "Existing small businesses (registered long ago)",
        any: "Any business owner",
      },
      goals: {
        intro: "Introduce InTaxing and its services",
        service: "Offer one specific service",
        compliance: "Remind about an upcoming compliance step",
        followup: "Follow up after an earlier mail",
      },
      categories: ["IT, Software & Digital", "Manufacturing & Industrial", "Trading, Wholesale & Retail", "General / Unclassified"],
      templates,
      ai: { ready: true, remaining_today: 42, daily_limit: 50, provider: "gemini", model: "gemini-2.5-flash" },
    });
  }
  if (url.pathname.endsWith("/email-template/ai-choose")) {
    await wait(900);
    const fresh = body.source === "gst_new" || body.source === "mca_new";
    const ranking = fresh
      ? [
        { id: body.source === "mca_new" ? 3 : 1, name: body.source === "mca_new" ? templates[2].name : templates[0].name, score: 86,
          reason: "Written for a business that has just registered, and the goal matches." },
        { id: 2, name: templates[1].name, score: 64, reason: "Fits, but talks about one service only." },
      ]
      : [
        { id: 2, name: templates[1].name, score: 61, reason: "Fits an existing business, but reads like an offer." },
        { id: 1, name: templates[0].name, score: 20, reason: "Says 'congratulations on your registration': wrong for old businesses." },
      ];
    return json({
      success: true,
      best_id: ranking[0].score >= 70 ? ranking[0].id : null,
      ranking,
      advice: fresh ? "Use the registration template: it is true for this audience." : "No template fits well: a short new introduction is better.",
      draft_prompt: "Audience: established small businesses. Introduce InTaxing as a CA-led team that keeps GST, income tax and books in order. Friendly, short, no prices.",
      model: "gemini-2.5-flash",
    });
  }
  if (url.pathname.endsWith("/email/ai-template")) {
    await wait(1100);
    return json({
      success: true,
      email: {
        subject: "Keeping {business_name}'s taxes in order",
        heading: "Hello {name},",
        message: "We are InTaxing, a CA-led team that helps small businesses with GST returns, income tax and bookkeeping.\n\nIf filing and reminders take your time, we can take them over and keep everything on schedule.\n\n• GST returns filed on time\n• Income tax for you and the business\n• Simple monthly books",
        highlight: "A 15-minute call is enough to see what you need.",
        buttonText: "Talk to us",
        buttonLink: "https://{host}/contact",
        signoff: "Warm regards,\nTeam InTaxing",
      },
    });
  }
  return real(input, init);
};

// ---- mail accounts (the_campaign providers, through the host app) ----------------------------
const presets = [
  { key: "sendpulse", label: "SendPulse", group: "free", kind: "smtp", host: "smtp-pulse.com", port: 465, security: "ssl", per_hour: 40, per_day: 320, purpose: "both",
    free_plan: "12,000 a month, 50 an hour", login_help: "Login and password from SendPulse > SMTP > Settings", imap_host: null, notes: "Activate SMTP first." },
  { key: "brevo_api", label: "Brevo (API key)", group: "free", kind: "brevo_api", host: null, port: null, security: null, per_hour: null, per_day: 240, purpose: "both",
    free_plan: "300 a day", login_help: "Password = API v3 key (xkeysib-…)", imap_host: null, notes: "Add the server IP under Authorised IPs." },
  { key: "mailjet", label: "Mailjet", group: "free", kind: "smtp", host: "in-v3.mailjet.com", port: 587, security: "starttls", per_hour: null, per_day: 160, purpose: "both",
    free_plan: "6,000 a month, 200 a day", login_help: "Login = API key, password = secret key", imap_host: null, notes: "" },
  { key: "hostinger", label: "Hostinger Business Email", group: "mailbox", kind: "smtp", host: "smtp.hostinger.com", port: 465, security: "ssl", per_hour: 50, per_day: 300, purpose: "both",
    free_plan: "Included with hosting: about 1,000 a day", login_help: "Login = full mailbox address, password = mailbox password", imap_host: "imap.hostinger.com", notes: "Not meant for bulk outreach." },
  { key: "ses", label: "Amazon SES (Mumbai)", group: "paid", kind: "smtp", host: "email-smtp.ap-south-1.amazonaws.com", port: 587, security: "starttls", per_hour: null, per_day: 150, purpose: "both",
    free_plan: "Free only for the first 12 months", login_help: "SMTP credentials from the SES console", imap_host: null, notes: "" },
];
const senderRoles = [
  { key: "outreach", label: "Outreach (default for marketing)", address: "hello@{domain}", name: "{first} from {business}", purpose: "marketing", reply_to: null, default_for: "marketing",
    why: "A real, friendly address that people can answer: fewer spam reports, and replies are interested customers." },
  { key: "personal", label: "Personal (one person signs)", address: "{first}@{domain}", name: "{first} from {business}", purpose: "marketing", reply_to: null, default_for: null,
    why: "Like hello@, but tied to one person: best when that person answers the replies." },
  { key: "system", label: "System mail (default for app mail)", address: "noreply@{domain}", name: "{business}", purpose: "transactional", reply_to: "support@{domain}", default_for: "transactional",
    why: "Only for automatic mail: receipts, password resets. Never for outreach: people can't reply, so they press Spam." },
];
const accounts = [
  { id: "p1", name: "Hostinger Business Email", kind: "smtp", preset: "hostinger", username: "hello@intaxing.in", from_email: "hello@intaxing.in", purpose: "both",
    per_day: 300, per_hour: 50, status: "active", pause_reason: null, resume_at: null, secret_hint: "…a1b2", ramp_level: 22, ramp_start: 20, imap_host: "imap.hostinger.com",
    sent: { last_hour: 3, today: 14 } },
  { id: "p2", name: "Mailjet", kind: "smtp", preset: "mailjet", username: "4f2c…", from_email: "hello@intaxing.in", purpose: "marketing",
    per_day: 160, per_hour: null, status: "paused", pause_reason: "Cooling down 24 h: Mailjet today: 5 hard bounces. Resumes by itself at 20 a day.",
    resume_at: new Date(Date.now() + 20 * 3600e3).toISOString(), secret_hint: "…9f9f", ramp_level: 20, ramp_start: 20, imap_host: null, sent: { last_hour: 0, today: 31 } },
];
const totals = () => {
  const act = accounts.filter((a) => a.status === "active");
  return { accounts: accounts.filter((a) => a.status !== "disabled").length, active: act.length, per_day: act.reduce((n, a) => n + (a.per_day ?? 0), 0),
    no_limit_set: act.filter((a) => a.per_day == null).map((a) => a.name), warmup_today: act.reduce((n, a) => n + Math.min(a.ramp_level ?? a.ramp_start, a.per_day ?? 1e9), 0),
    sent_today: accounts.reduce((n, a) => n + a.sent.today, 0), total_cap: 300, daily_cap: 250 };
};
const before = window.fetch;
window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url, location.href);
  const body = init.body ? JSON.parse(init.body) : {};
  const p = url.pathname;
  if (!p.includes("/campaign/providers")) return before(input, init);
  await wait(350);
  if (p.endsWith("/providers") && (init.method ?? "GET") === "GET") {
    return json({ success: true, configured: true, presets, sender_roles: senderRoles, domain: "intaxing.in", business: "INTAX", providers: accounts, total: totals() });
  }
  if (p.endsWith("/providers")) {
    const pre = presets.find((x) => x.key === body.preset);
    if (!pre || !body.secret) return json({ success: false, message: "Pick a service and type the password" }, 400);
    const a = { id: "p" + (accounts.length + 1), name: pre.label, kind: pre.kind, preset: pre.key, username: body.username, from_email: body.from_email, purpose: body.purpose,
      per_day: Number(body.per_day) || pre.per_day, per_hour: pre.per_hour, status: "active", pause_reason: null, resume_at: null, secret_hint: "…" + body.secret.slice(-4),
      ramp_level: null, ramp_start: 20, imap_host: pre.imap_host, sent: { last_hour: 0, today: 0 } };
    accounts.push(a);
    return json({ success: true, provider: a, ...(pre.kind === "brevo_api" ? { webhook: { ok: true } } : {}) });
  }
  const a = accounts.find((x) => x.id === body.id);
  if (!a) return json({ success: false, message: "No such account" }, 400);
  if (p.endsWith("/update")) {
    a.status = body.status;
    a.pause_reason = body.status === "paused" ? "Paused by intax" : null;
    a.resume_at = null;
    return json({ success: true, provider: a });
  }
  if (p.endsWith("/test")) {
    return json({ success: true, result: a.id === "p2" ? { ok: false, kind: "provider", message: "SMTP auth: 535 Authentication failed" }
      : { ok: true, message: body.to ? `login ok; test mail sent to ${body.to}` : "SMTP smtp.hostinger.com:465 accepted the login" } });
  }
  if (p.endsWith("/remove")) {
    a.status = "disabled";
    return json({ success: true, ok: true });
  }
  return json({ success: false, message: "unknown" }, 404);
};

// ---- /v1 through the host's proxy: health, schedules, templates, sends, events, suppressions --
const savedTemplates = [
  {
    tpl_key: "std-billing-intro",
    name: "Best Billing Introduction (High-Reply)",
    subject: 'Quick intro: simpler billing for {{ lead.business_name | default: "your business" }}',
    tag: "standard",
    html: '<div style="font-family:system-ui,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#fff;border:1px solid #e2e8f0;border-radius:10px;"><h2 style="margin:0 0 12px;color:#0f172a;">{{ greeting }},</h2><p style="color:#334155;line-height:1.6;">I am reaching out from INTAX Billing. We build a simple, fast GST billing and accounting workspace for Indian businesses like {{ lead.business_name | default: "yours" }}.</p><p style="color:#334155;line-height:1.6;">Reply for a quick 5-minute demo or explore <a href="https://intax.in" style="color:#dc2626;">intax.in</a>.</p><p style="color:#475569;margin-top:16px;">Warm regards,<br>Team INTAX</p></div>',
  },
  {
    tpl_key: "services",
    name: "Services intro",
    subject: "Website, services & GST billing for your business",
    tag: "standard",
    html: '<div style="font-family:system-ui,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#fff;border:1px solid #e2e8f0;border-radius:10px;"><div style="background:#dc2626;color:#fff;padding:16px 20px;border-radius:8px;margin-bottom:16px;font-weight:700;">INTAX Billing</div><p style="color:#334155;">Manage GST invoices, stock ledgers, e-commerce websites, and business portfolio sites in one workspace.</p></div>',
  },
];
const schedules = [
  { id: "sch00000001", template_key: "std-billing-intro", status: "active", start_date: "2026-11-23", reserve: 40, filter: { min_score: 50 },
    window: { days: [1, 2, 3, 4, 5, 6], from: "09:00", to: "19:00", timezone: "Asia/Kolkata" },
    today: { date: "2026-11-23", planned: 60, queued: 38, sent: 21, failed: 1, next_send: new Date(Date.now() + 9 * 60e3).toISOString() },
    totals: { sent: 840, queued: 38, failed: 3, bounced: 9 }, left: 2210, responses: { opened: 212, clicked: 31, replied: 14, unsubscribed: 6, spam: 0 },
    followups: { steps: [{ template: "services", after_days: 3, when: "opened" }], retry: null, on_open: null, share: 50 }, engagement: { followups: 40, retries: 0, open_mails: 0 } },
  { id: "sch00000002", template_key: "services", status: "paused", start_date: "2026-11-25", reserve: 40, filter: { category: "Retail & Shops", max_per_day: 60 },
    window: { days: [1, 2, 3, 4, 5], from: "10:00", to: "17:00", timezone: "Asia/Kolkata" },
    today: { date: "2026-11-23", planned: 0, queued: 0, sent: 0, failed: 0, next_send: null },
    totals: { sent: 120, queued: 0, failed: 0, bounced: 2 }, left: 520, responses: { opened: 25, clicked: 0, replied: 1, unsubscribed: 1, spam: 0 }, followups: null },
];
const limits = { daily_cap: 250, total_cap: 300, max_daily_cap: 5000, max_total_cap: 1500, today: { sent: 45, remaining: 205 } };
const responses = [
  { email: "rahul@shop.in", kind: "replied", at: new Date(Date.now() - 20 * 60e3).toISOString(), times: 1 },
  { email: "rahul@shop.in", kind: "opened", at: new Date(Date.now() - 30 * 60e3).toISOString(), times: 3 },
  { email: "nomail@co.in", kind: "unsubscribed", at: new Date(Date.now() - 3 * 86400e3).toISOString(), times: 1 },
];
const sends = [
  { id: "s1", email: "rahul@shop.in", template_key: "services", status: "sent", error: null, provider_id: "p1", purpose: "marketing", schedule_id: "sch00000001",
    due_at: null, created_at: new Date(Date.now() - 50 * 60e3).toISOString() },
  { id: "s2", email: "old.user@shop.in", template_key: "services", status: "bounced", error: null, provider_id: "p2", purpose: "marketing", schedule_id: "sch00000001",
    due_at: null, created_at: new Date(Date.now() - 90 * 60e3).toISOString() },
  { id: "s3", email: "priya@studio.in", template_key: "welcome", status: "sent", error: null, provider_id: "p1", purpose: "transactional", schedule_id: null,
    due_at: null, created_at: new Date(Date.now() - 20 * 60e3).toISOString() },
  { id: "s4", email: "next@co.in", template_key: "services", status: "queued", error: null, provider_id: "p1", purpose: "marketing", schedule_id: "sch00000001",
    due_at: new Date(Date.now() + 9 * 60e3).toISOString(), created_at: new Date().toISOString() },
];
const events = [
  { email: "old.user@shop.in", event: "hard_bounce", detail: "5.1.1 Recipient address rejected", created_at: new Date(Date.now() - 80 * 60e3).toISOString() },
  { email: "rahul@shop.in", event: "opened", detail: null, created_at: new Date(Date.now() - 30 * 60e3).toISOString() },
  { email: "-", event: "alert", detail: "Mailjet stopped for 24 h, 12 queued mails cancelled: Mailjet today: 5 hard bounces", created_at: new Date(Date.now() - 70 * 60e3).toISOString() },
];
const blocks = [
  { business_id: "*", email: "old.user@shop.in", reason: "hard_bounce", detail: "mailbox bounce 5.1.1", created_at: new Date(Date.now() - 80 * 60e3).toISOString() },
  { business_id: "b1", email: "nomail@co.in", reason: "unsubscribed", detail: "unsubscribe link", created_at: new Date(Date.now() - 3 * 86400e3).toISOString() },
  { business_id: "b1", email: "test@co.in", reason: "manual", detail: null, created_at: new Date(Date.now() - 86400e3).toISOString() },
];
const before2 = window.fetch;
window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url, location.href);
  if (url.pathname.endsWith("/mail/send-test") && (init.method ?? "GET") === "POST") {
    await wait(300);
    return json({ success: true, id: "demo-test-" + Date.now(), dry_run: true });
  }
  const m = /\/campaign(\/v1\/.*)$/.exec(url.pathname);
  if (!m) return before2(input, init);
  await wait(250);
  const path = m[1], q = url.searchParams, method = init.method ?? "GET";
  const body = init.body ? JSON.parse(init.body) : {};
  const email = (q.get("email") ?? "").toLowerCase();
  if (path === "/v1/health") {
    const paused = accounts.filter((a) => a.status === "paused");
    return json({ ok: paused.length === 0, business: { name: "INTAX", status: "active", pause_reason: null, total_cap: 300 },
      today: { sent: 45, cap: 250, remaining: 205 }, last_7_days: { sent: 812, hard_bounce: 9, spam: 0, spam_rate: 0, hard_bounce_rate: 0.0111 },
      accounts: accounts.filter((a) => a.status !== "disabled").map((a) => ({ id: a.id, name: a.name, status: a.status, pause_reason: a.pause_reason,
        resume_at: a.resume_at, ramp_level: a.ramp_level, per_day: a.per_day, sent_today: a.sent.today })),
      paused: paused.length, cooling_down: paused.filter((a) => a.resume_at).length,
      alerts: events.filter((e) => e.event === "alert").map((e) => ({ text: e.detail, at: e.created_at })) });
  }
  if (path === "/v1/leads/facets") {
    return json({
      total: 4280,
      never_mailed: 3615,
      categories: [
        { value: "Wholesale & Trading", count: 1420 },
        { value: "Manufacturing & Industrial", count: 980 },
        { value: "Services & Consulting", count: 860 },
        { value: "Retail & Shops", count: 640 },
      ],
      states: [
        { value: "Maharashtra", count: 1120 },
        { value: "Rajasthan", count: 840 },
        { value: "Gujarat", count: 790 },
        { value: "Delhi", count: 610 },
      ],
      source_types: [
        { value: "MCA", count: 1850 },
        { value: "GST", count: 1920 },
        { value: "CSV", count: 510 },
      ],
    });
  }
  if (path === "/v1/templates" && method === "GET") {
    return json({ templates: savedTemplates.map(({ tpl_key, name, subject, tag }) => ({ tpl_key, name, subject, tag })) });
  }
  const tm = /^\/v1\/templates\/(.+)$/.exec(path);
  if (tm) {
    const key = decodeURIComponent(tm[1]);
    if (method === "GET") {
      const found = savedTemplates.find((t) => t.tpl_key === key);
      return found ? json({ template: found }) : json({ error: "not_found", message: "Template not found" }, 404);
    }
    if (method === "PUT") {
      const item = { tpl_key: key, name: body.name || key, subject: body.subject || "", html: body.html || "", tag: body.tag || "custom" };
      const idx = savedTemplates.findIndex((t) => t.tpl_key === key);
      if (idx >= 0) savedTemplates[idx] = item;
      else savedTemplates.unshift(item);
      return json({ template: item });
    }
    if (method === "DELETE") {
      const idx = savedTemplates.findIndex((t) => t.tpl_key === key);
      if (idx >= 0) savedTemplates.splice(idx, 1);
      return json({ ok: true });
    }
  }
  if (path === "/v1/schedules" && method === "GET") {
    return json({ schedules: q.get("counts") === "0" ? schedules.map((s) => ({ ...s, left: null, responses: null })) : schedules });
  }
  if (path === "/v1/limits") {
    if (method === "PATCH") {
      if (body.daily_cap > limits.max_daily_cap) return json({ error: "unprocessable", message: `daily_cap must be 0 to ${limits.max_daily_cap}` }, 422);
      Object.assign(limits, { daily_cap: body.daily_cap, total_cap: body.total_cap });
      limits.today.remaining = Math.max(0, limits.daily_cap - limits.today.sent);
    }
    return json({ limits });
  }
  if (/^\/v1\/schedules\/\w+\/responses$/.test(path)) {
    return json({ responses: responses.filter((x) => !q.get("kind") || x.kind === q.get("kind")) });
  }
  if (path === "/v1/schedules" && method === "POST") {
    if (!body.window?.days?.length) return json({ error: "unprocessable", message: "window.days: ISO weekdays" }, 422);
    const s = { id: "sch0000000" + (schedules.length + 1), template_key: body.template, status: "active", start_date: body.start_date, reserve: body.reserve,
      filter: body.filter, window: { ...body.window, timezone: "Asia/Kolkata" }, today: { date: body.start_date, planned: 0, queued: 0, sent: 0, failed: 0, next_send: null },
      totals: { sent: 0, queued: 0, failed: 0, bounced: 0 }, left: 900, responses: { opened: 0, clicked: 0, replied: 0, unsubscribed: 0, spam: 0 }, followups: null };
    schedules.push(s);
    return json({ schedule: s }, 201);
  }
  const sm = /^\/v1\/schedules\/(\w+)$/.exec(path);
  if (sm && method === "GET") return json({ schedule: schedules.find((x) => x.id === sm[1]) });
  if (sm && method === "DELETE") {
    const [gone] = schedules.splice(schedules.findIndex((x) => x.id === sm[1]), 1);
    return json({ ok: true, cancelled: gone.today.queued });
  }
  if (sm && method === "PATCH") {
    const s = schedules.find((x) => x.id === sm[1]);
    const cancelled = body.status === "paused" ? s.today.queued : 0;
    if (body.status) s.status = body.status;
    if (body.filter) s.filter = body.filter;
    if (body.followups !== undefined) s.followups = body.followups;
    if (body.window) Object.assign(s.window, body.window);
    if (cancelled) s.today.queued = 0;
    return json({ schedule: s, cancelled });
  }
  if (/^\/v1\/sends\/[^/]+\/content$/.test(path)) {
    const s = sends.find((x) => x.id === path.split("/")[3]);
    return json({ id: s.id, to: s.email, status: s.status, exact: s.status !== "queued", subject: "GST registration in 7 days",
      html: '<div style="font:15px Arial;padding:20px"><h2 style="color:#4338ca">Hello Rahul</h2><p>We file GST for shops in <b>Pune</b>.</p><p><a href="https://example.com" style="background:#4338ca;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Book a call</a></p><p style="font-size:12px;color:#777"><a href="#">unsubscribe here</a></p></div>' });
  }
  if (path === "/v1/sends") {
    return json({ sends: sends.filter((s) => (!email || s.email === email) && (!q.get("status") || s.status === q.get("status"))) });
  }
  if (path === "/v1/events") {
    return json({ events: events.filter((e) => (!email || e.email === email) && (!q.get("event") || e.event === q.get("event"))) });
  }
  if (path === "/v1/suppressions") return json({ suppressions: blocks.filter((b) => !email || b.email === email) });
  const dm = /^\/v1\/suppressions\/(.+)$/.exec(path);
  if (dm && method === "DELETE") {
    const i = blocks.findIndex((b) => b.email === decodeURIComponent(dm[1]) && b.reason === "manual");
    if (i < 0) return json({ error: "not_found", message: "Not blocked by hand" }, 404);
    blocks.splice(i, 1);
    return json({ ok: true });
  }
  return json({ error: "not_found", message: "No such endpoint" }, 404);
};

// ---- catalog endpoints (categories, brands, units, products, stock, AI lookup) -------------
const catalogCategories = [
  { id: 1, name: "Electronics", slug: "electronics", category_id: null },
  { id: 2, name: "Laptops", slug: "laptops", category_id: 1 },
  { id: 3, name: "Office Supplies", slug: "office-supplies", category_id: null },
];
const catalogBrands = [
  { id: 1, name: "Dell" },
  { id: 2, name: "Logitech" },
  { id: 3, name: "Samsung" },
];
const catalogUnits = [
  { id: 1, name: "Pcs" },
  { id: 2, name: "Box" },
  { id: 3, name: "Kg" },
];
const catalogProducts = [
  { id: 1, name: "Latitude 5440", unit_id: 1, category_id: 2, brand_id: 1, head: "14-inch Business Laptop" },
];
const catalogAccounts = [
  { id: 10, name: "Stock Inventory" },
  { id: 11, name: "Warehouse B" },
];
const catalogAccountTypes = [
  { id: 1, name: "trading" },
  { id: 2, name: "pl" },
  { id: 3, name: "manufacture" },
  { id: 4, name: "appropriation" },
  { id: 5, name: "bs" },
  { id: 6, name: "stock" },
];
const catalogCompanyGroups = [
  { id: 1, name: "Sundry Debtors", account_type_company_id: null },
  { id: 2, name: "Bank Accounts", account_type_company_id: null },
];
const catalogGstns = [
  { id: 1, gstn: "27ABCDE1234F1Z5", tradename: "INTAX Demo Pvt Ltd", status: "active" },
];
const catalogAccountAttributes = [
  { id: 1, name: "Phone", account_type_id: 5 },
  { id: 2, name: "Payment Terms", account_type_id: 5 },
];
const catalogStock = [];

const before3 = window.fetch;
window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url, location.href);
  const p = url.pathname;
  if (!p.includes("/api/islogin/")) return before3(input, init);
  const method = (init.method ?? "GET").toUpperCase();
  const body = init.body ? JSON.parse(init.body) : {};

  if (p.endsWith("/ai/product-lookup") && method === "POST") {
    await wait(300);
    const qName = String(body.query || "Wireless Mouse").trim();
    return json({
      ok: true,
      source: "demo-ai",
      data: {
        name: qName,
        head: `${qName} — Compact ergonomic edition`,
        short_description: `Reliable ${qName} ready for GST billing and online storefront listings.`,
        description: `Includes standard 1-year manufacturer warranty and retail packaging for ${qName}.`,
        estimated_price: 1499,
        category_name: "Electronics",
        brand_name: "Logitech",
        unit_name: "Pcs",
      },
    });
  }

  if (p.endsWith("/category")) {
    await wait(150);
    if (method === "GET") return json(catalogCategories);
    if (method === "POST") {
      if (!body.name) return json({ success: false, message: "Name is required" }, 400);
      const item = {
        id: catalogCategories.length + 1,
        name: body.name,
        slug: body.slug || body.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        category_id: body.category_id ?? null,
      };
      catalogCategories.push(item);
      return json(item, 201);
    }
  }
  const catEdit = /\/category\/(\d+)$/.exec(p);
  if (catEdit) {
    await wait(150);
    const id = Number(catEdit[1]);
    const item = catalogCategories.find((c) => c.id === id);
    if (!item) return json({ success: false, message: "Category not found" }, 404);
    if (method === "GET") return json(item);
    if (method === "POST") {
      Object.assign(item, {
        name: body.name ?? item.name,
        slug: body.slug ?? item.slug,
        category_id: body.category_id === undefined ? item.category_id : body.category_id,
      });
      return json(item);
    }
  }

  if (p.endsWith("/brand")) {
    await wait(150);
    if (method === "GET") return json(catalogBrands);
    if (method === "POST") {
      const item = { id: catalogBrands.length + 1, name: body.name };
      catalogBrands.push(item);
      return json(item, 201);
    }
  }

  if (p.endsWith("/unit")) {
    await wait(150);
    if (method === "GET") return json(catalogUnits);
    if (method === "POST") {
      const item = { id: catalogUnits.length + 1, name: body.name };
      catalogUnits.push(item);
      return json(item, 201);
    }
  }

  if (p.endsWith("/product")) {
    await wait(200);
    if (method === "GET") return json(catalogProducts);
    if (method === "POST") {
      const item = { id: catalogProducts.length + 1, ...body };
      catalogProducts.push(item);
      return json(item, 201);
    }
  }

  if (/\/book\/\d+\/account$/.test(p)) {
    await wait(120);
    if (method === "GET") return json(catalogAccounts);
    if (method === "POST") {
      const item = { id: catalogAccounts.length + 12, ...body };
      catalogAccounts.push({ id: item.id, name: item.name });
      return json(item, 201);
    }
  }

  if (p.endsWith("/account_type") && method === "GET") {
    await wait(80);
    return json(catalogAccountTypes);
  }

  if (p.endsWith("/account_type_company")) {
    await wait(120);
    if (method === "GET") return json(catalogCompanyGroups);
    if (method === "POST") {
      const item = { id: catalogCompanyGroups.length + 1, name: body.name, account_type_company_id: body.account_type_company_id ?? null };
      catalogCompanyGroups.push(item);
      return json(item, 201);
    }
  }

  if (p.endsWith("/gstn")) {
    await wait(120);
    if (method === "GET") return json(catalogGstns);
    if (method === "POST") {
      const item = { id: catalogGstns.length + 1, gstn: body.gstn, tradename: body.tradename ?? null, status: body.status ?? "active" };
      catalogGstns.push(item);
      return json(item, 201);
    }
  }

  if (p.endsWith("/account_attribute")) {
    await wait(120);
    if (method === "GET") return json(catalogAccountAttributes);
    if (method === "POST") {
      const item = { id: catalogAccountAttributes.length + 1, name: body.name, account_type_id: Number(body.account_type_id) };
      catalogAccountAttributes.push(item);
      return json(item, 201);
    }
  }

  if (/\/book\/\d+\/stock$/.test(p) && method === "POST") {
    await wait(150);
    const row = { id: catalogStock.length + 1, ...body };
    catalogStock.push(row);
    return json(row, 201);
  }

  return before3(input, init);
};
