import { define, esc, localDate, options, TheElement } from '../core/the-element';
import { type MailContent, mailContentView } from './mail-content';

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
 *   PATCH {endpoint}/v1/schedules/:id    {status, filter, window, reserve, plan_now}
 * Newer the_campaign; each part stays hidden when the backend (or the host's proxy) has no such path:
 *   GET   {endpoint}/v1/schedules?counts=0, then /v1/schedules/:id    fast list, then its slow numbers
 *   GET   {endpoint}/v1/schedules/:id/responses?kind=    DELETE {endpoint}/v1/schedules/:id
 *   PATCH {endpoint}/v1/schedules/:id    {followups}: what happens after a lead opens, or doesn't
 *   GET | PATCH {endpoint}/v1/limits     {daily_cap, total_cap, plan_now}
 *   GET   {endpoint}/v1/health           what the accounts' warm-up allows today
 * With the attribute can-view-content (GET {endpoint}/v1/sends/:id/content) the listed sends can be opened
 * to see what each mail said.
 * Events: the-schedule-created {id, template}, the-schedule-changed {id, status, cancelled},
 *   the-schedule-deleted {id, cancelled}, the-schedules-loaded {total, active, paused},
 *   the-limits-changed {daily_cap, total_cap}.
 */

type Kind = 'opened' | 'clicked' | 'replied' | 'unsubscribed' | 'spam';
interface Limits {
  daily_cap: number;
  total_cap: number;
  max_daily_cap: number;
  max_total_cap: number;
  today: { sent: number; remaining: number };
}
/** What the_campaign does after the first mail. */
interface Followups {
  steps: { template: string; after_days: number; when: 'opened' | 'always' }[];
  retry: { subjects: string[]; gap_days: number } | null;
  on_open: { template: string; after_minutes: number; reserve: number } | null;
  share: number;
  since?: string | null;
}
interface ResponseRow {
  email: string;
  kind: Kind;
  at: string;
  times: number;
}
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
  /** Leads that did each; undefined on an older the_campaign, null while not counted. */
  responses?: Record<Kind, number> | null;
  /** undefined on an older the_campaign; null = only the first mail. */
  followups?: Followups | null;
  engagement?: { followups: number; retries?: number; open_mails: number } | null;
}
interface Send {
  id: string;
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
  /** Send whose content is shown (attribute can-view-content). */
  viewing: string;
  content: MailContent | null;
  contentError: string;
  /** Schedules whose sends are all loaded. */
  ended: Record<string, boolean>;
  facets: Facets | null;
  error: string;
  notice: string;
  busy: string;
  /** null: this backend has no /v1/limits. */
  limits: Limits | null;
  /** What the active accounts' warm-up allows today; null = not known. */
  warmup: number | null;
  editingLimits: boolean;
  dailyCap: string;
  totalCap: string;
  limitsToday: boolean;
  show: 'all' | 'active' | 'paused';
  /** Schedule waiting for "yes, delete". */
  deleting: string;
  responsesOf: string;
  kind: Kind | '';
  responses: ResponseRow[] | null;
  /** Schedule whose follow-ups are being edited. */
  followingUp: string;
  onOpen: string;
  onOpenMinutes: string;
  steps: Followups['steps'];
  retrySubjects: string;
  retryDays: string;
  followShare: string;
  maxPerDay: string;
  share: string;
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
  editMaxScore: string;
  editCategory: string;
  editRegion: string;
  editCity: string;
  editSource: string;
  editNeverMailed: boolean;
  editOwnGap: string;
  editCooldown: string;
  editMaxPerDay: string;
  editShare: string;
  editReserve: string;
  editToday: boolean;
  editDays: number[];
  editFrom: string;
  editTo: string;
}

const KINDS: Record<Kind, string> = {
  opened: 'Opened',
  clicked: 'Clicked',
  replied: 'Replied',
  unsubscribed: 'Unsubscribed',
  spam: 'Marked as spam',
};
const PAGE = 50;

