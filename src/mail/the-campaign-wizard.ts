import { define, esc, localDate, options, TheElement } from '../core/the-element';
import { applySampleMergeVars } from './mail-templates-data';
import { buildCategoryTemplates, LEAD_CATEGORIES } from './category-templates-data';
import './the-mail-accounts';

/**
 * <the-campaign-wizard endpoint="/api/isuper/mail/campaign">
 *
 * Start an outreach campaign in five steps, the same way in every app that uses the_campaign:
 *   1. Sending mail   — a working sending account (adds one inline with <the-mail-accounts>)
 *   2. What to send   — each category gets its own `cat-*` template, or one template for all
 *   3. Who gets it    — tick lead categories (live counts), state, city, source, registration, score
 *   4. Protection     — skip people we mailed recently (any campaign), people other businesses
 *                       mailed, and CAs / tax consultants; days and hours to send
 *   5. Check & start  — how many will get it after protection, a preview, then Start
 * Start creates one schedule per ticked category (a lead has one category, so they never overlap); with
 * the fresh/backlog split (default) two per category: fresh leads (registered or added in the last 30
 * days, newest first) get 70% of each day, the older backlog (best score first) 30%.
 *
 * Backend (the host forwards to the_campaign with its key, same as <the-mail-schedules>):
 *   GET {endpoint}/providers   GET {endpoint}/v1/templates   GET {endpoint}/v1/templates/:key
 *   GET {endpoint}/v1/leads/facets?…   POST {endpoint}/v1/schedules   PATCH {endpoint}/v1/schedules/:id
 * Events: the-campaign-started {schedules: [{id, template, category}], paused}.
 * Schedules are created paused unless "Start sending now" is ticked; the attribute start-now ticks it
 * from the start.
 */

interface Account {
  id: string;
  name: string;
  from_email: string | null;
  purpose: string;
  status: 'active' | 'paused' | 'disabled';
}
interface Providers {
  configured: boolean;
  providers: Account[];
  total: { warmup_today: number } | null;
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
interface Started {
  id: string;
  template: string;
  category: string;
  pool?: 'fresh' | 'backlog';
}
interface State {
  step: number;
  error: string;
  notice: string;
  busy: string;
  providers: Providers | null;
  templates: Template[];
  facets: Facets | null;
  /** Counts after protection (step 5), and the fresh part of them. */
  protectedFacets: Facets | null;
  freshFacets: Facets | null;
  mode: 'category' | 'one';
  oneTemplate: string;
  categoryTemplates: Record<string, string>;
  picked: string[];
  region: string;
  city: string;
  sourceType: string;
  registered: string;
  minScore: string;
  includeProfessionals: boolean;
  ownGapDays: string;
  cooldownDays: string;
  neverMailed: boolean;
  days: number[];
  from: string;
  to: string;
  startNow: boolean;
  leadOrder: 'fresh_split' | 'oldest' | 'newest' | 'score';
  freshDays: string;
  previewCategory: string;
  previewHtml: string;
  previewSubject: string;
  started: Started[] | null;
  provisioning: boolean;
}

/** Each day's share: fresh leads 70%, the backlog 30% (filter.share weights in the_campaign). */
const FRESH_SHARE = 7;
const BACKLOG_SHARE = 3;
const SOURCES: Record<string, string> = { '': 'GST + MCA', GST: 'GST data', MCA: 'MCA data (new companies)' };

const DAY = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STEPS = ['Sending mail', 'What to send', 'Who gets it', 'Protection', 'Check & start'];
/** category → its template key (same keys in every app; each app writes its own text). */
const CATEGORY_KEY: Record<string, string> = Object.fromEntries(
  buildCategoryTemplates({ brandName: '', siteUrl: '', accentColor: '', fromLabel: '' }).map((t) => [t.category, t.fields.key]),
);
const UNCLASSIFIED = 'General / Unclassified';

export class TheCampaignWizard extends TheElement<State> {
  protected state: State = {
    step: 1,
    error: '',
    notice: '',
    busy: '',
    providers: null,
    templates: [],
    facets: null,
    protectedFacets: null,
    freshFacets: null,
    mode: 'category',
    oneTemplate: '',
    categoryTemplates: {},
    picked: [],
    region: '',
    city: '',
    sourceType: '',
    registered: '',
    minScore: '',
    includeProfessionals: false,
    ownGapDays: '30',
    cooldownDays: '365',
    neverMailed: false,
    days: [1, 2, 3, 4, 5, 6],
    from: '09:00',
    to: '19:00',
    // Paused by default: a first run should not start mailing by accident. start-now="" on the
    // element ticks it from the start (a host that wants the old behaviour).
    startNow: false,
    leadOrder: 'fresh_split',
    freshDays: '30',
    previewCategory: '',
    previewHtml: '',
    previewSubject: '',
    started: null,
    provisioning: false,
  };

