import { define, esc, localDate, options, TheElement } from '../core/the-element';

/**
 * <the-mail-schedules api="https://intaxing.in" endpoint="/api/isuper/email-template/campaign">
 *
 * Outreach schedules in the_campaign: one template to a lead segment, sent at random times inside
 * a window, within each account's warm-up and the outreach cap (the_campaign decides how many a
 * day). Create one, see today's planned / queued / sent / failed and the next send, pause or
 * resume (pausing cancels today's queued mail; those leads are picked again later).
 *
 * Each schedule shows its filter in words, what it sent so far, and how many matching leads are still
 * to get it: a schedule keeps going, so leads that arrive later and match are mailed too. "Show sends"
 * lists who it mailed.
 *
 * Backend (the host forwards to the_campaign /v1 with its key):
 *   GET   {endpoint}/v1/schedules        GET {endpoint}/v1/templates
 *   GET   {endpoint}/v1/sends?schedule=:id&limit=50
 *   POST  {endpoint}/v1/schedules        {template, filter, start_date, window, reserve}
 *   PATCH {endpoint}/v1/schedules/:id    {status}
 * Events: the-schedule-created {id, template}, the-schedule-changed {id, status, cancelled}.
 */

interface Schedule {
  id: string;
  template_key: string;
  status: 'active' | 'paused';
  start_date: string;
  reserve: number;
  filter: Record<string, unknown>;
  window: { days: number[]; from: string; to: string; timezone: string };
  today: { date: string; planned: number; queued: number; sent: number; failed: number; next_send: string | null };
  /** Since it started (newer the_campaign). */
  totals?: { sent: number; queued: number; failed: number; bounced: number };
  /** Matching leads still to get its template; null when the count failed (newer the_campaign). */
  left?: number | null;
}
interface Send {
  email: string;
  status: string;
  created_at: string;
  updated_at?: string;
  error?: string | null;
}
interface Template {
  tpl_key: string;
  name: string;
  subject: string;
}
interface FacetRow {
  value: string;
  count: number;
}
interface Facets {
  total: number;
  never_mailed: number;
  categories: FacetRow[];
  states: FacetRow[];
  source_types: FacetRow[];
}
interface State {
  list: Schedule[] | null;
  templates: Template[];
  /** Schedule whose sends are shown, and the sends loaded per schedule. */
  open: string;
  sends: Record<string, Send[]>;
  facets: Facets | null;
  error: string;
  notice: string;
  busy: string;
  adding: boolean;
  template: string;
  city: string;
  region: string;
  category: string;
  sourceType: string;
  q: string;
  minScore: string;
  maxScore: string;
  professionals: 'exclude' | 'include' | 'only';
  registeredFrom: string;
  registeredTo: string;
  registeredOlderThanDays: string;
  neverMailed: boolean;
  cooldownDays: string;
  order: '' | 'oldest' | 'newest';
  startDate: string;
  days: number[];
  from: string;
  to: string;
  reserve: string;
  editingId: string;
  editOrder: '' | 'oldest' | 'newest';
  editOlderDays: string;
  editWithinDays: string;
  editMinScore: string;
  editDays: number[];
  editFrom: string;
  editTo: string;
}