const DAY = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export class TheMailSchedules extends TheElement<State> {
  protected state: State = {
    list: null,
    templates: [],
    open: '',
    sends: {},
    viewing: '',
    content: null,
    contentError: '',
    ended: {},
    facets: null,
    error: '',
    notice: '',
    busy: '',
    limits: null,
    warmup: null,
    editingLimits: false,
    dailyCap: '',
    totalCap: '',
    limitsToday: true,
    show: 'all',
    deleting: '',
    responsesOf: '',
    kind: '',
    responses: null,
    followingUp: '',
    onOpen: '',
    onOpenMinutes: '30',
    steps: [],
    retrySubjects: '',
    retryDays: '3',
    followShare: '50',
    maxPerDay: '',
    share: '',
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
    editMaxScore: '',
    editCategory: '',
    editRegion: '',
    editCity: '',
    editSource: '',
    editNeverMailed: false,
    editOwnGap: '',
    editCooldown: '',
    editMaxPerDay: '',
    editShare: '',
    editReserve: '40',
    editToday: false,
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
    content: (el: HTMLElement) => this.viewContent(el.dataset['id']!),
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
    show: (el: HTMLElement) => this.set({ show: el.dataset['show'] as State['show'] }),
    pauseAll: () => this.statusAll('paused'),
    resumeAll: () => this.statusAll('active'),
    askDelete: (el: HTMLElement) => this.set({ deleting: el.dataset['id']!, error: '', notice: '' }),
    keep: () => this.set({ deleting: '' }),
    delete: (el: HTMLElement) => this.deleteSchedule(el.dataset['id']!),
    responses: (el: HTMLElement) =>
      this.state.responsesOf === el.dataset['id'] ? this.set({ responsesOf: '' }) : this.loadResponses(el.dataset['id']!, ''),
    kind: (el: HTMLElement) => this.loadResponses(this.state.responsesOf, el.dataset['kind'] as Kind | ''),
    moreSends: (el: HTMLElement) => this.moreSends(el.dataset['id']!),
    editLimits: () => {
      const l = this.state.limits!;
      this.set({ editingLimits: !this.state.editingLimits, dailyCap: String(l.daily_cap), totalCap: String(l.total_cap), error: '', notice: '' });
    },
    saveLimits: () => this.saveLimits(),
    follow: (el: HTMLElement) => this.openFollowups(el.dataset['id']!),
    addStep: () => {
      this.readSteps();
      this.setSteps([...this.state.steps, { template: this.state.templates[0]?.tpl_key ?? '', after_days: 3, when: 'opened' }]);
    },
    dropStep: (el: HTMLElement) => {
      this.readSteps();
      this.setSteps(this.state.steps.filter((_, i) => i !== Number(el.dataset['i'])));
    },
    saveFollowups: () => this.saveFollowups(),
  };

  private dropping = false;
  /** Draws these steps (render() would otherwise read the old rows back). */
  private setSteps(steps: Followups['steps'], more: Partial<State> = {}) {
    this.dropping = true;
    this.set({ ...more, steps });
    this.dropping = false;
  }

  private openFollowups(id: string) {
    if (this.state.followingUp === id) return this.set({ followingUp: '' });
    const f = this.state.list?.find((x) => x.id === id)?.followups;
    this.setSteps((f?.steps ?? []).map((x) => ({ ...x })), {
      followingUp: id,
      error: '',
      notice: '',
      onOpen: f?.on_open?.template ?? '',
      onOpenMinutes: String(f?.on_open?.after_minutes ?? 30),
      retrySubjects: (f?.retry?.subjects ?? []).join('\n'),
      retryDays: String(f?.retry?.gap_days ?? 3),
      followShare: String(f?.share ?? 50),
    });
  }

  /** The step rows are a list, so they are read from the form instead of through data-model. */
  private readSteps() {
    this.state.steps = [...this.root.querySelectorAll<HTMLElement>('[data-step]')].map((row) => ({
      template: row.querySelector<HTMLSelectElement>('[data-f="template"]')!.value,
      after_days: Number(row.querySelector<HTMLInputElement>('[data-f="days"]')!.value) || 3,
      when: row.querySelector<HTMLSelectElement>('[data-f="when"]')!.value === 'always' ? 'always' : 'opened',
    }));
  }

  private async saveFollowups() {
    this.readSteps();
    const s = this.state;
    const id = s.followingUp;
    const old = s.list?.find((x) => x.id === id)?.followups;
    const subjects = s.retrySubjects.split('\n').map((x) => x.trim()).filter(Boolean);
    const some = s.onOpen || s.steps.length || subjects.length;
    const followups = !some ? null : {
      steps: s.steps,
      retry: subjects.length ? { subjects, gap_days: Number(s.retryDays) || 3 } : null,
      on_open: s.onOpen
        ? { template: s.onOpen, after_minutes: Number(s.onOpenMinutes || 0), reserve: old?.on_open?.reserve ?? 20 }
        : null,
      share: Number(s.followShare) || 50,
    };
    this.set({ busy: 'follow', error: '', notice: '' });
    try {
      await this.api().patch(`${this.endpoint()}/v1/schedules/${encodeURIComponent(id)}`, { followups });
      this.set({
        busy: '',
        followingUp: '',
        notice: followups ? 'Follow-ups saved. A reply, an unsubscribe or a bounce stops them for that lead.' : 'Follow-ups switched off.',
      });
      await this.load();
    } catch (e) {
      this.set({ busy: '' });
      this.fail(e);
    }
  }

  private async saveLimits() {
    const s = this.state;
    if (!s.dailyCap.trim() || !s.totalCap.trim()) return this.set({ error: 'Fill in both limits.' });
    this.set({ busy: 'limits', error: '', notice: '' });
    try {
      const r = await this.api().patch<{ limits: Limits }>(`${this.endpoint()}/v1/limits`, {
        daily_cap: Number(s.dailyCap),
        total_cap: Number(s.totalCap),
        plan_now: s.limitsToday,
      });
      this.emit('the-limits-changed', { daily_cap: r.limits.daily_cap, total_cap: r.limits.total_cap });
      this.set({
        busy: '',
        limits: r.limits,
        editingLimits: false,
        notice: `Limits saved. ${s.limitsToday ? 'Running campaigns use them within a few minutes, if today\'s sending window is still open.' : 'They count from the next plan (tomorrow morning).'}`,
      });
    } catch (e) {
      this.set({ busy: '' });
      this.fail(e);
    }
  }

  private async statusAll(status: 'active' | 'paused') {
    const list = (this.state.list ?? []).filter((x) => x.status !== status);
    this.set({ busy: 'all', error: '', notice: '' });
    let done = 0, cancelled = 0;
    const failed: string[] = [];
    for (const x of list) {
      try {
        const r = await this.api().patch<{ cancelled: number }>(`${this.endpoint()}/v1/schedules/${encodeURIComponent(x.id)}`, {
          status,
          ...(status === 'active' ? { plan_now: true } : {}),
        });
        done++;
        cancelled += r.cancelled ?? 0;
        this.emit('the-schedule-changed', { id: x.id, status, cancelled: r.cancelled ?? 0 });
      } catch (e) {
        failed.push(`${x.template_key}: ${e instanceof Error ? e.message : e}`);
      }
    }
    await this.load();
    this.set({
      busy: '',
      notice: status === 'paused' ? `${done} paused; ${cancelled} queued mails cancelled.` : `${done} resumed.`,
      error: failed.join(' · '),
    });
  }

  private async deleteSchedule(id: string) {
    this.set({ busy: id, error: '', notice: '' });
    try {
      const r = await this.api().delete<{ cancelled: number }>(`${this.endpoint()}/v1/schedules/${encodeURIComponent(id)}`);
      this.emit('the-schedule-deleted', { id, cancelled: r?.cancelled ?? 0 });
      this.set({ busy: '', deleting: '', notice: `Deleted; ${r?.cancelled ?? 0} queued mails cancelled. Its sends stay in the mail log.` });
      await this.load();
    } catch (e) {
      this.set({ busy: '' });
      this.fail(e);
    }
  }

  private async loadResponses(id: string, kind: Kind | '') {
    this.set({ responsesOf: id, kind, responses: null, error: '' });
    try {
      const r = await this.api().get<{ responses: ResponseRow[] }>(
        `${this.endpoint()}/v1/schedules/${encodeURIComponent(id)}/responses?limit=200${kind ? `&kind=${kind}` : ''}`,
      );
      // Another schedule or kind may have been picked meanwhile.
      if (this.state.responsesOf === id && this.state.kind === kind) this.set({ responses: r.responses ?? [] });
    } catch (e) {
      this.set({ responses: [] });
      this.fail(e);
    }
  }

  private async moreSends(id: string) {
    const have = this.state.sends[id] ?? [];
    this.set({ busy: 'more:' + id });
    try {
      const r = await this.api().get<{ sends: Send[] }>(
        `${this.endpoint()}/v1/sends?schedule=${encodeURIComponent(id)}&limit=${PAGE}&offset=${have.length}`,
      );
      const more = r.sends ?? [];
      this.set({ busy: '', sends: { ...this.state.sends, [id]: [...have, ...more] }, ended: { ...this.state.ended, [id]: more.length < PAGE } });
    } catch (e) {
      this.set({ busy: '' });
      this.fail(e);
    }
  }

  private openEdit(id: string) {
    if (this.state.editingId === id) return this.set({ editingId: '' });
    const x = this.state.list?.find((s) => s.id === id);
    if (!x) return;
    const f = x.filter ?? {};
    const text = (k: string) => (f[k] != null ? String(f[k]) : '');
    this.set({
      editingId: id,
      error: '',
      notice: '',
      editOrder: (f['order'] === 'oldest' || f['order'] === 'newest' ? f['order'] : '') as '' | 'oldest' | 'newest',
      editOlderDays: f['registered_older_than_days'] != null ? String(f['registered_older_than_days']) : '',
      editWithinDays: f['registered_within_days'] != null ? String(f['registered_within_days']) : '',
      editMinScore: text('min_score'),
      editMaxScore: text('max_score'),
      editCategory: text('category'),
      editRegion: text('state'),
      editCity: text('city'),
      editSource: text('source_type'),
      editNeverMailed: f['never_mailed'] === true,
      editOwnGap: text('own_gap_days'),
      editCooldown: text('cooldown_days'),
      editMaxPerDay: text('max_per_day'),
      editShare: text('share'),
      editReserve: String(x.reserve ?? 40),
      editToday: false,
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
    const put = (k: string, v: string, number = false) => {
      if (v.trim()) nextFilter[k] = number ? Number(v) : v.trim();
      else delete nextFilter[k];
    };
    put('min_score', s.editMinScore, true);
    put('max_score', s.editMaxScore, true);
    put('category', s.editCategory);
    put('state', s.editRegion);
    put('city', s.editCity);
    put('source_type', s.editSource);
    put('own_gap_days', s.editOwnGap, true);
    put('cooldown_days', s.editCooldown, true);
    put('max_per_day', s.editMaxPerDay, true);
    put('share', s.editShare, true);
    if (s.editNeverMailed) nextFilter['never_mailed'] = true;
    else delete nextFilter['never_mailed'];
    this.set({ busy: 'edit:' + x.id, error: '', notice: '' });
    try {
      await this.api().patch(`${this.endpoint()}/v1/schedules/${encodeURIComponent(x.id)}`, {
        filter: nextFilter,
        window: { days: s.editDays, from: s.editFrom, to: s.editTo },
        ...(s.editReserve.trim() ? { reserve: Number(s.editReserve) } : {}),
        ...(s.editToday ? { plan_now: true } : {}),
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
        `${this.endpoint()}/v1/sends?schedule=${encodeURIComponent(id)}&limit=${PAGE}`,
      );
      const sends = r.sends ?? [];
      this.set({ sends: { ...this.state.sends, [id]: sends }, ended: { ...this.state.ended, [id]: sends.length < PAGE }, busy: '' });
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

  private loads = 0;

  private async load() {
    const api = this.api();
    const run = ++this.loads;
    const [s, t, facets, limits, health] = await Promise.all([
      api.get<{ schedules: Schedule[] }>(`${this.endpoint()}/v1/schedules?counts=0`),
      api.get<{ templates: Template[] }>(`${this.endpoint()}/v1/templates`),
      api.get<Facets>(`${this.endpoint()}/v1/leads/facets`).catch(() => null),
      api.get<{ limits?: Limits }>(`${this.endpoint()}/v1/limits`).catch(() => null),
      api.get<{ accounts?: { status: string; ramp_level: number | null; per_day: number | null }[] }>(`${this.endpoint()}/v1/health`).catch(() => null),
    ]);
    if (run !== this.loads) return; // a newer load is on its way
    const list = s.schedules ?? [];
    // Keep the numbers of the last load until the new ones arrive (no flicker).
    const old = new Map((this.state.list ?? []).map((x) => [x.id, x]));
    const slow = list.filter((x) => x.responses === null || (x.responses === undefined && x.left === null));
    for (const x of slow) {
      x.left = old.get(x.id)?.left ?? null;
      x.responses = x.responses === undefined ? undefined : old.get(x.id)?.responses ?? null;
    }
    const accounts = health?.accounts?.filter((a) => a.status === 'active') ?? [];
    this.set({
      list,
      limits: limits?.limits ?? null,
      warmup: accounts.some((a) => a.ramp_level) ? accounts.reduce((n, a) => n + Math.min(a.ramp_level ?? 0, a.per_day ?? Infinity), 0) : null,
      templates: t.templates ?? [],
      facets,
      template: this.state.template || t.templates?.[0]?.tpl_key || '',
    });
    const active = list.filter((x) => x.status === 'active').length;
    this.emit('the-schedules-loaded', { total: list.length, active, paused: list.length - active });
    void this.loadCounts(run, slow.map((x) => x.id));
  }

  /** Leads left and responses, three schedules at a time: counting them is slow, so the list doesn't wait. */
  private async loadCounts(run: number, ids: string[]) {
    const queue = [...ids];
    const one = async () => {
      for (let id = queue.shift(); id && run === this.loads; id = queue.shift()) {
        const r = await this.api().get<{ schedule: Schedule }>(`${this.endpoint()}/v1/schedules/${encodeURIComponent(id)}`).catch(() => null);
        if (!r?.schedule || run !== this.loads) continue;
        const { left, responses, engagement } = r.schedule;
        this.state.list = this.state.list?.map((x) => (x.id === id ? { ...x, left, responses, engagement } : x)) ?? null;
        // Drawing again would take the focus from a box someone is typing in; the next change draws it.
        if (!this.root.activeElement?.matches('input, select, textarea')) this.render();
      }
    };
    await Promise.all([one(), one(), one()]);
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
    if (s.maxPerDay.trim()) filter['max_per_day'] = Number(s.maxPerDay);
    if (s.share.trim()) filter['share'] = Number(s.share);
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
    const r = await this.api().patch<{ cancelled: number; schedule?: Schedule }>(`${this.endpoint()}/v1/schedules/${encodeURIComponent(id)}`, {
      status,
      ...(status === 'active' ? { plan_now: true } : {}),
    });
    this.emit('the-schedule-changed', { id, status, cancelled: r.cancelled ?? 0 });
    this.set({
      busy: '',
      notice: status === 'paused' ? `Paused; ${r.cancelled ?? 0} queued mails cancelled (those leads are picked again later).` : r.schedule?.responses !== undefined
          ? 'Resumed; it is planned within a few minutes if today\'s sending window is still open, else on the next sending day.'
          : 'Resumed; it is planned again from tomorrow morning.',
    });
    await this.load();
  }

  protected override styles() {
    return `
      .sch { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; padding: 10px 0; border-top: 1px solid var(--_border); }
      .days button { padding: 4px 8px; min-width: 42px; }
      .days button.on { background: var(--_primary); color: var(--_on-primary); border-color: var(--_primary); }
      .stat { display: inline-block; margin-right: 10px; }
      .sum { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(104px, 1fr)); }
      .sum .num { font-size: 18px; font-weight: 600; }
      .tabs button { padding: 4px 10px; font-size: 12px; }
      .tabs button.on { background: var(--_primary); color: var(--_on-primary); border-color: var(--_primary); }
      .actions { align-content: flex-start; justify-content: flex-end; max-width: 260px; }
      .sends { grid-column: 1 / -1; max-height: 260px; overflow: auto; }
      /* Narrow (a phone): one column, the buttons go under the text. */
      @container (max-width: 560px) {
        .sch { grid-template-columns: 1fr; }
        .actions { justify-content: flex-start; max-width: none; }
        .stat { margin-right: 8px; }
      }
      .sends table { width: 100%; border-collapse: collapse; font-size: 12px; }
      .sends td, .sends th { text-align: left; padding: 3px 6px; border-top: 1px solid var(--_border); }
    `;
  }

  protected override render() {
    // Unsaved step rows live only in the form: keep them through any redraw.
    if (this.state.followingUp && this.root.querySelector('[data-step]') && !this.dropping) this.readSteps();
    super.render();
  }

  protected view(): string {
    const s = this.state;
    if (!s.list) return `<div class="card">${this.errorView() || '<span class="muted">Loading schedules…</span>'}</div>`;
    return `
<div class="card stack">
  <div class="row"><h3>Outreach campaigns</h3><span class="spread"></span>
    <button class="link" data-action="reload">Refresh</button>
    <button class="${s.adding ? '' : 'primary'}" data-action="toggleAdd" ${s.templates.length ? '' : 'disabled'}>${s.adding ? 'Close' : 'New schedule'}</button></div>
  ${this.summaryView(s.list)}
  ${this.limitsView()}
  <div class="muted">the_campaign decides how many go each day (warm-up, caps, bounces) and spreads them over the window.</div>
  ${s.notice ? `<div class="notice info">${esc(s.notice)}</div>` : ''}
  ${this.errorView()}
  ${!s.templates.length ? '<div class="muted">No templates in the_campaign yet: save a template first.</div>' : ''}
  ${s.adding ? this.formView() : ''}
  ${this.toolbarView(s.list)}
  ${s.list.length ? s.list.filter((x) => s.show === 'all' || x.status === s.show).map((x) => this.rowView(x)).join('') : (s.adding ? '' : '<div class="muted">No campaigns yet.</div>')}
</div>`;
  }

  /** Totals over every schedule. Response numbers appear once they are counted. */
  private summaryView(list: Schedule[]): string {
    if (!list.length) return '';
    const add = (f: (x: Schedule) => number | undefined) => list.reduce((n, x) => n + (f(x) ?? 0), 0);
    const active = list.filter((x) => x.status === 'active').length;
    const box = (n: number, label: string, sub = '', cls = '') =>
      `<div class="soft"><div class="num ${cls}">${n.toLocaleString()}</div><div class="muted">${label}${sub ? `<br>${sub}` : ''}</div></div>`;
    const known = list.filter((x) => x.responses);
    const sent = add((x) => x.totals?.sent);
    const responses = (k: Kind) => known.reduce((n, x) => n + (x.responses![k] ?? 0), 0);
    return `<div class="sum">
      ${box(list.length, list.length === 1 ? 'campaign' : 'campaigns', `${active} running, ${list.length - active} paused`)}
      ${box(add((x) => x.today.sent), 'sent today', `${add((x) => x.today.queued).toLocaleString()} queued`)}
      ${list.some((x) => x.totals) ? box(sent, 'sent so far', `${add((x) => x.totals?.bounced)} bounced`) : ''}
      ${known.length ? box(responses('opened'), 'opened') + box(responses('replied'), 'replied', '', 'good') + box(responses('unsubscribed'), 'unsubscribed') : ''}
    </div>`;
  }

  private limitsView(): string {
    const s = this.state, l = s.limits;
    if (!l) return '';
    const busy = s.busy === 'limits';
    const warm = s.warmup === null ? '' : `Your accounts' warm-up allows about ${s.warmup.toLocaleString()} outreach mails today; a higher limit does not send more than that.`;
    if (!s.editingLimits) {
      return `<div class="soft row"><span>Daily limit <b>${l.daily_cap.toLocaleString()}</b> <span class="muted">(all mail)</span> · outreach <b>${
        l.total_cap.toLocaleString()}</b> <span class="muted">per sending domain · ${l.today.sent.toLocaleString()} used today, ${l.today.remaining.toLocaleString()} left</span></span>
        <span class="spread"></span><button class="link" data-action="editLimits">Change limits</button></div>`;
    }
    return `<div class="soft stack">
  <div class="grid">
    <label>All mail a day (up to ${l.max_daily_cap.toLocaleString()})<input type="number" min="0" max="${l.max_daily_cap}" data-model="dailyCap" value="${esc(s.dailyCap)}"></label>
    <label>Outreach a day, per sending domain (up to ${l.max_total_cap.toLocaleString()})<input type="number" min="0" max="${l.max_total_cap}" data-model="totalCap" value="${esc(s.totalCap)}"></label>
  </div>
  <label class="row" style="flex-direction:row"><input type="checkbox" data-model="limitsToday" ${s.limitsToday ? 'checked' : ''} style="width:auto"> Use the new room today</label>
  ${warm ? `<div class="muted">${warm}</div>` : ''}
  <div class="row"><button class="primary" data-action="saveLimits" ${busy ? 'disabled' : ''}>${busy ? 'Saving…' : 'Save limits'}</button>
    <button data-action="editLimits" ${busy ? 'disabled' : ''}>Cancel</button></div>
</div>`;
  }

  private toolbarView(list: Schedule[]): string {
    if (list.length < 2) return '';
    const s = this.state;
    const active = list.filter((x) => x.status === 'active').length;
    const tab = (v: State['show'], label: string, n: number) => `<button data-action="show" data-show="${v}" class="${s.show === v ? 'on' : ''}">${label} (${n})</button>`;
    const off = s.busy ? 'disabled' : '';
    return `<div class="row tabs">${tab('all', 'All', list.length)}${tab('active', 'Running', active)}${tab('paused', 'Paused', list.length - active)}<span class="spread"></span>
      ${active ? `<button data-action="pauseAll" ${off}>${s.busy === 'all' ? 'Working…' : 'Pause all'}</button>` : ''}
      ${active < list.length ? `<button data-action="resumeAll" ${off}>${s.busy === 'all' ? 'Working…' : 'Resume all'}</button>` : ''}</div>`;
  }

  /** The follow-up plan in words. */
  private describeFollowups(x: Schedule): string {
    const f = x.followups;
    if (!f) return '';
    const parts: string[] = [];
    if (f.on_open) parts.push(`on open: ${f.on_open.template} after ${f.on_open.after_minutes} min`);
    for (const st of f.steps) parts.push(`${st.when === 'always' ? 'then' : 'if opened'}: ${st.template} after ${st.after_days} day${st.after_days === 1 ? '' : 's'}`);
    if (f.retry) parts.push(`not opened: ${f.retry.subjects.length} more tr${f.retry.subjects.length === 1 ? 'y' : 'ies'} with a new subject`);
    const e = x.engagement;
    const n = e ? e.followups + (e.retries ?? 0) + e.open_mails : 0;
    return `<div class="muted">Follow-ups: ${esc(parts.join(' · '))}${n ? ` · ${n.toLocaleString()} sent` : ''}</div>`;
  }

  private followupsView(x: Schedule): string {
    const s = this.state;
    if (s.followingUp !== x.id) return '';
    const tpl = Object.fromEntries(s.templates.map((t) => [t.tpl_key, t.name]));
    // A template that was deleted since stays visible instead of silently becoming another one.
    const opts = (cur: string, none?: string) =>
      options({ ...(none !== undefined ? { '': none } : {}), ...(cur && !tpl[cur] ? { [cur]: `${cur} (missing)` } : {}), ...tpl }, cur);
    const busy = s.busy === 'follow';
    return `<div class="sends soft stack" style="max-height:none">
  <div><h4>When a lead opens</h4>
    <div class="grid"><label>Send this mail, once per lead<select data-model="onOpen">${opts(s.onOpen, 'Nothing')}</select></label>
    <label>Minutes after the open<input type="number" min="0" max="1440" data-model="onOpenMinutes" value="${esc(s.onOpenMinutes)}"></label></div></div>
  <div><h4>Next mails</h4>
    ${s.steps.map((st, i) => `<div class="grid" data-step style="margin-bottom:8px">
      <label>Mail ${i + 2}<select data-f="template">${opts(st.template)}</select></label>
      <label>Send it to<select data-f="when">${options({ opened: 'Leads who opened the mail before', always: 'Everyone who has not replied' }, st.when)}</select></label>
      <label>Days later<input type="number" min="1" max="90" data-f="days" value="${esc(st.after_days)}"></label>
      <div class="row"><button class="link" data-action="dropStep" data-i="${i}">Remove</button></div></div>`).join('')}
    <button data-action="addStep" ${s.steps.length >= 10 ? 'disabled' : ''}>Add a mail</button></div>
  <div><h4>When a lead does not open</h4>
    <div class="grid"><label>Send the same mail again with these subjects (one per line, up to 5)<textarea data-model="retrySubjects">${esc(s.retrySubjects)}</textarea></label>
    <label>Days between tries<input type="number" min="1" max="90" data-model="retryDays" value="${esc(s.retryDays)}"></label>
    <label>Follow-ups may use at most … % of the day<input type="number" min="10" max="100" data-model="followShare" value="${esc(s.followShare)}"></label></div></div>
  <div class="muted">Next mails and retries go to leads first mailed after you switch them on; the mail on open also answers opens of the last 3 days. A reply, an unsubscribe or a bounce stops everything for that lead. All of it counts toward the daily limits.</div>
  <div class="row"><button class="primary" data-action="saveFollowups" ${busy ? 'disabled' : ''}>${busy ? 'Saving…' : 'Save follow-ups'}</button>
    <button data-action="follow" data-id="${esc(x.id)}" ${busy ? 'disabled' : ''}>Cancel</button></div>
</div>`;
  }

  private responsesView(x: Schedule): string {
    const s = this.state;
    if (s.responsesOf !== x.id) return '';
    const n = x.responses;
    const tabs = `<div class="row tabs"><button data-action="kind" data-kind="" class="${s.kind ? '' : 'on'}">All</button>${
      (Object.keys(KINDS) as Kind[]).map((k) =>
        `<button data-action="kind" data-kind="${k}" class="${s.kind === k ? 'on' : ''}">${KINDS[k]}${n ? ` (${n[k]})` : ''}</button>`
      ).join('')}</div>`;
    const list = s.responses;
    const cls = (k: Kind) => (k === 'replied' || k === 'clicked' ? 'good' : k === 'opened' ? '' : 'bad');
    const body = !list
      ? '<div class="muted">Loading responses…</div>'
      : !list.length
      ? '<div class="muted">Nobody yet.</div>'
      : `<table><tr><th>When</th><th>Who</th><th>What</th></tr>${list.map((r) =>
        `<tr><td>${esc(new Date(r.at).toLocaleString())}</td><td>${esc(r.email)}</td><td class="${cls(r.kind)}">${esc(KINDS[r.kind] ?? r.kind)}${
          r.times > 1 ? ` <span class="muted">${r.times} times</span>` : ''}</td></tr>`
      ).join('')}</table>${list.length >= 200 ? '<div class="muted">Latest 200.</div>' : ''}`;
    return `<div class="sends stack">${tabs}${body}
      <div class="muted">Opens are a guide only: some mail apps load images by themselves, others never do. Replies are seen in mailboxes connected as accounts.</div></div>`;
  }

  private facetOptions(rows: FacetRow[] | undefined, allLabel: string, current: string): string {
    const items = rows ?? [];
    const hasCur = !current || items.some((r) => r.value === current);
    return [
      `<option value="">${esc(allLabel)}</option>`,
      ...(!hasCur ? [`<option value="${esc(current)}" selected>${esc(current)}</option>`] : []),
      ...items.map((r) =>
        `<option value="${esc(r.value)}" ${r.value === current ? 'selected' : ''}>${esc(r.value)} (${r.count.toLocaleString()})</option>`
      ),
    ].join('');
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
    const facetOpts = this.facetOptions;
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
    <label>At most … mails a day (optional)<input type="number" min="1" data-model="maxPerDay" value="${esc(s.maxPerDay)}" placeholder="no own limit"></label>
    <label>Share of the day (1–100, optional)<input type="number" min="1" max="100" data-model="share" value="${esc(s.share)}" placeholder="1 = equal"></label>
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
    if (v('max_per_day')) parts.push(`at most ${v('max_per_day')} a day`);
    return parts.join(' · ') || 'all leads';
  }

  /** Shows what one mail said; again hides it. */
  private async viewContent(id: string) {
    if (this.state.viewing === id) return this.set({ viewing: '' });
    this.set({ viewing: id, content: null, contentError: '' });
    try {
      const c = await this.api().get<MailContent>(`${this.endpoint()}/v1/sends/${encodeURIComponent(id)}/content`);
      if (this.state.viewing === id) this.set({ content: c });
    } catch (e) {
      if (this.state.viewing === id) this.set({ contentError: (e as Error).message || 'The mail could not be loaded' });
    }
  }

  private sendsView(x: Schedule): string {
    if (this.state.open !== x.id) return '';
    if (this.state.busy === 'sends:' + x.id) return '<div class="sends muted">Loading sends…</div>';
    const list = this.state.sends[x.id] ?? [];
    if (!list.length) return '<div class="sends muted">Nothing sent yet.</div>';
    const cls = (st: string) => (st === 'sent' ? 'good' : st === 'queued' ? 'muted' : 'bad');
    const canView = this.hasAttribute('can-view-content');
    const viewing = canView && list.some((s) => s.id === this.state.viewing);
    return `<div class="sends"${viewing ? ' style="max-height:none"' : ''}><table><tr><th>When</th><th>To</th><th>Status</th>${canView ? '<th></th>' : ''}</tr>${
      list.map((s) =>
        `<tr><td>${esc(new Date(s.updated_at || s.created_at).toLocaleString())}</td><td>${esc(s.email)}</td><td class="${cls(s.status)}">${esc(s.status)}${
          s.error ? ` <span class="muted">${esc(s.error)}</span>` : ''
        }</td>${canView ? `<td><button class="link" data-action="content" data-id="${esc(s.id)}">${this.state.viewing === s.id ? 'Close mail' : 'View mail'}</button></td>` : ''}</tr>${
          canView && this.state.viewing === s.id ? `<tr><td colspan="4">${mailContentView(this.state.content, this.state.contentError)}</td></tr>` : ''
        }`
      ).join('')
    }</table>${
      this.state.ended[x.id]
        ? ''
        : `<button class="link" data-action="moreSends" data-id="${esc(x.id)}" ${this.state.busy ? 'disabled' : ''}>${this.state.busy === 'more:' + x.id ? 'Loading…' : 'Load more'}</button>`
    }</div>`;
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
    <label>Max. lead score<input type="number" min="0" max="100" data-model="editMaxScore" value="${esc(s.editMaxScore)}"></label>
    ${Array.isArray(x.filter?.['categories']) ? '' : `<label>Category<select data-model="editCategory">${this.facetOptions(s.facets?.categories, 'All categories', s.editCategory)}</select></label>`}
    <label>State<select data-model="editRegion">${this.facetOptions(s.facets?.states, 'All states', s.editRegion)}</select></label>
    <label>City<input data-model="editCity" value="${esc(s.editCity)}"></label>
    <label>Source<select data-model="editSource">${this.facetOptions(s.facets?.source_types, 'All sources', s.editSource)}</select></label>
    <label>No second mail within … days<input type="number" min="0" max="3650" data-model="editOwnGap" value="${esc(s.editOwnGap)}" placeholder="any"></label>
    <label>Cross-business cooldown (days)<input type="number" min="0" max="3650" data-model="editCooldown" value="${esc(s.editCooldown)}" placeholder="default"></label>
    <label>At most … mails a day<input type="number" min="1" data-model="editMaxPerDay" value="${esc(s.editMaxPerDay)}" placeholder="no own limit"></label>
    <label>Share of the day (1–100)<input type="number" min="1" max="100" data-model="editShare" value="${esc(s.editShare)}" placeholder="1 = equal"></label>
    <label>Keep free for app mail (per account)<input type="number" min="0" data-model="editReserve" value="${esc(s.editReserve)}"></label>
  </div>
  <div class="row days">${[1, 2, 3, 4, 5, 6, 7].map((d) =>
      `<button data-action="editDay" data-day="${d}" class="${s.editDays.includes(d) ? 'on' : ''}">${DAY[d]}</button>`
    ).join('')}</div>
  <div class="grid">
    <label>From<input type="time" data-model="editFrom" value="${esc(s.editFrom)}"></label>
    <label>To<input type="time" data-model="editTo" value="${esc(s.editTo)}"></label>
  </div>
  <div class="row">
    <label class="row" style="flex-direction:row"><input type="checkbox" data-model="editNeverMailed" ${s.editNeverMailed ? 'checked' : ''} style="width:auto"> Never mailed only</label>
    <label class="row" style="flex-direction:row"><input type="checkbox" data-model="editToday" ${s.editToday ? 'checked' : ''} style="width:auto"> Plan more mail today with these settings</label>
  </div>
  <div class="muted">Mail already queued for today still goes. Pause the campaign to cancel it.</div>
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
    const rs = x.responses;
    const pct = (n: number) => (tot?.sent ? ` <span class="muted">${((100 * n) / tot.sent).toFixed(1)}%</span>` : '');
    const responses = rs
      ? `<div><span class="stat"><b>${rs.opened.toLocaleString()}</b> opened${pct(rs.opened)}</span><span class="stat"><b>${rs.clicked.toLocaleString()}</b> clicked</span><span class="stat good"><b>${
        rs.replied.toLocaleString()}</b> replied${pct(rs.replied)}</span>${rs.unsubscribed ? `<span class="stat warn">${rs.unsubscribed} unsubscribed</span>` : ''}${
        rs.spam ? `<span class="stat bad">${rs.spam} marked as spam</span>` : ''}</div>`
      : '';
    const id = esc(x.id);
    // An older the_campaign has neither responses nor delete.
    const newer = rs !== undefined;
    const remove = !newer ? '' : this.state.deleting === x.id
      ? `<span class="muted">Delete this campaign?</span><button data-action="delete" data-id="${id}" class="bad" ${busy ? 'disabled' : ''}>${busy ? 'Deleting…' : 'Yes, delete'}</button><button data-action="keep">Keep</button>`
      : `<button class="link" data-action="askDelete" data-id="${id}">Delete</button>`;
    return `
<div class="sch">
  <div><b>${esc(x.template_key)}</b> <span class="chip ${x.status === 'active' ? 'good' : 'warn'}">${x.status}</span>
    <div class="muted">${esc(f)} · ${x.window.days.map((d) => DAY[d]).join(' ')} ${esc(x.window.from)}–${esc(x.window.to)} · from ${esc(x.start_date)}</div>
    <div><span class="stat">today: <b>${t.planned}</b> planned</span><span class="stat">${t.queued} queued</span><span class="stat good">${t.sent} sent</span>${
      t.failed ? `<span class="stat warn">${t.failed} failed</span>` : ''
    }${t.next_send ? `<span class="muted">next ${esc(new Date(t.next_send).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))}</span>` : ''}</div>${totals}${responses}${this.describeFollowups(x)}</div>
  <div class="row actions">${x.status === 'active'
      ? `<button data-action="pause" data-id="${esc(x.id)}" ${busy ? 'disabled' : ''}>Pause</button>`
      : `<button class="primary" data-action="resume" data-id="${esc(x.id)}" ${busy ? 'disabled' : ''}>Resume</button>`}
    <button class="link" data-action="edit" data-id="${esc(x.id)}">${this.state.editingId === x.id ? 'Close' : 'Edit'}</button>
    <button class="link" data-action="sends" data-id="${esc(x.id)}">${this.state.open === x.id ? 'Hide sends' : 'Show sends'}</button>
    ${newer ? `<button class="link" data-action="responses" data-id="${id}">${this.state.responsesOf === x.id ? 'Hide responses' : 'Responses'}</button>` : ''}${
      x.followups !== undefined ? `<button class="link" data-action="follow" data-id="${id}">${this.state.followingUp === x.id ? 'Close follow-ups' : 'Follow-ups'}</button>` : ''
    }${remove}</div>
  ${this.editView(x)}
  ${this.followupsView(x)}
  ${this.responsesView(x)}
  ${this.sendsView(x)}
</div>`;
  }
}

define('the-mail-schedules', TheMailSchedules);