  protected override actions = {
    go: (el: HTMLElement) => this.go(Number(el.dataset['step'])),
    next: () => this.go(this.state.step + 1),
    back: () => this.go(this.state.step - 1),
    recheck: () => this.loadProviders(),
    mode: (el: HTMLElement) => this.set({ mode: el.dataset['mode'] as State['mode'] }),
    order: (el: HTMLElement) => this.set({ leadOrder: el.dataset['order'] as State['leadOrder'] }),
    pick: (el: HTMLElement) => {
      const c = el.dataset['cat']!;
      const picked = this.state.picked.includes(c) ? this.state.picked.filter((x) => x !== c) : [...this.state.picked, c];
      this.set({ picked });
    },
    pickAll: () => this.set({ picked: this.pickable().map((r) => r.value) }),
    pickNone: () => this.set({ picked: [] }),
    counts: () => this.loadFacets(),
    source: async (el: HTMLElement) => {
      this.set({ sourceType: el.dataset['src'] ?? '' });
      await this.loadFacets();
    },
    day: (el: HTMLElement) => {
      const d = Number(el.dataset['day']);
      const days = this.state.days.includes(d) ? this.state.days.filter((x) => x !== d) : [...this.state.days, d].sort();
      this.set({ days });
    },
    preview: (el: HTMLElement) => this.loadPreview(el.dataset['cat']!),
    openStudio: () => this.emit('the-open-studio', { mode: 'categories' }),
    addCurated: () => {
      this.set({ provisioning: true, error: '' });
      this.emit('the-add-category-templates', { missing: this.missingCategorySlugs() });
    },
    start: () => this.start(),
    again: () => this.set({ step: 1, started: null, notice: '', error: '' }),
  };

  private endpoint() {
    return (this.getAttribute('endpoint') ?? '/api/isuper/mail/campaign').replace(/\/+$/, '');
  }

  protected override async init() {
    if (this.hasAttribute('start-now')) this.state.startNow = true;
    const defOrder = this.getAttribute('default-order');
    if (defOrder === 'oldest' || defOrder === 'newest' || defOrder === 'score' || defOrder === 'fresh_split') {
      this.state.leadOrder = defOrder;
    }
    this.root.addEventListener('the-account-added', () => void this.loadProviders());
    this.root.addEventListener('change', (ev) => {
      const el = ev.target as HTMLSelectElement | null;
      const cat = el?.dataset?.['catTpl'];
      if (!cat) return;
      const val = el.value;
      const categoryTemplates = { ...this.state.categoryTemplates };
      if (val) categoryTemplates[cat] = val;
      else delete categoryTemplates[cat];
      let picked = this.state.picked;
      if (val && !picked.includes(cat)) picked = [...picked, cat];
      else if (!val && picked.includes(cat)) picked = picked.filter((c) => c !== cat);
      this.set({ categoryTemplates, picked });
    });
    const api = this.api();
    const [t] = await Promise.all([
      api.get<{ templates: Template[] }>(`${this.endpoint()}/v1/templates`),
      this.loadProviders(),
      this.loadFacets(),
    ]);
    const templates = t.templates ?? [];
    const firstOther = templates.find((x) => !x.tpl_key.startsWith('cat-'))?.tpl_key ?? templates[0]?.tpl_key ?? '';
    const categoryTemplates = this.autoMatchTemplates(templates);
    const hasAnyCat = Object.keys(categoryTemplates).length > 0;
    this.set({
      templates,
      oneTemplate: firstOther,
      categoryTemplates,
      mode: hasAnyCat ? 'category' : 'one',
      // Every category that has leads, except Unclassified (its fit is unknown): untick what does not suit.
      picked: (this.state.facets?.categories ?? []).filter((r) => r.value !== UNCLASSIFIED && r.value !== '-' && r.count > 0)
        .map((r) => r.value),
    });
  }