const DAY = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export class TheMailSchedules extends TheElement<State> {
  protected state: State = {
    list: null,
    templates: [],
    open: '',
    sends: {},
    facets: null,
    error: '',
    notice: '',
    busy: '',
    adding: false,
    template: '',
    city: '',
    region: '',
    category: '',
    sourceType: '',
    q: '',
    minScore: '',
    maxScore: '',
    professionals: 'exclude',
    registeredFrom: '',
    registeredTo: '',
    registeredOlderThanDays: '',
    neverMailed: true,
    cooldownDays: '365',
    order: '',
    startDate: localDate(),
    days: [1, 2, 3, 4, 5, 6],
    from: '09:00',
    to: '19:00',
    reserve: '40',
    editingId: '',
    editOrder: '',
    editOlderDays: '',
    editWithinDays: '',
    editMinScore: '',
    editDays: [1, 2, 3, 4, 5, 6],
    editFrom: '09:00',
    editTo: '19:00',
  };

  protected override actions = {
    toggleAdd: () => this.set({ adding: !this.state.adding, error: '', notice: '' }),
    day: (el: HTMLElement) => {
      const d = Number(el.dataset['day']);
      const days = this.state.days.includes(d) ? this.state.days.filter((x) => x !== d) : [...this.state.days, d].sort();
      this.set({ days });
    },
    create: () => this.create(),
    pause: (el: HTMLElement) => this.status(el.dataset['id']!, 'paused'),
    resume: (el: HTMLElement) => this.status(el.dataset['id']!, 'active'),
    reload: () => this.load(),
    sends: (el: HTMLElement) => this.toggleSends(el.dataset['id']!),
    edit: (el: HTMLElement) => this.openEdit(el.dataset['id']!),
    cancelEdit: () => this.set({ editingId: '' }),
    editDay: (el: HTMLElement) => {
      const d = Number(el.dataset['day']);
      const editDays = this.state.editDays.includes(d)
        ? this.state.editDays.filter((x) => x !== d)
        : [...this.state.editDays, d].sort();
      this.set({ editDays });
    },
    saveEdit: () => this.saveEdit(),
  };

  private openEdit(id: string) {
    if (this.state.editingId === id) return this.set({ editingId: '' });
    const x = this.state.list?.find((s) => s.id === id);
    if (!x) return;
    const f = x.filter ?? {};
    this.set({
      editingId: id,
      error: '',
      notice: '',
      editOrder: (f['order'] === 'oldest' || f['order'] === 'newest' ? f['order'] : '') as '' | 'oldest' | 'newest',
      editOlderDays: f['registered_older_than_days'] != null ? String(f['registered_older_than_days']) : '',
      editWithinDays: f['registered_within_days'] != null ? String(f['registered_within_days']) : '',
      editMinScore: f['min_score'] != null ? String(f['min_score']) : '',
      editDays: [...(x.window?.days ?? [1, 2, 3, 4, 5, 6])],
      editFrom: x.window?.from ?? '09:00',
      editTo: x.window?.to ?? '19:00',
    });
  }

  private async saveEdit() {
    const s = this.state;
    const x = s.list?.find((item) => item.id === s.editingId);
    if (!x) return;
    const nextFilter: Record<string, unknown> = { ...(x.filter ?? {}) };
    if (s.editOrder) nextFilter['order'] = s.editOrder;
    else delete nextFilter['order'];
    if (s.editOlderDays.trim()) nextFilter['registered_older_than_days'] = Number(s.editOlderDays);
    else delete nextFilter['registered_older_than_days'];
    if (s.editWithinDays.trim()) nextFilter['registered_within_days'] = Number(s.editWithinDays);
    else delete nextFilter['registered_within_days'];
    if (s.editMinScore.trim()) nextFilter['min_score'] = Number(s.editMinScore);
    else delete nextFilter['min_score'];
    this.set({ busy: 'edit:' + x.id, error: '', notice: '' });
    try {
      await this.api().patch(`${this.endpoint()}/v1/schedules/${encodeURIComponent(x.id)}`, {
        filter: nextFilter,
        window: { days: s.editDays, from: s.editFrom, to: s.editTo },
      });
      this.set({ busy: '', editingId: '', notice: 'Schedule updated.' });
      await this.load();
    } catch (e) {
      this.set({ busy: '' });
      this.fail(e);
    }
  }

  private async toggleSends(id: string) {
    if (this.state.open === id) return this.set({ open: '' });
    this.set({ open: id, busy: 'sends:' + id, error: '' });
    try {
      const r = await this.api().get<{ sends: Send[] }>(
        `${this.endpoint()}/v1/sends?schedule=${encodeURIComponent(id)}&limit=50`,
      );
      this.set({ sends: { ...this.state.sends, [id]: r.sends ?? [] }, busy: '' });
    } catch (e) {
      this.set({ busy: '' });
      this.fail(e);
    }
  }

  private endpoint() {
    return (this.getAttribute('endpoint') ?? '/api/isuper/email-template/campaign').replace(/\/+$/, '');
  }

  protected override async init() {
    await this.load();
  }

  /** Public method for host apps to refresh schedules, templates & lead facets. */
  public async reload() {
    await this.load();
  }

  /** Public method: sync templates from the_campaign and open the New Schedule form pre-filled. */
  public async openNewSchedule(opts: { template: string; sourceType?: string; category?: string }) {
    await this.load();
    this.set({
      adding: true,
      template: opts.template || this.state.template,
      sourceType: opts.sourceType !== undefined ? opts.sourceType : this.state.sourceType,
      category: opts.category !== undefined ? opts.category : this.state.category,
      error: '',
      notice: `Template "${opts.template}" synced from the_campaign. Set your lead filters and window below, then click Create schedule.`,
    });
  }

  private async load() {
    const api = this.api();
    const [s, t, facets] = await Promise.all([
      api.get<{ schedules: Schedule[] }>(`${this.endpoint()}/v1/schedules`),
      api.get<{ templates: Template[] }>(`${this.endpoint()}/v1/templates`),
      api.get<Facets>(`${this.endpoint()}/v1/leads/facets`).catch(() => null),
    ]);
    this.set({
      list: s.schedules ?? [],
      templates: t.templates ?? [],
      facets,
      template: this.state.template || t.templates?.[0]?.tpl_key || '',
    });
  }

  private async create() {
    const s = this.state;
    const filter: Record<string, unknown> = {};
    if (s.city.trim()) filter['city'] = s.city.trim();
    if (s.region.trim()) filter['state'] = s.region.trim();
    if (s.category.trim()) filter['category'] = s.category.trim();
    if (s.sourceType.trim()) filter['source_type'] = s.sourceType.trim();
    if (s.q.trim()) filter['q'] = s.q.trim();
    if (s.minScore.trim()) filter['min_score'] = Number(s.minScore);
    if (s.maxScore.trim()) filter['max_score'] = Number(s.maxScore);
    if (s.professionals === 'include') filter['include_professionals'] = true;
    if (s.professionals === 'only') filter['professionals_only'] = true;
    if (s.registeredFrom) filter['registered_from'] = s.registeredFrom;
    if (s.registeredTo) filter['registered_to'] = s.registeredTo;
    if (s.registeredOlderThanDays.trim()) filter['registered_older_than_days'] = Number(s.registeredOlderThanDays);
    if (s.neverMailed) filter['never_mailed'] = true;
    if (s.cooldownDays.trim() !== '') filter['cooldown_days'] = Number(s.cooldownDays);
    if (s.order) filter['order'] = s.order;
    this.set({ busy: 'create', error: '', notice: '' });
    const r = await this.api().post<{ schedule: Schedule }>(`${this.endpoint()}/v1/schedules`, {
      template: s.template,
      filter,
      start_date: s.startDate,
      window: { days: s.days, from: s.from, to: s.to },
      reserve: Number(s.reserve || 40),
    });
    this.emit('the-schedule-created', { id: r.schedule.id, template: r.schedule.template_key });
    this.set({ busy: '', adding: false, notice: `Schedule for "${r.schedule.template_key}" created. the_campaign plans it each morning.` });
    await this.load();
  }

  private async status(id: string, status: 'active' | 'paused') {
    this.set({ busy: id, error: '', notice: '' });
    const r = await this.api().patch<{ cancelled: number }>(`${this.endpoint()}/v1/schedules/${encodeURIComponent(id)}`, { status });
    this.emit('the-schedule-changed', { id, status, cancelled: r.cancelled ?? 0 });
    this.set({
      busy: '',
      notice: status === 'paused' ? `Paused; ${r.cancelled ?? 0} queued mails cancelled (those leads are picked again later).` : 'Resumed; it is planned again from tomorrow morning.',
    });
    await this.load();
  }

  protected override styles() {
    return `
      .sch { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; padding: 10px 0; border-top: 1px solid var(--_border); }
      .days button { padding: 4px 8px; min-width: 42px; }
      .days button.on { background: var(--_primary); color: var(--_on-primary); border-color: var(--_primary); }
      .stat { display: inline-block; margin-right: 10px; }
      .sends { grid-column: 1 / -1; max-height: 260px; overflow: auto; }
      /* Narrow (a phone): one column, the buttons go under the text. */
      @container (max-width: 560px) {
        .sch { grid-template-columns: 1fr; }
        .stat { margin-right: 8px; }
      }
      .sends table { width: 100%; border-collapse: collapse; font-size: 12px; }
      .sends td, .sends th { text-align: left; padding: 3px 6px; border-top: 1px solid var(--_border); }
    `;
  }

  protected view(): string {
    const s = this.state;
    if (!s.list) return `<div class="card">${this.errorView() || '<span class="muted">Loading schedules…</span>'}</div>`;
    return `
<div class="card stack">
  <div class="row"><h3>Outreach schedules</h3><span class="spread"></span>
    <button class="link" data-action="reload">Refresh</button>
    <button class="${s.adding ? '' : 'primary'}" data-action="toggleAdd" ${s.templates.length ? '' : 'disabled'}>${s.adding ? 'Close' : 'New schedule'}</button></div>
  <div class="muted">the_campaign decides how many go each day (warm-up, caps, bounces) and spreads them over the window.</div>
  ${s.notice ? `<div class="notice info">${esc(s.notice)}</div>` : ''}
  ${this.errorView()}
  ${!s.templates.length ? '<div class="muted">No templates in the_campaign yet: save a template first.</div>' : ''}
  ${s.adding ? this.formView() : ''}
  ${s.list.length ? s.list.map((x) => this.rowView(x)).join('') : (s.adding ? '' : '<div class="muted">No schedules yet.</div>')}
</div>`;
  }

  private formView(): string {
    const s = this.state;
    const tpl = Object.fromEntries(s.templates.map((t) => [t.tpl_key, `${t.name} · ${t.subject}`]));
    const profOpts = {
      exclude: 'Exclude professionals (CA / tax)',
      include: 'Include professionals',
      only: 'Professionals only',
    };
    const orderOpts = {
      '': 'Best score first',
      oldest: 'Oldest registrations first',
      newest: 'Newest leads first',
    };
    const facetOpts = (rows: FacetRow[] | undefined, allLabel: string, current: string) => {
      const items = rows ?? [];
      const hasCur = !current || items.some((r) => r.value === current);
      return [
        `<option value="">${esc(allLabel)}</option>`,
        ...(!hasCur ? [`<option value="${esc(current)}" selected>${esc(current)}</option>`] : []),
        ...items.map(
          (r) =>
            `<option value="${esc(r.value)}" ${r.value === current ? 'selected' : ''}>${esc(r.value)} (${r.count.toLocaleString()})</option>`,
        ),
      ].join('');
    };
    return `
<div class="soft stack">
  <label>Template<select data-model="template">${options(tpl, s.template)}</select></label>
  <div class="grid">
    <label>Professionals<select data-model="professionals">${options(profOpts, s.professionals)}</select></label>
    <label>Source<select data-model="sourceType">${facetOpts(s.facets?.source_types, 'All sources', s.sourceType)}</select></label>
    <label>Registered from<input type="date" data-model="registeredFrom" value="${esc(s.registeredFrom)}"></label>
    <label>Registered to<input type="date" data-model="registeredTo" value="${esc(s.registeredTo)}"></label>
    <label>Skip registered in last … days (optional)<input type="number" min="1" max="3650" data-model="registeredOlderThanDays" value="${esc(s.registeredOlderThanDays)}" placeholder="e.g. 90"></label>
    <label>Category<select data-model="category">${facetOpts(s.facets?.categories, 'All categories', s.category)}</select></label>
    <label>State<select data-model="region">${facetOpts(s.facets?.states, 'All states', s.region)}</select></label>
    <label>City (optional)<input data-model="city" value="${esc(s.city)}"></label>
    <label>Keyword search (optional)<input data-model="q" value="${esc(s.q)}" placeholder="name, GSTIN, email..."></label>
    <label>Min. lead score<input type="number" min="0" max="100" data-model="minScore" value="${esc(s.minScore)}"></label>
    <label>Max. lead score<input type="number" min="0" max="100" data-model="maxScore" value="${esc(s.maxScore)}"></label>
    <label>Cross-business cooldown (days)<input type="number" min="0" max="3650" data-model="cooldownDays" value="${esc(s.cooldownDays)}"></label>
    <label>Lead order<select data-model="order">${options(orderOpts, s.order)}</select></label>
    <label class="row" style="align-items:center;gap:6px;padding-top:18px"><input type="checkbox" data-model="neverMailed" ${s.neverMailed ? 'checked' : ''} style="width:auto"> Never mailed only</label>
  </div>
  <div class="row days">${[1, 2, 3, 4, 5, 6, 7].map((d) =>
      `<button data-action="day" data-day="${d}" class="${s.days.includes(d) ? 'on' : ''}">${DAY[d]}</button>`
    ).join('')}</div>
  <div class="grid">
    <label>From<input type="time" data-model="from" value="${esc(s.from)}"></label>
    <label>To<input type="time" data-model="to" value="${esc(s.to)}"></label>
    <label>Start date<input type="date" data-model="startDate" value="${esc(s.startDate)}"></label>
    <label>Keep free for app mail (per account)<input type="number" min="0" data-model="reserve" value="${esc(s.reserve)}"></label>
  </div>
  <div class="row"><button class="primary" data-action="create" ${s.busy || !s.template || !s.days.length ? 'disabled' : ''}>${
      s.busy === 'create' ? 'Creating…' : 'Create schedule'
    }</button><span class="muted">${s.facets ? `${s.facets.never_mailed.toLocaleString()} never-mailed of ${s.facets.total.toLocaleString()} total leads.` : 'Leads that are blocked or already got this template are skipped.'}</span></div>
</div>`;
  }

  /** The filter in words: "Category: X · new leads (last 30 days) · score 40+ · CAs left out". */
  private describe(f: Record<string, unknown>): string {
    const v = (k: string) => f[k];
    const parts: string[] = [];
    const list = (x: unknown) => (Array.isArray(x) ? x : [x]).map((c) => (c === '-' ? 'not classified' : String(c))).join(' / ');
    if (v('category')) parts.push(`Category: ${list(v('category'))}`);
    if (Array.isArray(v('categories')) && (v('categories') as unknown[]).length) parts.push(`Categories: ${list(v('categories'))}`);
    if (v('pool') === 'fresh') parts.push(`new leads (last ${v('fresh_days') ?? 30} days), newest first`);
    if (v('pool') === 'backlog') parts.push(`older leads, best score first`);
    if (v('order') === 'oldest') parts.push('oldest leads first');
    if (v('order') === 'newest') parts.push('newest leads first');
    if (v('source_type')) parts.push(String(v('source_type')));
    if (v('state')) parts.push(`State: ${v('state')}`);
    if (v('city')) parts.push(`City: ${v('city')}`);
    if (v('registered_within_days')) parts.push(`registered in the last ${v('registered_within_days')} days`);
    if (v('registered_older_than_days')) parts.push(`registered more than ${v('registered_older_than_days')} days ago`);
    if (v('registered_from') || v('registered_to')) parts.push(`registered ${v('registered_from') ?? '…'} to ${v('registered_to') ?? '…'}`);
    if (v('min_score') !== undefined || v('max_score') !== undefined) parts.push(`score ${v('min_score') ?? 0}–${v('max_score') ?? 100}`);
    if (v('q')) parts.push(`text "${v('q')}"`);
    if (v('professionals_only')) parts.push('CAs / tax professionals only');
    else if (!v('include_professionals')) parts.push('CAs left out');
    if (v('never_mailed')) parts.push('never mailed before');
    if (v('own_gap_days')) parts.push(`no second mail within ${v('own_gap_days')} days`);
    if (v('share')) parts.push(`${v('share')} share of the day`);
    return parts.join(' · ') || 'all leads';
  }

  private sendsView(x: Schedule): string {
    if (this.state.open !== x.id) return '';
    if (this.state.busy === 'sends:' + x.id) return '<div class="sends muted">Loading sends…</div>';
    const list = this.state.sends[x.id] ?? [];
    if (!list.length) return '<div class="sends muted">Nothing sent yet.</div>';
    const cls = (st: string) => (st === 'sent' ? 'good' : st === 'queued' ? 'muted' : 'bad');
    return `<div class="sends"><table><tr><th>When</th><th>To</th><th>Status</th></tr>${
      list.map((s) =>
        `<tr><td>${esc(new Date(s.updated_at || s.created_at).toLocaleString())}</td><td>${esc(s.email)}</td><td class="${cls(s.status)}">${esc(s.status)}${
          s.error ? ` <span class="muted">${esc(s.error)}</span>` : ''
        }</td></tr>`
      ).join('')
    }</table>${list.length >= 50 ? '<div class="muted">Latest 50. The mail log has the rest.</div>' : ''}</div>`;
  }

  private editView(x: Schedule): string {
    const s = this.state;
    if (s.editingId !== x.id) return '';
    const orderOpts = { '': 'Best score first', oldest: 'Oldest registrations first', newest: 'Newest leads first' };
    const busy = s.busy === 'edit:' + x.id;
    return `
<div class="sends soft stack" style="margin-top:8px">
  <div class="grid">
    <label>Lead order<select data-model="editOrder">${options(orderOpts, s.editOrder)}</select></label>
    <label>Skip registered in last … days<input type="number" min="1" max="3650" data-model="editOlderDays" value="${esc(s.editOlderDays)}" placeholder="e.g. 90"></label>
    <label>Only registered in last … days<input type="number" min="1" max="3650" data-model="editWithinDays" value="${esc(s.editWithinDays)}" placeholder="any"></label>
    <label>Min. lead score<input type="number" min="0" max="100" data-model="editMinScore" value="${esc(s.editMinScore)}"></label>
  </div>
  <div class="row days">${[1, 2, 3, 4, 5, 6, 7].map((d) =>
      `<button data-action="editDay" data-day="${d}" class="${s.editDays.includes(d) ? 'on' : ''}">${DAY[d]}</button>`
    ).join('')}</div>
  <div class="grid">
    <label>From<input type="time" data-model="editFrom" value="${esc(s.editFrom)}"></label>
    <label>To<input type="time" data-model="editTo" value="${esc(s.editTo)}"></label>
  </div>
  <div class="row">
    <button class="primary" data-action="saveEdit" ${busy || !s.editDays.length ? 'disabled' : ''}>${busy ? 'Saving…' : 'Save changes'}</button>
    <button data-action="cancelEdit" ${busy ? 'disabled' : ''}>Cancel</button>
  </div>
</div>`;
  }

  private rowView(x: Schedule): string {
    const f = this.describe(x.filter ?? {});
    const t = x.today;
    const busy = this.state.busy === x.id;
    const tot = x.totals;
    const totals = tot
      ? `<div><span class="stat">so far: <b class="good">${tot.sent.toLocaleString()}</b> sent</span>${
        tot.failed ? `<span class="stat warn">${tot.failed} failed</span>` : ''
      }${tot.bounced ? `<span class="stat bad">${tot.bounced} bounced</span>` : ''}${
        typeof x.left === 'number'
          ? `<span class="stat"><b>${x.left.toLocaleString()}</b> matching leads still to get it</span><span class="muted">new matching leads join by themselves</span>`
          : ''
      }</div>`
      : '';
    return `
<div class="sch">
  <div><b>${esc(x.template_key)}</b> <span class="chip ${x.status === 'active' ? 'good' : 'warn'}">${x.status}</span>
    <div class="muted">${esc(f)} · ${x.window.days.map((d) => DAY[d]).join(' ')} ${esc(x.window.from)}–${esc(x.window.to)} · from ${esc(x.start_date)}</div>
    <div><span class="stat">today: <b>${t.planned}</b> planned</span><span class="stat">${t.queued} queued</span><span class="stat good">${t.sent} sent</span>${
      t.failed ? `<span class="stat warn">${t.failed} failed</span>` : ''
    }${t.next_send ? `<span class="muted">next ${esc(new Date(t.next_send).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))}</span>` : ''}</div>${totals}</div>
  <div class="row">${x.status === 'active'
      ? `<button data-action="pause" data-id="${esc(x.id)}" ${busy ? 'disabled' : ''}>Pause</button>`
      : `<button class="primary" data-action="resume" data-id="${esc(x.id)}" ${busy ? 'disabled' : ''}>Resume</button>`}
    <button class="link" data-action="edit" data-id="${esc(x.id)}">${this.state.editingId === x.id ? 'Close' : 'Edit'}</button>
    <button class="link" data-action="sends" data-id="${esc(x.id)}">${this.state.open === x.id ? 'Hide sends' : 'Show sends'}</button></div>
  ${this.editView(x)}
  ${this.sendsView(x)}
</div>`;
  }
}

define('the-mail-schedules', TheMailSchedules);
