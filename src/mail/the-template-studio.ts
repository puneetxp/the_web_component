import { define, esc, options, TheElement } from '../core/the-element';
import { buildCategoryTemplates } from './category-templates-data';

const CATEGORY_SLUGS: Record<string, string> = Object.fromEntries(
  buildCategoryTemplates({ brandName: '', siteUrl: '', accentColor: '', fromLabel: '' }).map((t) => [
    t.category,
    t.fields.key.replace(/^cat-/, ''),
  ]),
);

function categoryTemplateName(prefix: string, category: string): string {
  const slug = CATEGORY_SLUGS[category] || category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${(prefix || 'cat-').trim()}${slug}`;
}

/**
 * <the-template-studio api="https://intaxing.in">
 *
 * AI template studio: say who the mail is for and what it should do; the AI ranks the existing
 * templates for that audience (score and reason) or drafts a new email; preview it, then hand it
 * to the host app.
 *
 * Backend (the host app's, with the user's session):
 *   GET  /api/isuper/email-template/ai-context   audiences, goals, industries, templates, AI quota
 *   POST /api/isuper/email-template/ai-choose    {source, category, goal, service, notes} → ranking
 *   POST /api/isuper/email/ai-template           {prompt, current} → {email: {subject, heading, …}}
 *
 * Events (the host decides what they do):
 *   the-use-template  {id}                         open / use an existing template
 *   the-save-draft    {name, subject, fields}      save the AI draft as a new template
 *
 * Apps without AI can still use it: "Find the best template" needs the AI; the rest of the
 * component then shows why (ai.ready = false).
 */

interface Context {
  sources: Record<string, string>;
  goals: Record<string, string>;
  categories: string[];
  templates: { id: number; key?: string; name: string; subject: string; enabled: boolean; summary: string }[];
  ai: { ready: boolean; remaining_today: number; daily_limit: number; provider: string; model: string | null };
}
interface Ranked {
  id: number;
  name: string;
  score: number;
  reason: string;
}
interface Choice {
  best_id: number | null;
  ranking: Ranked[];
  advice: string;
  draft_prompt: string;
}
interface Draft {
  subject: string;
  heading: string;
  message: string;
  highlight: string;
  buttonText: string;
  buttonLink: string;
  signoff: string;
}
interface BatchItem {
  name: string;
  draft: Draft;
  error?: string;
}
interface State {
  ctx: Context | null;
  mode: 'single' | 'categories';
  source: string;
  category: string;
  goal: string;
  service: string;
  notes: string;
  busy: '' | 'choose' | 'draft';
  error: string;
  choice: Choice | null;
  draft: Draft | null;
  draftName: string;
  saved: string;
  batchPrefix: string;
  batchPicked: string[];
  batchItems: Record<string, BatchItem>;
  batchRunning: boolean;
  batchStop: boolean;
  batchProgress: string;
  batchEnable: boolean;
  batchSaved: number;
}

const BASE = '/api/isuper';

export class TheTemplateStudio extends TheElement<State> {
  protected state: State = {
    ctx: null,
    mode: 'single',
    source: 'gst_new',
    category: '',
    goal: 'intro',
    service: '',
    notes: '',
    busy: '',
    error: '',
    choice: null,
    draft: null,
    draftName: '',
    saved: '',
    batchPrefix: 'cat-',
    batchPicked: [],
    batchItems: {},
    batchRunning: false,
    batchStop: false,
    batchProgress: '',
    batchEnable: true,
    batchSaved: 0,
  };

  protected override actions = {
    studioMode: (el: HTMLElement) => this.set({ mode: el.dataset['mode'] as State['mode'], error: '' }),
    choose: () => this.choose(),
    draft: () => this.writeDraft(),
    use: (el: HTMLElement) => {
      const id = Number(el.dataset['id']);
      const tpl = this.state.ctx?.templates.find((t) => t.id === id);
      this.emit('the-use-template', { id, key: tpl?.key || tpl?.name || '', name: tpl?.name || '' });
    },
    save: () => this.saveDraft(),
    discard: () => this.set({ draft: null, saved: '' }),
    batchPick: (el: HTMLElement) => {
      const c = el.dataset['cat']!;
      const batchPicked = this.state.batchPicked.includes(c)
        ? this.state.batchPicked.filter((x) => x !== c)
        : [...this.state.batchPicked, c];
      this.set({ batchPicked });
    },
    batchAll: () => this.set({ batchPicked: [...(this.state.ctx?.categories ?? [])] }),
    batchMissing: () => this.set({ batchPicked: this.missingBatchCategories() }),
    batchNone: () => this.set({ batchPicked: [] }),
    generateBatch: () => this.generateBatch(),
    stopBatch: () => this.set({ batchStop: true }),
    regenCat: (el: HTMLElement) => this.generateOneCategory(el.dataset['cat']!),
    removeCat: (el: HTMLElement) => {
      const next = { ...this.state.batchItems };
      delete next[el.dataset['cat']!];
      this.set({ batchItems: next });
    },
    saveBatch: () => this.saveBatch(),
  };

  public openCategoryGenerator() {
    this.set({ mode: 'categories', error: '' });
  }

  private missingBatchCategories(ctx = this.state.ctx, prefix = this.state.batchPrefix): string[] {
    if (!ctx) return [];
    const have = new Set(ctx.templates.map((t) => t.name.trim().toLowerCase()));
    return ctx.categories.filter((c) => !have.has(categoryTemplateName(prefix, c).toLowerCase()));
  }

  protected override async init() {
    if (this.getAttribute('default-mode') === 'categories') this.state.mode = 'categories';
    const ctx = await this.api().get<Context>(`${BASE}/email-template/ai-context`);
    const missing = this.missingBatchCategories(ctx, this.state.batchPrefix);
    this.set({ ctx, batchPicked: missing.length ? missing : [...ctx.categories] });
  }

  private audience() {
    const s = this.state;
    return { source: s.source, category: s.category, goal: s.goal, service: s.service.trim(), notes: s.notes.trim() };
  }

  private async choose() {
    this.set({ busy: 'choose', error: '', choice: null, saved: '' });
    const choice = await this.api().post<Choice>(`${BASE}/email-template/ai-choose`, this.audience());
    this.set({ busy: '', choice });
  }

  /** Prompt for a new mail: the AI's own suggestion when there is one, else built from the form. */
  private draftPrompt(): string {
    const s = this.state;
    const c = s.ctx!;
    if (s.choice?.draft_prompt) return s.choice.draft_prompt + (s.notes ? `\nNotes: ${s.notes}` : '');
    return [
      `Audience: ${c.sources[s.source]}${s.category ? `, industry: ${s.category}` : ''}.`,
      `Goal: ${c.goals[s.goal]}${s.service ? `: ${s.service}` : ''}.`,
      s.notes ? `Notes: ${s.notes}` : '',
      'Short, friendly first contact. No prices, discounts, deadlines or penalties unless the notes give them.',
    ].filter(Boolean).join('\n');
  }

  private async writeDraft() {
    this.set({ busy: 'draft', error: '', saved: '' });
    const r = await this.api().post<{ email: Draft }>(`${BASE}/email/ai-template`, {
      prompt: this.draftPrompt(),
      current: this.state.draft ?? {},
    });
    const s = this.state;
    const name = s.draftName || ['ai', s.source, s.goal, s.category.split(/[ ,&/]+/)[0]?.toLowerCase()]
      .filter(Boolean).join('-');
    this.set({ busy: '', draft: r.email, draftName: name });
  }

  private saveDraft() {
    const s = this.state;
    if (!s.draft) return;
    const name = s.draftName.trim() || 'ai-draft';
    this.emit('the-save-draft', { name, subject: s.draft.subject, fields: s.draft });
    this.set({ saved: name });
  }

  private categoryPrompt(category: string): string {
    const s = this.state;
    const c = s.ctx!;
    return [
      `Audience: ${c.sources[s.source]}, specifically businesses in the "${category}" industry.`,
      `Goal: ${c.goals[s.goal]}${s.service ? `: ${s.service}` : ''}.`,
      s.notes ? `Notes: ${s.notes}` : '',
      `Tailor the subject, pain points, and compliance/service bullet points specifically to "${category}" businesses.`,
      'Keep placeholders {name}, {business_name}, and {city} where natural. No prices, discounts, deadlines or penalties unless the notes give them.',
    ].filter(Boolean).join('\n');
  }

  private async generateOneCategory(category: string) {
    const name = categoryTemplateName(this.state.batchPrefix, category);
    this.set({ batchRunning: true, batchProgress: `Generating ${category}…`, error: '' });
    try {
      const r = await this.api().post<{ email: Draft }>(`${BASE}/email/ai-template`, {
        prompt: this.categoryPrompt(category),
        current: this.state.batchItems[category]?.draft ?? {},
      });
      const ctx = this.state.ctx
        ? { ...this.state.ctx, ai: { ...this.state.ctx.ai, remaining_today: Math.max(0, this.state.ctx.ai.remaining_today - 1) } }
        : null;
      this.set({
        ctx,
        batchItems: { ...this.state.batchItems, [category]: { name, draft: r.email } },
        batchRunning: false,
        batchProgress: '',
      });
    } catch (e) {
      this.set({ batchRunning: false, batchProgress: '' });
      this.fail(e);
    }
  }

  private async generateBatch() {
    const picked = [...this.state.batchPicked];
    if (!picked.length) return this.set({ error: 'Tick at least one category.' });
    this.set({ batchRunning: true, batchStop: false, batchSaved: 0, error: '' });
    for (let i = 0; i < picked.length; i++) {
      if (this.state.batchStop) break;
      const category = picked[i];
      const name = categoryTemplateName(this.state.batchPrefix, category);
      this.set({ batchProgress: `Generating ${i + 1} of ${picked.length}: ${category}…` });
      try {
        const r = await this.api().post<{ email: Draft }>(`${BASE}/email/ai-template`, {
          prompt: this.categoryPrompt(category),
          current: {},
        });
        const ctx = this.state.ctx
          ? { ...this.state.ctx, ai: { ...this.state.ctx.ai, remaining_today: Math.max(0, this.state.ctx.ai.remaining_today - 1) } }
          : null;
        this.set({ ctx, batchItems: { ...this.state.batchItems, [category]: { name, draft: r.email } } });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.set({
          batchItems: { ...this.state.batchItems, [category]: { name, draft: { subject: '', heading: '', message: '', highlight: '', buttonText: '', buttonLink: '', signoff: '' }, error: msg } },
        });
      }
    }
    this.set({ batchRunning: false, batchStop: false, batchProgress: '' });
  }

  private saveBatch() {
    const s = this.state;
    const valid = Object.values(s.batchItems).filter((x) => !x.error && x.draft.subject);
    if (!valid.length) return;
    this.emit('the-save-batch', {
      items: valid.map((x) => ({
        name: x.name,
        subject: x.draft.subject,
        fields: x.draft,
        enable: s.batchEnable ? 1 : 0,
        overwrite: true,
      })),
    });
    this.set({ batchSaved: valid.length });
  }

  protected override styles() {
    return `
      .rank { display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; align-items: center; }
      .rank + .rank { border-top: 1px solid var(--_border); padding-top: 10px; margin-top: 10px; }
      .best { border-color: var(--_primary); }
      .mail-frame { background: #f1f5f9; border: 1px solid var(--_border); border-radius: calc(var(--_radius) - 2px); overflow: hidden; }
      .mail-meta { background: var(--_surface); border-bottom: 1px solid var(--_border); padding: 10px 14px; font-size: 12px; color: var(--_muted); display: grid; gap: 3px; }
      .mail-meta b { color: var(--_text); }
      .mail-wrap { padding: 14px; }
      .mail { background: #ffffff; color: #1e293b; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; max-width: 560px; margin: 0 auto; box-shadow: 0 1px 3px rgba(15,23,42,0.06); }
      .mail-hd { background: var(--_primary); color: var(--_on-primary); padding: 14px 18px; font-weight: 700; font-size: 15px; }
      .mail-bd { padding: 18px; }
      .mail-bd p { margin: 0 0 10px; white-space: pre-wrap; line-height: 1.6; font-size: 14px; color: #334155; }
      .mail-bd .heading { font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 10px; }
      .mail .hl { background: #f8fafc; border-left: 4px solid var(--_primary); padding: 10px 12px; border-radius: 6px; margin: 12px 0; font-size: 13px; color: #1e293b; }
      .mail .btn { display: inline-block; background: var(--_primary); color: var(--_on-primary); padding: 9px 16px; border-radius: 7px; margin: 8px 0 12px; font-size: 13px; font-weight: 600; text-decoration: none; }
      .mail-ft { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 10px 18px; font-size: 11px; color: #64748b; }
      .choice { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .choice button { text-align: left; padding: 10px; }
      .choice button.on { border-color: var(--_primary); box-shadow: inset 0 0 0 1px var(--_primary); }
      .cats { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 6px; }
      .cats button { text-align: left; display: flex; justify-content: space-between; gap: 8px; }
      .cats button.on { border-color: var(--_primary); box-shadow: inset 0 0 0 1px var(--_primary); }
      .cats button.on .box::before { content: '☑ '; }
      .cats button:not(.on) .box::before { content: '☐ '; }
    `;
  }

  protected view(): string {
    const s = this.state;
    const c = s.ctx;
    if (!c) return `<div class="card stack"><h3>AI template studio</h3>${this.errorView() || '<div class="muted">Loading…</div>'}</div>`;
    const aiLine = c.ai.ready
      ? `<span class="chip">AI: ${esc(c.ai.provider)}${c.ai.model ? ' · ' + esc(c.ai.model) : ''} · ${c.ai.remaining_today} left today</span>`
      : `<span class="chip warn">AI not set up: add a key in AI Settings</span>`;
    const canAi = c.ai.ready && c.ai.remaining_today > 0 && !s.busy && !s.batchRunning;
    return `
<div class="card stack">
  <div class="row"><h3>AI template studio</h3><span class="spread"></span>${aiLine}</div>
  <div class="choice">
    <button data-action="studioMode" data-mode="single" class="${s.mode === 'single' ? 'on' : ''}">
      <b>Single mail</b><br><span class="muted">Compare existing templates or write one new mail.</span></button>
    <button data-action="studioMode" data-mode="categories" class="${s.mode === 'categories' ? 'on' : ''}">
      <b>Category mails (batch)</b><br><span class="muted">Generate a tailored email for each lead category in your site design.</span></button>
  </div>
  ${s.mode === 'single' ? `<div class="muted">Say who the mail is for. The AI compares your ${c.templates.length} templates for that audience, or writes a new one. Nothing is sent or saved until you choose.</div>` : ''}
  <div class="grid">
    <label>Who is it for<select data-model="source">${options(c.sources, s.source)}</select></label>
    ${s.mode === 'single' ? `<label>Industry<select data-model="category"><option value="">Any industry</option>${options(c.categories, s.category)}</select></label>` : `<label>Template name prefix<input data-model="batchPrefix" value="${esc(s.batchPrefix)}" placeholder="cat-"></label>`}
    <label>Goal<select data-model="goal">${options(c.goals, s.goal)}</select></label>
    <label>Service (optional)<input data-model="service" value="${esc(s.service)}" placeholder="e.g. GST return filing"></label>
  </div>
  <label>Notes for the AI (optional)<textarea data-model="notes" placeholder="Offer, tone, anything true to mention">${esc(s.notes)}</textarea></label>
  ${s.mode === 'single' ? `
  <div class="row">
    <button class="primary" data-action="choose" ${canAi && c.templates.length ? '' : 'disabled'}>${s.busy === 'choose' ? 'Comparing…' : 'Find the best template'}</button>
    <button data-action="draft" ${canAi ? '' : 'disabled'}>${s.busy === 'draft' ? 'Writing…' : s.draft ? 'Write again' : 'Write a new one with AI'}</button>
  </div>
  ${this.errorView()}
  ${s.choice ? this.choiceView(s.choice) : ''}
  ${s.draft ? this.draftView(s.draft) : ''}` : this.batchView(canAi)}
</div>`;
  }

  private batchView(canAi: boolean): string {
    const s = this.state;
    const c = s.ctx!;
    const generated = Object.entries(s.batchItems);
    const validCount = generated.filter(([, x]) => !x.error && x.draft.subject).length;
    return `
<div class="row"><b>Categories to generate</b><span class="muted">${s.batchPicked.length} ticked</span><span class="spread"></span>
  <button class="link" data-action="batchMissing">Missing only</button>
  <button class="link" data-action="batchAll">All</button>
  <button class="link" data-action="batchNone">Clear</button></div>
<div class="cats">${c.categories.map((cat) =>
      `<button data-action="batchPick" data-cat="${esc(cat)}" class="${s.batchPicked.includes(cat) ? 'on' : ''}"><span class="box">${esc(cat)}</span></button>`
    ).join('')}</div>
<div class="muted">Prefix <code>${esc(s.batchPrefix || 'cat-')}</code>: <code>cat-</code> updates the default category mails used by Campaigns → New campaign; any other prefix (e.g. <code>q2-</code>) creates a separate set you can pick per category in the wizard.</div>
<div class="row">
  <button class="primary" data-action="generateBatch" ${canAi && s.batchPicked.length ? '' : 'disabled'}>${s.batchRunning ? (s.batchProgress || 'Generating…') : `Generate ${s.batchPicked.length} category mail(s) with AI`}</button>
  ${s.batchRunning ? '<button data-action="stopBatch">Stop</button>' : ''}
</div>
${this.errorView()}
${generated.length ? `
<div class="soft stack">
  <div class="row"><b>Generated (${validCount})</b><span class="spread"></span>
    <label class="row" style="align-items:center;gap:6px"><input type="checkbox" data-model="batchEnable" ${s.batchEnable ? 'checked' : ''} style="width:auto"> Active &amp; sync to the_campaign</label>
    <button class="primary" data-action="saveBatch" ${!validCount || s.batchRunning ? 'disabled' : ''}>Save &amp; sync all (${validCount})</button>
  </div>
  ${s.batchSaved ? `<div class="notice info">Saved ${s.batchSaved} template(s). Ready to use in Campaigns → New campaign.</div>` : ''}
  ${generated.map(([cat, item]) => item.error ? `
    <div class="row"><span><b>${esc(cat)}</b> (${esc(item.name)}): <span class="bad">${esc(item.error)}</span></span>
      <button class="link" data-action="regenCat" data-cat="${esc(cat)}" ${s.batchRunning ? 'disabled' : ''}>Retry</button></div>` : `
    <details>
      <summary style="cursor:pointer"><b>${esc(cat)}</b> <span class="muted">(${esc(item.name)}) · ${esc(item.draft.subject)}</span></summary>
      <div class="stack" style="margin-top:8px">
        <div><b>${esc(item.draft.heading)}</b></div>
        <div>${item.draft.message.split(/\n{2,}/).map((p) => `<p style="margin:4px 0">${esc(p)}</p>`).join('')}</div>
        ${item.draft.highlight ? `<div class="notice info">${esc(item.draft.highlight)}</div>` : ''}
        <div class="row"><button class="link" data-action="regenCat" data-cat="${esc(cat)}" ${s.batchRunning ? 'disabled' : ''}>Regenerate</button>
          <button class="link" data-action="removeCat" data-cat="${esc(cat)}" ${s.batchRunning ? 'disabled' : ''}>Remove</button></div>
      </div>
    </details>`).join('')}
</div>` : ''}`;
  }

  private choiceView(ch: Choice): string {
    const rows = ch.ranking.map((r) => `
      <div class="rank">
        <div><h4>${esc(r.name)}${r.id === ch.best_id ? ' <span class="chip good">best fit</span>' : ''}</h4>
          <div class="muted">${esc(r.reason)}</div>
          <div class="bar" title="${r.score} / 100"><span style="width:${r.score}%"></span></div></div>
        <div class="row"><span class="chip">${r.score}</span><button class="link" data-action="use" data-id="${r.id}">Open</button></div>
      </div>`).join('');
    return `
<div class="soft stack ${ch.best_id ? 'best' : ''}">
  <div class="notice info">${esc(ch.advice || (ch.best_id ? 'An existing template fits.' : 'No template fits well: write a new one.'))}</div>
  ${rows || '<div class="muted">No template fits this audience.</div>'}
  ${ch.best_id ? '' : '<div class="muted">"Write a new one with AI" uses the AI\'s suggestion for this audience.</div>'}
</div>`;
  }

  private draftView(d: Draft): string {
    const paras = d.message.split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join('');
    const brand = this.getAttribute('brand') || 'INTAX Billing';
    const from = this.getAttribute('from') || `${brand} <hello@intax.in>`;
    return `
<div class="soft stack">
  <div class="row"><h4>New email (draft preview)</h4><span class="spread"></span><span class="muted">Subject: ${esc(d.subject)}</span></div>
  <div class="mail-frame">
    <div class="mail-meta">
      <div>From: <b>${esc(from)}</b></div>
      <div>Subject: <b>${esc(d.subject)}</b></div>
    </div>
    <div class="mail-wrap">
      <div class="mail">
        <div class="mail-hd">${esc(brand)}</div>
        <div class="mail-bd">
          ${d.heading ? `<div class="heading">${esc(d.heading)}</div>` : ''}
          ${paras}
          ${d.highlight ? `<div class="hl">${esc(d.highlight)}</div>` : ''}
          ${d.buttonText ? `<span class="btn">${esc(d.buttonText)}</span>` : ''}
          ${d.signoff ? `<p style="margin-top:14px;color:#475569">${esc(d.signoff)}</p>` : ''}
        </div>
        <div class="mail-ft">Sent via INTAX Billing • GST Invoicing, Inventory &amp; Business Catalog</div>
      </div>
    </div>
  </div>
  <div class="row">
    <label class="spread">Template name<input data-model="draftName" value="${esc(this.state.draftName)}"></label>
    <button class="primary" data-action="save">Save as draft template</button>
    <button data-action="discard">Discard</button>
  </div>
  ${this.state.saved ? `<div class="notice info">Saved as "${esc(this.state.saved)}" (inactive). Check it in the editor, then switch it on.</div>` : ''}
</div>`;
  }
}

define('the-template-studio', TheTemplateStudio);