  /** Match each lead category to its curated template: exact cat-<slug>, custom <prefix>-<slug>, or name match. */
  private autoMatchTemplates(templates: Template[], existing: Record<string, string> = {}): Record<string, string> {
    const have = new Set(templates.map((x) => x.tpl_key));
    const out: Record<string, string> = {};
    for (const c of LEAD_CATEGORIES) {
      if (existing[c] && have.has(existing[c])) {
        out[c] = existing[c];
        continue;
      }
      const def = CATEGORY_KEY[c];
      if (def && have.has(def)) {
        out[c] = def;
        continue;
      }
      const slug = def ? def.replace(/^cat-/, '') : '';
      const suffixMatch = slug
        ? templates.find((x) => x.tpl_key === slug || x.tpl_key.endsWith('-' + slug))
        : undefined;
      if (suffixMatch) {
        out[c] = suffixMatch.tpl_key;
        continue;
      }
      const nameMatch = templates.find((x) => x.name.toLowerCase().includes(c.toLowerCase()));
      if (nameMatch) out[c] = nameMatch.tpl_key;
    }
    return out;
  }

  private missingCategorySlugs(): string[] {
    const have = new Set(this.state.templates.map((x) => x.tpl_key));
    return LEAD_CATEGORIES.filter((c) => !have.has(CATEGORY_KEY[c]));
  }

  public setProvisioning(on: boolean, error = '') {
    this.set({ provisioning: on, ...(error ? { error } : {}) });
  }

  /** Re-fetch templates from the_campaign, auto-match curated categories, and switch to category mode if found. */
  public async reloadTemplates(autoSwitchToCategory = true) {
    const t = await this.api().get<{ templates: Template[] }>(`${this.endpoint()}/v1/templates`);
    const templates = t.templates ?? [];
    const categoryTemplates = this.autoMatchTemplates(templates, this.state.categoryTemplates);
    const hasAnyCat = Object.keys(categoryTemplates).length > 0;
    const oneTemplate = this.state.oneTemplate ||
      templates.find((x) => !x.tpl_key.startsWith('cat-'))?.tpl_key || templates[0]?.tpl_key || '';
    const picked = (this.state.facets?.categories ?? [])
      .filter((r) => r.value !== UNCLASSIFIED && r.value !== '-' && r.count > 0)
      .map((r) => r.value)
      .filter((c) => !!categoryTemplates[c] || (!autoSwitchToCategory && this.state.mode === 'one'));
    this.set({
      templates,
      oneTemplate,
      categoryTemplates,
      provisioning: false,
      ...(autoSwitchToCategory && hasAnyCat ? { mode: 'category', picked } : {}),
    });
  }

  private async loadProviders() {
    const p = await this.api().get<Providers>(`${this.endpoint()}/providers`).catch(() => null);
    this.set({ providers: p ? { ...p, providers: p.providers ?? [] } : { configured: false, providers: [], total: null } });
  }

  /** The lead filter of steps 3–4 (also sent to the schedules). */
  private filter(category?: string, pool?: 'fresh' | 'backlog'): Record<string, unknown> {
    const s = this.state;
    const f: Record<string, unknown> = {};
    if (category) f['category'] = category;
    if (s.leadOrder === 'oldest') f['order'] = 'oldest';
    if (s.leadOrder === 'newest') f['order'] = 'newest';
    if (s.leadOrder === 'fresh_split' && pool) {
      f['pool'] = pool;
      f['fresh_days'] = Number(s.freshDays) || 30;
      f['share'] = pool === 'fresh' ? FRESH_SHARE : BACKLOG_SHARE;
    }
    if (s.region) f['state'] = s.region;
    if (s.city.trim()) f['city'] = s.city.trim();
    if (s.sourceType) f['source_type'] = s.sourceType;
    if (s.minScore.trim()) f['min_score'] = Number(s.minScore);
    // Relative, so "last 90 days" or "older than 90 days" still means the same months from now.
    if (s.registered.startsWith('older:')) f['registered_older_than_days'] = Number(s.registered.slice(6));
    else if (s.registered.startsWith('within:')) f['registered_within_days'] = Number(s.registered.slice(7));
    else if (s.registered) f['registered_within_days'] = Number(s.registered);
    if (s.includeProfessionals) f['include_professionals'] = true;
    if (s.neverMailed) f['never_mailed'] = true;
    if (s.ownGapDays.trim() !== '') f['own_gap_days'] = Number(s.ownGapDays);
    if (s.cooldownDays.trim() !== '') f['cooldown_days'] = Number(s.cooldownDays);
    return f;
  }

  private facetQuery(withProtection: boolean, pool?: 'fresh'): string {
    const f = this.filter(undefined, pool);
    const q = new URLSearchParams();
    q.set('professionals', this.state.includeProfessionals ? 'any' : 'exclude');
    for (const k of ['state', 'city', 'source_type', 'min_score', 'registered_within_days', 'registered_older_than_days', 'pool', 'fresh_days']) {
      if (f[k] !== undefined) q.set(k, String(f[k]));
    }
    if (withProtection) {
      q.set('not_blocked', '1');
      for (const k of ['never_mailed', 'own_gap_days', 'cooldown_days']) {
        if (f[k] !== undefined) q.set(k, f[k] === true ? '1' : String(f[k]));
      }
    }
    return q.toString();
  }

  private async loadFacets() {
    this.set({ busy: 'counts' });
    const facets = await this.api().get<Facets>(`${this.endpoint()}/v1/leads/facets?${this.facetQuery(false)}`);
    this.set({ facets, busy: '' });
  }

  private async loadProtected() {
    this.set({ busy: 'counts' });
    const url = (pool?: 'fresh') => `${this.endpoint()}/v1/leads/facets?${this.facetQuery(true, pool)}`;
    const [protectedFacets, freshFacets] = await Promise.all([
      this.api().get<Facets>(url()),
      this.state.leadOrder === 'fresh_split' ? this.api().get<Facets>(url('fresh')) : Promise.resolve(null),
    ]);
    this.set({ protectedFacets, freshFacets, busy: '' });
  }

  private hasCategoryTemplates(list = this.state.templates) {
    return list.some((t) => t.tpl_key.startsWith('cat-')) || Object.keys(this.state.categoryTemplates).length > 0;
  }

  private templateFor(category: string): string {
    if (this.state.mode === 'one') return this.state.oneTemplate;
    const mapped = this.state.categoryTemplates[category];
    if (mapped) return mapped;
    const def = CATEGORY_KEY[category] ?? '';
    return this.templateExists(def) ? def : '';
  }

  private templateExists(key: string) {
    return !!key && this.state.templates.some((t) => t.tpl_key === key);
  }

  /** Categories that have leads now (from the counts), in the classifier's order. */
  private pickable(): FacetRow[] {
    const rows = (this.state.facets?.categories ?? []).filter((r) => r.value !== '-' && r.count > 0);
    const order = (v: string) => {
      const i = (LEAD_CATEGORIES as readonly string[]).indexOf(v);
      return i === -1 ? 99 : i;
    };
    return rows.filter((r) => this.templateExists(this.templateFor(r.value)) || this.state.mode === 'one')
      .sort((a, b) => order(a.value) - order(b.value));
  }

  private readyAccounts(): Account[] {
    return (this.state.providers?.providers ?? []).filter((a) => a.status === 'active' && a.purpose !== 'transactional');
  }

  private async go(step: number) {
    const s = this.state;
    if (step < 1 || step > 5) return;
    if (step > 1 && !this.readyAccounts().length) return this.set({ step: 1, error: 'Add a sending account first.' });
    if (step > 2 && s.mode === 'one' && !s.oneTemplate) return this.set({ step: 2, error: 'Pick a template.' });
    if (step > 3) {
      // Keep only categories that still have leads and a template (filters or the mode may have changed).
      const ok = new Set(this.pickable().map((r) => r.value));
      s.picked = s.picked.filter((c) => ok.has(c));
    }
    if (step > 3 && !s.picked.length) return this.set({ step: 3, error: 'Tick at least one category.' });
    if (step > 4 && !s.days.length) return this.set({ step: 4, error: 'Pick at least one day.' });
    this.set({ step, error: '', notice: '' });
    if (step === 3) await this.loadFacets();
    if (step === 5) {
      await this.loadProtected();
      const first = this.state.picked[0];
      if (first && !this.state.previewHtml) await this.loadPreview(first);
    }
  }

  private async loadPreview(category: string) {
    const key = this.templateFor(category);
    if (!this.templateExists(key)) return this.set({ previewCategory: category, previewHtml: '', previewSubject: '' });
    const r = await this.api().get<{ template: { subject: string; html: string } }>(
      `${this.endpoint()}/v1/templates/${encodeURIComponent(key)}`,
    );
    this.set({
      previewCategory: category,
      previewSubject: applySampleMergeVars(r.template.subject),
      previewHtml: applySampleMergeVars(r.template.html),
    });
  }

  private async start() {
    const s = this.state;
    const window = { days: s.days, from: s.from, to: s.to };
    const started: Started[] = [];
    this.set({ busy: 'start', error: '' });
    try {
      const pools: ('fresh' | 'backlog' | undefined)[] = s.leadOrder === 'fresh_split' ? ['fresh', 'backlog'] : [undefined];
      for (const category of s.picked) {
        const template = this.templateFor(category);
        if (!this.templateExists(template)) continue;
        for (const pool of pools) {
          const r = await this.api().post<{ schedule: { id: string } }>(`${this.endpoint()}/v1/schedules`, {
            template,
            filter: this.filter(category, pool),
            start_date: localDate(),
            window,
          });
          if (!s.startNow) {
            await this.api().patch(`${this.endpoint()}/v1/schedules/${encodeURIComponent(r.schedule.id)}`, { status: 'paused' });
          }
          started.push({ id: r.schedule.id, template, category, ...(pool ? { pool } : {}) });
        }
      }
    } finally {
      // Whatever was created stays listed, even if a later one failed.
      if (started.length) this.emit('the-campaign-started', { schedules: started, paused: !s.startNow });
      this.set({ busy: '', started });
    }
  }

  protected override styles() {
    return `
      .steps { display: flex; gap: 6px; flex-wrap: wrap; }
      .steps button { padding: 6px 10px; }
      .steps button.on { background: var(--_primary); color: var(--_on-primary); border-color: var(--_primary); }
      .steps button.done::before { content: '✓ '; }
      .cats { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 6px; }
      .cats button { text-align: left; display: flex; justify-content: space-between; gap: 8px; }
      .cats button.on { border-color: var(--_primary); box-shadow: inset 0 0 0 1px var(--_primary); }
      .cats button.on .box::before { content: '☑ '; }
      .cats button:not(.on) .box::before { content: '☐ '; }
      .days button { padding: 4px 8px; min-width: 42px; }
      .days button.on { background: var(--_primary); color: var(--_on-primary); border-color: var(--_primary); }
      .big { font-size: 1.4em; font-weight: 700; }
      .choice { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .choice.src { grid-template-columns: 1fr 1fr 1fr; }
      .choice button { text-align: left; padding: 10px; }
      .choice button.on { border-color: var(--_primary); box-shadow: inset 0 0 0 1px var(--_primary); }
      iframe { width: 100%; height: 460px; border: 1px solid var(--_border); border-radius: 8px; background: #fff; }
      table { width: 100%; border-collapse: collapse; }
      td, th { padding: 4px 6px; border-bottom: 1px solid var(--_border); text-align: left; }
      td.n, th.n { text-align: right; }
      /* Narrow (a phone): steps on one row, numbers only except the current one; choices stacked. */
      @container (max-width: 560px) {
        .steps { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
        .steps button { flex: none; padding: 6px 12px; }
        .steps button:not(.on) .lbl { display: none; }
        .choice, .choice.src { grid-template-columns: 1fr; }
        .cats { grid-template-columns: 1fr; }
        iframe { height: 360px; }
        table { font-size: 12px; }
      }
    `;
  }

  protected view(): string {
    const s = this.state;
    if (s.started) return this.doneView();
    const stepper = STEPS.map((t, i) =>
      `<button data-action="go" data-step="${i + 1}" class="${s.step === i + 1 ? 'on' : s.step > i + 1 ? 'done' : ''}" title="${esc(t)}" aria-label="Step ${i + 1}: ${esc(t)}">${i + 1}<span class="lbl">. ${esc(t)}</span></button>`
    ).join('');
    const body = [this.mailView, this.whatView, this.whoView, this.protectView, this.checkView][s.step - 1].call(this);
    return `
<div class="card stack">
  <div class="row"><h3>Start a campaign</h3></div>
  <div class="steps">${stepper}</div>
  ${s.notice ? `<div class="notice info">${esc(s.notice)}</div>` : ''}
  ${this.errorView()}
  ${body}
  <div class="row">
    ${s.step > 1 ? '<button data-action="back">Back</button>' : ''}
    <span class="spread"></span>
    ${s.step < 5 ? `<button class="primary" data-action="next" ${s.busy ? 'disabled' : ''}>Next</button>` : ''}
  </div>
</div>`;
  }

  private mailView(): string {
    const s = this.state;
    if (!s.providers) return '<div class="muted">Checking sending accounts…</div>';
    const ready = this.readyAccounts();
    if (ready.length) {
      return `<div class="notice info">Ready to send with ${ready.length} account${ready.length > 1 ? 's' : ''}: ${
        ready.map((a) => esc(a.from_email || a.name || a.id)).join(', ')
      }.${s.providers.total?.warmup_today ? ` Today they can send about ${s.providers.total.warmup_today} outreach mails in all (warm-up grows each day).` : ''}</div>
      <div class="muted">Want another account? Add it in Sending accounts below the wizard.</div>`;
    }
    return `<div class="muted">First add the mailbox or service the mails go out from (Brevo, Zoho, Hostinger, Gmail…). Test it, then press Check again.</div>
      <the-mail-accounts endpoint="${esc(this.endpoint())}" theme="light" no-dark=""></the-mail-accounts>
      <div class="row"><button data-action="recheck">Check again</button></div>`;
  }

  private whatView(): string {
    const s = this.state;
    const canCat = s.templates.length > 0;
    const catOk = this.hasCategoryTemplates();
    const others = Object.fromEntries(s.templates.map((t) => [t.tpl_key, `${t.name} · ${t.subject}`]));
    return `
<div class="choice">
  <button data-action="mode" data-mode="category" class="${s.mode === 'category' ? 'on' : ''}" ${canCat ? '' : 'disabled'}>
    <b>A mail made for each category</b> (recommended)<br><span class="muted">${
      catOk ? 'Each category gets its own mail — swap any category’s template in the next step.' : canCat ? 'Pick a template for each category in the next step, or generate them in AI Studio.' : 'No templates saved yet: create or sync templates first.'
    }</span></button>
  <button data-action="mode" data-mode="one" class="${s.mode === 'one' ? 'on' : ''}">
    <b>One mail for everyone</b><br><span class="muted">The same template to every category you tick.</span></button>
</div>
${s.mode === 'one'
      ? `<label>Template<select data-model="oneTemplate">${options(others, s.oneTemplate)}</select></label>`
      : '<div class="muted">You can change any category’s template in step 3 and preview each mail in step 5.</div>'}
${!catOk && this.hasAttribute('can-create-category-templates')
      ? `<div class="row"><button class="primary" data-action="addCurated" ${s.provisioning ? 'disabled' : ''}>${
          s.provisioning ? 'Creating & syncing 16 curated category templates…' : 'Create & auto-select 16 curated category templates'
        }</button></div>`
      : ''}`;
  }

  private whoView(): string {
    const s = this.state;
    const f = s.facets;
    const rows = this.pickable();
    const missing = s.mode === 'category'
      ? (f?.categories ?? []).filter((r) => r.value !== '-' && r.count > 0 && !this.templateExists(this.templateFor(r.value)))
      : [];
    const tplOpts = Object.fromEntries(s.templates.map((t) => [t.tpl_key, `${t.name} · ${t.subject}`]));
    const regs = {
      '': 'Any time',
      'older:90': 'Older than 90 days (skip brand-new)',
      'older:180': 'Older than 6 months',
      'older:365': 'Older than 1 year',
      '90': 'Last 90 days (new businesses)',
      '365': 'Last 12 months',
    };
    const srcCount = (k: string) =>
      k ? (f?.source_types ?? []).filter((r) => r.value.toUpperCase() === k).reduce((n, r) => n + r.count, 0) : null;
    return `
<div class="row"><b>Data</b><span class="spread"></span></div>
<div class="choice src">${Object.entries(SOURCES).map(([k, label]) => {
      const n = srcCount(k);
      return `<button data-action="source" data-src="${k}" class="${s.sourceType === k ? 'on' : ''}"><b>${esc(label)}</b>${
        n !== null && !s.sourceType ? `<br><span class="muted">${n.toLocaleString()} leads</span>` : ''
      }</button>`;
    }).join('')}</div>
${s.sourceType === 'MCA' && !s.registered ? '<div class="muted">MCA leads are new companies: "Older than 90 days" skips brand-new ones, or "Last 90 days" picks the newest.</div>' : ''}
<div class="row"><b>Categories</b><span class="muted">${s.picked.length} ticked</span><span class="spread"></span>
  <button class="link" data-action="pickAll">Tick all</button><button class="link" data-action="pickNone">Clear</button>
  ${s.mode === 'category' ? '<button class="link" data-action="openStudio">Generate category mails in AI Studio</button>' : ''}</div>
<div class="cats">${rows.length
      ? rows.map((r) =>
        `<button data-action="pick" data-cat="${esc(r.value)}" class="${s.picked.includes(r.value) ? 'on' : ''}"><span class="box">${esc(r.value)}</span><span class="muted">${r.count.toLocaleString()}</span></button>`
      ).join('')
      : `<span class="muted">${s.busy === 'counts' ? 'Counting leads…' : 'No leads match these filters.'}</span>`}</div>
${s.mode === 'category' && s.picked.length ? `<details class="soft"><summary style="cursor:pointer;font-weight:600">Template for each ticked category (${s.picked.length})</summary>
  <table style="margin-top:6px"><tr><th>Category</th><th>Template</th></tr>${
    s.picked.map((c) =>
      `<tr><td>${esc(c)}</td><td><select data-cat-tpl="${esc(c)}">${options(tplOpts, this.templateFor(c))}</select></td></tr>`
    ).join('')
  }</table></details>` : ''}
${missing.length ? `<div class="soft stack"><div class="row"><b>Categories without a template yet</b><span class="spread"></span>${
  this.hasAttribute('can-create-category-templates')
    ? `<button class="link" data-action="addCurated" ${s.provisioning ? 'disabled' : ''}>${s.provisioning ? 'Creating…' : 'Create missing curated templates'}</button>`
    : ''
}<button class="link" data-action="openStudio">Generate in AI Studio</button></div>
  <table>${missing.map((r) =>
    `<tr><td>${esc(r.value)} <span class="muted">(${r.count.toLocaleString()})</span></td><td><select data-cat-tpl="${esc(r.value)}"><option value="">— pick a template to include —</option>${options(tplOpts, '')}</select></td></tr>`
  ).join('')}</table></div>` : ''}
<div class="grid">
  <label>State<select data-model="region"><option value="">All states</option>${
      (f?.states ?? []).filter((r) => r.value !== '-').map((r) =>
        `<option value="${esc(r.value)}" ${r.value === s.region ? 'selected' : ''}>${esc(r.value)} (${r.count.toLocaleString()})</option>`
      ).join('')
    }</select></label>
  <label>City (optional)<input data-model="city" value="${esc(s.city)}"></label>
  <label>Registered<select data-model="registered">${options(regs, s.registered)}</select></label>
  <label>Min. lead score (0–100)<input type="number" min="0" max="100" data-model="minScore" value="${esc(s.minScore)}"></label>
</div>
<div class="row"><button data-action="counts" ${s.busy ? 'disabled' : ''}>${s.busy === 'counts' ? 'Counting…' : 'Update counts'}</button>
  <span class="muted">${f ? `${f.total.toLocaleString()} leads match (CAs and tax consultants left out).` : ''}</span></div>`;
  }

  private protectView(): string {
    const s = this.state;
    return `
<div class="grid">
  <label>Skip people we mailed in the last … days (any of our campaigns)<input type="number" min="0" max="3650" data-model="ownGapDays" value="${esc(s.ownGapDays)}"></label>
  <label>Skip people another business mailed in the last … days<input type="number" min="0" max="3650" data-model="cooldownDays" value="${esc(s.cooldownDays)}"></label>
</div>
<label class="row" style="align-items:center;gap:6px"><input type="checkbox" data-model="neverMailed" ${s.neverMailed ? 'checked' : ''} style="width:auto"> Only people we have never mailed</label>
<label class="row" style="align-items:center;gap:6px"><input type="checkbox" data-model="includeProfessionals" ${s.includeProfessionals ? 'checked' : ''} style="width:auto"> Also mail CAs and tax consultants</label>
<div class="muted">Always skipped: unsubscribed and bounced addresses, and anyone who already got the same mail.</div>
<b>Which leads to mail first</b>
<div class="choice">
  <button data-action="order" data-order="oldest" class="${s.leadOrder === 'oldest' ? 'on' : ''}"><b>Oldest first</b><br><span class="muted">Earliest registrations first (best when new businesses already have a consultant).</span></button>
  <button data-action="order" data-order="newest" class="${s.leadOrder === 'newest' ? 'on' : ''}"><b>Newest first</b><br><span class="muted">Latest registrations and arrivals first.</span></button>
  <button data-action="order" data-order="fresh_split" class="${s.leadOrder === 'fresh_split' ? 'on' : ''}"><b>Fresh + older split</b><br><span class="muted">70% new leads (newest first), 30% older (best score first).</span></button>
  <button data-action="order" data-order="score" class="${s.leadOrder === 'score' ? 'on' : ''}"><b>Best score first</b><br><span class="muted">Highest-scoring matching leads first.</span></button>
</div>
${s.leadOrder === 'fresh_split' ? `<label>A lead counts as fresh for … days (registered or added)<input type="number" min="1" max="365" data-model="freshDays" value="${esc(s.freshDays)}"></label>` : ''}
<b>When to send</b>
<div class="row days">${[1, 2, 3, 4, 5, 6, 7].map((d) =>
      `<button data-action="day" data-day="${d}" class="${s.days.includes(d) ? 'on' : ''}">${DAY[d]}</button>`
    ).join('')}</div>
<div class="grid">
  <label>From<input type="time" data-model="from" value="${esc(s.from)}"></label>
  <label>To<input type="time" data-model="to" value="${esc(s.to)}"></label>
</div>
<div class="muted">Mails go out at random times in this window, a few a day per account, growing with warm-up.</div>`;
  }

  private checkView(): string {
    const s = this.state;
    const before = new Map((s.facets?.categories ?? []).map((r) => [r.value, r.count]));
    const after = new Map((s.protectedFacets?.categories ?? []).map((r) => [r.value, r.count]));
    const fresh = new Map((s.freshFacets?.categories ?? []).map((r) => [r.value, r.count]));
    const split = s.leadOrder === 'fresh_split' && !!s.freshFacets;
    let tf = 0;
    let tb = 0, ta = 0;
    const rows = s.picked.map((c) => {
      const b = before.get(c) ?? 0, a = after.get(c) ?? 0;
      tb += b;
      ta += a;
      tf += fresh.get(c) ?? 0;
      const key = this.templateFor(c);
      return `<tr><td>${esc(c)}</td><td>${esc(key)}</td><td class="n">${b.toLocaleString()}</td><td class="n"><b>${a.toLocaleString()}</b></td>${
        split ? `<td class="n">${(fresh.get(c) ?? 0).toLocaleString()}</td>` : ''
      }
        <td><button class="link" data-action="preview" data-cat="${esc(c)}">${s.previewCategory === c ? 'Showing' : 'Preview'}</button></td></tr>`;
    }).join('');
    const perDay = s.providers?.total?.warmup_today ?? 0;
    return `
<div class="row"><span class="big">${ta.toLocaleString()}</span><span class="muted">will get a mail · ${(tb - ta).toLocaleString()} skipped by protection${
      perDay ? ` · about ${perDay} a day can go out now (warm-up grows it)` : ''
    }</span></div>
<table><tr><th>Category</th><th>Mail</th><th class="n">Match</th><th class="n">Will get</th>${split ? '<th class="n">Fresh</th>' : ''}<th></th></tr>${rows}</table>
${split ? `<div class="muted">${tf.toLocaleString()} fresh (70% of each day, newest first) · ${(ta - tf).toLocaleString()} older (30%, best score first). New leads that arrive later are picked up every day.</div>` : s.leadOrder === 'oldest' ? '<div class="muted">Sending oldest leads first (earliest registrations). New matching leads are picked up as you work through the list.</div>' : s.leadOrder === 'newest' ? '<div class="muted">Sending newest leads first.</div>' : ''}
${s.previewHtml
      ? `<div><b>Subject:</b> ${esc(s.previewSubject)} <span class="muted">(sample lead)</span></div>
         <iframe sandbox="" srcdoc="${esc(s.previewHtml)}"></iframe>`
      : (s.previewCategory ? '<div class="muted">No template saved for this category.</div>' : '')}
<label class="row" style="align-items:center;gap:6px"><input type="checkbox" data-model="startNow" ${s.startNow ? 'checked' : ''} style="width:auto"> Start sending now (left unticked, the campaign is created paused: check it in Outreach schedules, then resume it)</label>
<div class="row"><span class="spread"></span><button class="primary" data-action="start" ${s.busy || !ta ? 'disabled' : ''}>${
      s.busy === 'start' ? 'Starting…'
        : `${s.startNow ? 'Start campaign' : 'Create campaign, paused'} (${s.picked.length} categor${s.picked.length === 1 ? 'y' : 'ies'})`
    }</button></div>`;
  }

  private doneView(): string {
    const s = this.state;
    const list = s.started ?? [];
    return `
<div class="card stack">
  <h3>${list.length ? (s.startNow ? 'Campaign started' : 'Campaign created (paused)') : 'Nothing was started'}</h3>
  ${this.errorView()}
  ${list.length ? `<div class="muted">${list.length} schedule${list.length > 1 ? 's' : ''}: ${[...new Set(list.map((x) => x.category))].map(esc).join(', ')}${
      list.some((x) => x.pool) ? ' (fresh 70% + older 30% each)' : s.leadOrder === 'oldest' ? ' (oldest first)' : s.leadOrder === 'newest' ? ' (newest first)' : ''
    }. ${
      s.startNow ? 'The first mails are planned within a minute, inside today\'s sending window (or the next sending day). Follow them in Outreach schedules and the send log.' : 'Resume them in Outreach schedules when you are ready.'
    }</div>` : ''}
  <div class="row"><button data-action="again">Start another campaign</button></div>
</div>`;
  }
}

define('the-campaign-wizard', TheCampaignWizard);
