import { define, esc, options, TheElement } from '../core/the-element';
import {
  buildTemplateComponents,
  extractTemplateVars,
  normalizePhone,
  renderTemplatePreview,
  type WaContact,
  type WaTemplate,
} from './whatsapp-types';

/**
 * <the-whatsapp-templates endpoint="/api/islogin/book/1/whatsapp">
 *
 * Manage Meta WhatsApp message templates and run bulk template broadcasts:
 *  - 1-click OTP authentication template creator
 *  - New template builder (name, category, language, header, body with {{1}} examples, footer, buttons)
 *  - Live WhatsApp message preview
 *  - Template catalog with status filter, search, and delete
 *  - Bulk Template Sender modal with contact picker, pasted numbers, {{n}} dynamic mappings,
 *    delay control, pause/resume/stop, and per-recipient delivery status
 *
 * Events:
 *   the-whatsapp-template-created  { name }
 *   the-whatsapp-template-deleted  { name }
 *   the-whatsapp-bulk-done         { template, sent, failed }
 */

interface ButtonDraft {
  type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER';
  text: string;
  value: string;
}

interface BulkRecipient {
  wa_id: string;
  name: string;
  selected: boolean;
  status: 'pending' | 'sent' | 'error' | 'skipped';
  message?: string;
}

interface VarMapping {
  mode: 'static' | 'name' | 'wa_id';
  value: string;
}

interface State {
  templates: WaTemplate[];
  contacts: WaContact[];
  loading: boolean;
  busy: boolean;
  notConfigured: boolean;
  error: string;
  notice: string;
  statusFilter: 'ALL' | 'APPROVED' | 'PENDING' | 'REJECTED';
  search: string;
  otpName: string;
  draftName: string;
  draftCategory: 'UTILITY' | 'MARKETING';
  draftLanguage: string;
  draftHeader: string;
  draftBody: string;
  draftFooter: string;
  examples: Record<number, string>;
  buttons: ButtonDraft[];
  bulkTpl: WaTemplate | null;
  bulkRecipients: BulkRecipient[];
  bulkSearch: string;
  bulkExtraPhones: string;
  bulkMappings: Record<string, VarMapping>;
  bulkDelayMs: number;
  bulkRunning: boolean;
  bulkPaused: boolean;
}

const LANGUAGES: Record<string, string> = {
  en: 'English',
  en_US: 'English (US)',
  en_GB: 'English (UK)',
  hi: 'Hindi',
  mr: 'Marathi',
  gu: 'Gujarati',
  ta: 'Tamil',
  te: 'Telugu',
  kn: 'Kannada',
  bn: 'Bengali',
  pa: 'Punjabi',
};

export class TheWhatsappTemplates extends TheElement<State> {
  protected state: State = {
    templates: [],
    contacts: [],
    loading: true,
    busy: false,
    notConfigured: false,
    error: '',
    notice: '',
    statusFilter: 'ALL',
    search: '',
    otpName: 'report_otp',
    draftName: '',
    draftCategory: 'UTILITY',
    draftLanguage: 'en',
    draftHeader: '',
    draftBody: '',
    draftFooter: '',
    examples: {},
    buttons: [],
    bulkTpl: null,
    bulkRecipients: [],
    bulkSearch: '',
    bulkExtraPhones: '',
    bulkMappings: {},
    bulkDelayMs: 1000,
    bulkRunning: false,
    bulkPaused: false,
  };

  private stopBulkFlag = false;

  constructor() {
    super();
    this.root.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement | HTMLTextAreaElement | null;
      const role = el?.dataset?.['ctrl'];
      if (!role || !el) return;
      if (role === 'draftName') {
        const clean = el.value.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
        el.value = clean;
        this.state.draftName = clean;
      } else if (role === 'draftBody') {
        const pos = el.selectionStart ?? el.value.length;
        this.state.draftBody = el.value;
        this.render();
        const next = this.root.querySelector<HTMLTextAreaElement>('[data-ctrl="draftBody"]');
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      } else if (role === 'example') {
        const num = Number(el.dataset['num']);
        this.state.examples = { ...this.state.examples, [num]: el.value };
      } else if (role === 'btnText') {
        const idx = Number(el.dataset['idx']);
        if (this.state.buttons[idx]) this.state.buttons[idx].text = el.value;
      } else if (role === 'btnVal') {
        const idx = Number(el.dataset['idx']);
        if (this.state.buttons[idx]) this.state.buttons[idx].value = el.value;
      } else if (role === 'search') {
        const pos = el.selectionStart ?? el.value.length;
        this.state.search = el.value;
        this.render();
        const next = this.root.querySelector<HTMLInputElement>('[data-ctrl="search"]');
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      } else if (role === 'bulkSearch') {
        const pos = el.selectionStart ?? el.value.length;
        this.state.bulkSearch = el.value;
        this.render();
        const next = this.root.querySelector<HTMLInputElement>('[data-ctrl="bulkSearch"]');
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      } else if (role === 'bulkMapVal') {
        const key = el.dataset['key'] || '';
        const prev = this.state.bulkMappings[key] || { mode: 'static', value: '' };
        this.state.bulkMappings = { ...this.state.bulkMappings, [key]: { ...prev, value: el.value } };
      }
    });

    this.root.addEventListener('change', (e) => {
      const el = e.target as HTMLSelectElement | HTMLInputElement | null;
      const role = el?.dataset?.['ctrl'];
      if (!role || !el) return;
      if (role === 'statusFilter') this.set({ statusFilter: el.value as State['statusFilter'] });
      else if (role === 'btnType') {
        const idx = Number(el.dataset['idx']);
        if (this.state.buttons[idx]) {
          this.state.buttons[idx].type = el.value as ButtonDraft['type'];
          this.render();
        }
      } else if (role === 'bulkMapMode') {
        const key = el.dataset['key'] || '';
        const prev = this.state.bulkMappings[key] || { mode: 'static', value: '' };
        this.state.bulkMappings = { ...this.state.bulkMappings, [key]: { ...prev, mode: el.value as VarMapping['mode'] } };
        this.render();
      } else if (role === 'bulkSelectOne') {
        const wa = el.dataset['wa'] || '';
        const checked = (el as HTMLInputElement).checked;
        this.set({
          bulkRecipients: this.state.bulkRecipients.map((r) => (r.wa_id === wa ? { ...r, selected: checked } : r)),
        });
      }
    });
  }

  private endpoint(): string {
    return (this.getAttribute('endpoint') || '/api/islogin/whatsapp').replace(/\/+$/, '');
  }

  protected override init() {
    return this.reload();
  }

  async reload() {
    this.set({ loading: true, error: '' });
    try {
      const res = await this.api().get<{ success?: boolean; not_configured?: boolean; message?: string; data?: WaTemplate[] }>(
        `${this.endpoint()}/templates`,
      );
      if (res.not_configured) {
        this.set({ templates: [], loading: false, notConfigured: true });
        return;
      }
      const sorted = [...(res.data || [])].sort((a, b) => a.name.localeCompare(b.name));
      this.set({
        templates: sorted,
        loading: false,
        notConfigured: false,
        error: res.success === false ? res.message || 'Could not load templates' : '',
      });
    } catch (err) {
      this.set({ loading: false, error: err instanceof Error ? err.message : String(err) });
    }
  }

  private bodyVars(): number[] {
    const found = new Set<number>();
    for (const m of (this.state.draftBody || '').matchAll(/\{\{(\d+)\}\}/g)) found.add(Number(m[1]));
    return [...found].sort((a, b) => a - b);
  }

  protected override actions = {
    reload: () => this.reload(),
    createOtp: async () => {
      const name = (this.state.otpName || 'report_otp').toLowerCase().replace(/[^a-z0-9_]/g, '') || 'report_otp';
      this.set({ busy: true, error: '', notice: '' });
      try {
        await this.api().post(`${this.endpoint()}/templates`, { preset: 'otp', name, language: 'en' });
        this.set({ busy: false, notice: `OTP template "${name}" submitted to Meta for review.` });
        this.emit('the-whatsapp-template-created', { name });
        await this.reload();
      } catch (err) {
        this.fail(err);
      }
    },
    addButton: () => {
      if (this.state.buttons.length >= 3) return;
      this.set({ buttons: [...this.state.buttons, { type: 'QUICK_REPLY', text: '', value: '' }] });
    },
    removeButton: (el: HTMLElement) => {
      const idx = Number(el.dataset['idx']);
      this.set({ buttons: this.state.buttons.filter((_, i) => i !== idx) });
    },
    clearDraft: () => {
      this.set({
        draftName: '',
        draftCategory: 'UTILITY',
        draftLanguage: 'en',
        draftHeader: '',
        draftBody: '',
        draftFooter: '',
        examples: {},
        buttons: [],
      });
    },
    createTemplate: async () => {
      const name = this.state.draftName.trim().toLowerCase();
      const bodyText = this.state.draftBody.trim();
      if (!name || !/^[a-z0-9_]+$/.test(name)) {
        this.set({ error: 'Template name must use lowercase letters, numbers, and underscores.' });
        return;
      }
      if (!bodyText) {
        this.set({ error: 'Body text is required.' });
        return;
      }
      const vars = this.bodyVars();
      if (vars.some((v) => !(this.state.examples[v] || '').trim())) {
        this.set({ error: 'Provide an example value for every {{n}} placeholder in the body.' });
        return;
      }
      const components: any[] = [];
      if (this.state.draftHeader.trim()) {
        components.push({ type: 'HEADER', format: 'TEXT', text: this.state.draftHeader.trim() });
      }
      components.push({
        type: 'BODY',
        text: bodyText,
        ...(vars.length ? { example: { body_text: [vars.map((v) => this.state.examples[v].trim())] } } : {}),
      });
      if (this.state.draftFooter.trim()) {
        components.push({ type: 'FOOTER', text: this.state.draftFooter.trim() });
      }
      if (this.state.buttons.length) {
        components.push({
          type: 'BUTTONS',
          buttons: this.state.buttons.map((b) =>
            b.type === 'URL'
              ? { type: 'URL', text: b.text.trim(), url: b.value.trim() }
              : b.type === 'PHONE_NUMBER'
                ? { type: 'PHONE_NUMBER', text: b.text.trim(), phone_number: b.value.replace(/[^\d+]/g, '') }
                : { type: 'QUICK_REPLY', text: b.text.trim() },
          ),
        });
      }

      this.set({ busy: true, error: '', notice: '' });
      try {
        await this.api().post(`${this.endpoint()}/templates`, {
          name,
          category: this.state.draftCategory,
          language: this.state.draftLanguage,
          components,
        });
        this.set({
          busy: false,
          notice: `Template "${name}" submitted for Meta review.`,
          draftName: '',
          draftHeader: '',
          draftBody: '',
          draftFooter: '',
          examples: {},
          buttons: [],
        });
        this.emit('the-whatsapp-template-created', { name });
        await this.reload();
      } catch (err) {
        this.fail(err);
      }
    },
    deleteTemplate: async (el: HTMLElement) => {
      const name = el.dataset['name'] || '';
      const id = el.dataset['id'] || '';
      if (!name || !confirm(`Delete template "${name}"? Messages already sent are not affected.`)) return;
      this.set({ busy: true, error: '', notice: '' });
      try {
        const qs = id ? `?id=${encodeURIComponent(id)}` : '';
        await this.api().delete(`${this.endpoint()}/templates/${encodeURIComponent(name)}${qs}`);
        this.set({ busy: false, notice: `Template "${name}" deleted.` });
        this.emit('the-whatsapp-template-deleted', { name });
        await this.reload();
      } catch (err) {
        this.fail(err);
      }
    },
    openBulk: async (el: HTMLElement) => {
      const name = el.dataset['name'] || '';
      const lang = el.dataset['lang'] || '';
      const tpl = this.state.templates.find((t) => t.name === name && t.language === lang);
      if (!tpl) return;
      let contacts = this.state.contacts;
      try {
        const res = await this.api().get<{ contacts: WaContact[] }>(`${this.endpoint()}/contacts`);
        contacts = res.contacts || [];
      } catch {
        // Use empty or cached
      }
      const vars = extractTemplateVars(tpl);
      const mappings: Record<string, VarMapping> = {};
      for (const v of vars) mappings[v.key] = { mode: 'static', value: '' };
      this.stopBulkFlag = false;
      this.set({
        contacts,
        bulkTpl: tpl,
        bulkRecipients: contacts
          .filter((c) => !c.unsubscribed)
          .map((c) => ({ wa_id: c.wa_id, name: c.name || `+${c.wa_id}`, selected: true, status: 'pending' })),
        bulkMappings: mappings,
        bulkSearch: '',
        bulkExtraPhones: '',
        bulkRunning: false,
        bulkPaused: false,
      });
    },
    closeBulk: () => {
      this.stopBulkFlag = true;
      this.set({ bulkTpl: null, bulkRunning: false, bulkPaused: false });
    },
    addExtraPhones: () => {
      const raw = this.root.querySelector<HTMLTextAreaElement>('[data-model="bulkExtraPhones"]')?.value ?? this.state.bulkExtraPhones;
      const parts = raw.split(/[\s,;]+/).map((p) => normalizePhone(p)).filter((p) => p.length >= 10);
      if (!parts.length) return;
      const existing = new Set(this.state.bulkRecipients.map((r) => r.wa_id));
      const added: BulkRecipient[] = [];
      for (const wa of parts) {
        if (!existing.has(wa)) {
          existing.add(wa);
          added.push({ wa_id: wa, name: `+${wa}`, selected: true, status: 'pending' });
        }
      }
      this.set({ bulkRecipients: [...added, ...this.state.bulkRecipients], bulkExtraPhones: '' });
    },
    bulkSelectAll: () => {
      this.set({ bulkRecipients: this.state.bulkRecipients.map((r) => ({ ...r, selected: true })) });
    },
    bulkSelectNone: () => {
      this.set({ bulkRecipients: this.state.bulkRecipients.map((r) => ({ ...r, selected: false })) });
    },
    toggleBulkPause: () => {
      this.set({ bulkPaused: !this.state.bulkPaused });
    },
    stopBulk: () => {
      this.stopBulkFlag = true;
      this.set({ bulkRunning: false, bulkPaused: false });
    },
    startBulk: async () => {
      const tpl = this.state.bulkTpl;
      if (!tpl || this.state.bulkRunning) return;
      this.stopBulkFlag = false;
      this.set({ bulkRunning: true, bulkPaused: false, error: '' });

      let sent = 0;
      let failed = 0;
      const delayMs = Math.max(200, Number(this.state.bulkDelayMs) || 1000);
      const vars = extractTemplateVars(tpl);

      for (let i = 0; i < this.state.bulkRecipients.length; i++) {
        if (this.stopBulkFlag) break;
        while (this.state.bulkPaused && !this.stopBulkFlag) {
          await new Promise((r) => setTimeout(r, 250));
        }
        if (this.stopBulkFlag) break;

        const r = this.state.bulkRecipients[i];
        if (!r.selected) {
          this.state.bulkRecipients[i] = { ...r, status: 'skipped' };
          continue;
        }
        if (r.status === 'sent') continue;

        const values: Record<string, string> = {};
        for (const v of vars) {
          const m = this.state.bulkMappings[v.key] || { mode: 'static', value: '' };
          if (m.mode === 'name') values[v.key] = r.name || `+${r.wa_id}`;
          else if (m.mode === 'wa_id') values[v.key] = r.wa_id;
          else values[v.key] = m.value;
        }
        const components = buildTemplateComponents(tpl, values);
        const preview = renderTemplatePreview(tpl, values);

        try {
          await this.api().post(`${this.endpoint()}/send-template`, {
            to: r.wa_id,
            template_name: tpl.name,
            language: tpl.language,
            components,
            preview,
          });
          sent++;
          this.state.bulkRecipients[i] = { ...r, status: 'sent', message: 'Sent' };
        } catch (err) {
          failed++;
          this.state.bulkRecipients[i] = {
            ...r,
            status: 'error',
            message: err instanceof Error ? err.message : String(err),
          };
        }
        this.render();
        if (i < this.state.bulkRecipients.length - 1 && !this.stopBulkFlag) {
          await new Promise((res) => setTimeout(res, delayMs));
        }
      }

      this.set({ bulkRunning: false, bulkPaused: false });
      this.emit('the-whatsapp-bulk-done', { template: tpl.name, sent, failed });
    },
  };

  protected override styles(): string {
    return `
      .badge { font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; text-transform: uppercase; }
      .b-APPROVED { background: color-mix(in srgb, var(--_good) 15%, transparent); color: var(--_good); }
      .b-PENDING { background: color-mix(in srgb, var(--_warn) 15%, transparent); color: var(--_warn); }
      .b-REJECTED { background: color-mix(in srgb, var(--_bad) 15%, transparent); color: var(--_bad); }
      .tpl-card { border: 1px solid var(--_border); border-radius: calc(var(--_radius) - 2px); padding: 12px; display: flex; flex-direction: column; gap: 8px; background: var(--_surface); }
      .tpl-preview { background: #ecfdf5; color: #064e3b; border: 1px solid #a7f3d0; border-radius: 10px; padding: 10px 12px; white-space: pre-wrap; font-size: 13px; }
      .modal-bg { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; }
      .modal { background: var(--_surface); border: 1px solid var(--_border); border-radius: var(--_radius); max-width: 720px; width: 100%; max-height: 88vh; overflow-y: auto; padding: 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.28); }
      .recip-list { max-height: 220px; overflow-y: auto; border: 1px solid var(--_border); border-radius: 8px; }
      .recip-row { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-bottom: 1px solid var(--_border); font-size: 12px; }
      .recip-row:last-child { border-bottom: 0; }
    `;
  }

  private renderBulkModal(): string {
    const tpl = this.state.bulkTpl;
    if (!tpl) return '';
    const vars = extractTemplateVars(tpl);
    const q = this.state.bulkSearch.trim().toLowerCase();
    const visible = this.state.bulkRecipients.filter(
      (r) => !q || r.wa_id.toLowerCase().includes(q) || r.name.toLowerCase().includes(q),
    );
    const selectedCount = this.state.bulkRecipients.filter((r) => r.selected).length;
    const sentCount = this.state.bulkRecipients.filter((r) => r.status === 'sent').length;
    const errCount = this.state.bulkRecipients.filter((r) => r.status === 'error').length;

    return `
      <div class="modal-bg">
        <div class="modal stack">
          <div class="row">
            <div class="spread">
              <h3>Bulk Send: ${esc(tpl.name)} (${esc(tpl.language)})</h3>
              <div class="muted">${selectedCount} selected · ${sentCount} sent · ${errCount} failed</div>
            </div>
            <button type="button" data-action="closeBulk">Close</button>
          </div>

          ${
            vars.length
              ? `<div class="soft stack">
                  <h4>Template Variable Mapping</h4>
                  ${vars
                    .map((v) => {
                      const map = this.state.bulkMappings[v.key] || { mode: 'static', value: '' };
                      return `
                        <div class="row">
                          <span style="min-width:120px;font-size:12px;font-weight:600;">${esc(v.label)}</span>
                          <select data-ctrl="bulkMapMode" data-key="${esc(v.key)}" style="width:150px;">
                            <option value="static"${map.mode === 'static' ? ' selected' : ''}>Static text</option>
                            <option value="name"${map.mode === 'name' ? ' selected' : ''}>Contact Name</option>
                            <option value="wa_id"${map.mode === 'wa_id' ? ' selected' : ''}>Phone / wa_id</option>
                          </select>
                          ${
                            map.mode === 'static'
                              ? `<input type="text" data-ctrl="bulkMapVal" data-key="${esc(v.key)}" value="${esc(map.value)}" placeholder="Value for {{${v.num}}}" style="flex:1;">`
                              : `<span class="muted">Filled automatically per recipient</span>`
                          }
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
              : ''
          }

          <div class="stack">
            <div class="row">
              <textarea data-model="bulkExtraPhones" rows="2" placeholder="Paste extra numbers (comma or newline separated)…" style="flex:1;min-height:42px;">${esc(
                this.state.bulkExtraPhones,
              )}</textarea>
              <button type="button" data-action="addExtraPhones" ${this.state.bulkRunning ? 'disabled' : ''}>+ Add Numbers</button>
            </div>
            <div class="row">
              <input type="search" data-ctrl="bulkSearch" value="${esc(this.state.bulkSearch)}" placeholder="Filter recipients…" style="flex:1;">
              <button type="button" class="mini-btn" data-action="bulkSelectAll" ${this.state.bulkRunning ? 'disabled' : ''}>All</button>
              <button type="button" class="mini-btn" data-action="bulkSelectNone" ${this.state.bulkRunning ? 'disabled' : ''}>None</button>
              <label style="flex-direction:row;align-items:center;gap:6px;">
                <span>Delay (ms)</span>
                <input type="number" data-model="bulkDelayMs" value="${esc(this.state.bulkDelayMs)}" min="200" max="30000" style="width:90px;">
              </label>
            </div>

            <div class="recip-list">
              ${
                visible.length === 0
                  ? `<div class="muted" style="padding:12px;text-align:center;">No recipients match.</div>`
                  : visible
                      .map(
                        (r) => `
                    <div class="recip-row">
                      <input type="checkbox" data-ctrl="bulkSelectOne" data-wa="${esc(r.wa_id)}" ${
                          r.selected ? 'checked' : ''
                        } ${this.state.bulkRunning ? 'disabled' : ''} style="width:auto;">
                      <span style="font-weight:600;min-width:130px;">${esc(r.name)}</span>
                      <span class="muted spread">+${esc(r.wa_id)}</span>
                      <span class="badge ${
                        r.status === 'sent' ? 'b-APPROVED' : r.status === 'error' ? 'b-REJECTED' : 'b-PENDING'
                      }">${esc(r.status)}</span>
                      ${r.message && r.status === 'error' ? `<span class="bad">${esc(r.message)}</span>` : ''}
                    </div>
                  `,
                      )
                      .join('')
              }
            </div>
          </div>

          <div class="row">
            ${
              !this.state.bulkRunning
                ? `<button type="button" class="primary" data-action="startBulk" ${selectedCount === 0 ? 'disabled' : ''}>Send to ${selectedCount} Recipient(s)</button>`
                : `<button type="button" data-action="toggleBulkPause">${this.state.bulkPaused ? 'Resume' : 'Pause'}</button>
                   <button type="button" class="bad" data-action="stopBulk">Stop</button>`
            }
          </div>
        </div>
      </div>
    `;
  }

  protected override view(): string {
    const {
      templates,
      loading,
      busy,
      notConfigured,
      error,
      notice,
      statusFilter,
      search,
      otpName,
      draftName,
      draftCategory,
      draftLanguage,
      draftHeader,
      draftBody,
      draftFooter,
      examples,
      buttons,
    } = this.state;

    const vars = this.bodyVars();
    const filtered = templates.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (search.trim() && !`${t.name} ${t.category} ${t.language}`.toLowerCase().includes(search.trim().toLowerCase())) {
        return false;
      }
      return true;
    });

    const draftPreview = [
      draftHeader.trim() ? `*${draftHeader.trim()}*` : '',
      draftBody.trim() || 'Your template message preview appears here…',
      draftFooter.trim() ? `_${draftFooter.trim()}_` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    return `
      <div class="stack">
        ${notice ? `<div class="notice ok">${esc(notice)}</div>` : ''}
        ${error ? `<div class="notice error">${esc(error)}</div>` : ''}
        ${
          notConfigured
            ? `<div class="notice info">Connect your WhatsApp Access Token and WABA ID in <strong>API Settings</strong> to create, review, and bulk-send templates.</div>`
            : ''
        }

        <div class="card row">
          <div class="spread">
            <h3>Quick Authentication / OTP Template</h3>
            <div class="muted">Creates a copy-code authentication template approved by Meta for one-time codes.</div>
          </div>
          <input type="text" data-model="otpName" value="${esc(otpName)}" style="width:160px;" placeholder="report_otp">
          <button type="button" class="primary" data-action="createOtp" ${busy || notConfigured ? 'disabled' : ''}>Create OTP Template</button>
        </div>

        <div class="card stack">
          <div class="row">
            <h3 class="spread">Create New Meta Template</h3>
            <span class="muted">Submitted directly to your WABA for Meta review</span>
          </div>
          <div class="field-grid">
            <label>Template Name
              <input type="text" data-ctrl="draftName" value="${esc(draftName)}" placeholder="invoice_reminder">
              <span class="hint">Lowercase letters, numbers, underscores</span>
            </label>
            <label>Category
              <select data-model="draftCategory">
                <option value="UTILITY"${draftCategory === 'UTILITY' ? ' selected' : ''}>Utility (invoices, alerts, updates)</option>
                <option value="MARKETING"${draftCategory === 'MARKETING' ? ' selected' : ''}>Marketing (offers, broadcasts)</option>
              </select>
            </label>
            <label>Language
              <select data-model="draftLanguage">${options(LANGUAGES, draftLanguage)}</select>
            </label>
          </div>
          <div class="field-grid">
            <div class="stack">
              <label>Header (optional)
                <input type="text" data-model="draftHeader" value="${esc(draftHeader)}" maxlength="60" placeholder="Invoice Update">
              </label>
              <label>Body (use {{1}}, {{2}}… for variables)
                <textarea data-ctrl="draftBody" rows="4" maxlength="1024" placeholder="Hello {{1}}, your invoice {{2}} is ready.">${esc(
                  draftBody,
                )}</textarea>
              </label>
              ${
                vars.length
                  ? `<div class="field-grid">
                      ${vars
                        .map(
                          (v) => `
                        <label>Example for {{${v}}}
                          <input type="text" data-ctrl="example" data-num="${v}" value="${esc(examples[v] ?? '')}" placeholder="Sample value">
                        </label>
                      `,
                        )
                        .join('')}
                    </div>`
                  : ''
              }
              <label>Footer (optional)
                <input type="text" data-model="draftFooter" value="${esc(draftFooter)}" maxlength="60" placeholder="Reply STOP to opt out">
              </label>
            </div>
            <div class="stack">
              <div class="section-head">Live Preview</div>
              <div class="tpl-preview">${esc(draftPreview)}</div>
              <div class="section-head">Buttons (${buttons.length}/3)</div>
              ${buttons
                .map(
                  (b, idx) => `
                <div class="row">
                  <select data-ctrl="btnType" data-idx="${idx}" style="width:125px;">
                    <option value="QUICK_REPLY"${b.type === 'QUICK_REPLY' ? ' selected' : ''}>Quick reply</option>
                    <option value="URL"${b.type === 'URL' ? ' selected' : ''}>Website URL</option>
                    <option value="PHONE_NUMBER"${b.type === 'PHONE_NUMBER' ? ' selected' : ''}>Call phone</option>
                  </select>
                  <input type="text" data-ctrl="btnText" data-idx="${idx}" value="${esc(b.text)}" placeholder="Button label" style="flex:1;">
                  ${
                    b.type !== 'QUICK_REPLY'
                      ? `<input type="text" data-ctrl="btnVal" data-idx="${idx}" value="${esc(b.value)}" placeholder="${
                          b.type === 'URL' ? 'https://…' : '+91…'
                        }" style="flex:1;">`
                      : ''
                  }
                  <button type="button" class="mini-btn" data-action="removeButton" data-idx="${idx}">✕</button>
                </div>
              `,
                )
                .join('')}
              ${
                buttons.length < 3
                  ? `<div><button type="button" data-action="addButton">+ Add Button</button></div>`
                  : ''
              }
            </div>
          </div>
          <div class="row">
            <button type="button" data-action="clearDraft" ${busy ? 'disabled' : ''}>Clear</button>
            <button type="button" class="primary" data-action="createTemplate" ${busy || notConfigured ? 'disabled' : ''}>Submit for Meta Review</button>
          </div>
        </div>

        <div class="card stack">
          <div class="row">
            <h3 class="spread">Templates (${filtered.length})</h3>
            <input type="search" data-ctrl="search" value="${esc(search)}" placeholder="Search templates…" style="width:190px;">
            <select data-ctrl="statusFilter" style="width:130px;">
              <option value="ALL"${statusFilter === 'ALL' ? ' selected' : ''}>All statuses</option>
              <option value="APPROVED"${statusFilter === 'APPROVED' ? ' selected' : ''}>Approved</option>
              <option value="PENDING"${statusFilter === 'PENDING' ? ' selected' : ''}>Pending</option>
              <option value="REJECTED"${statusFilter === 'REJECTED' ? ' selected' : ''}>Rejected</option>
            </select>
            <button type="button" data-action="reload" ${loading ? 'disabled' : ''}>Refresh</button>
          </div>

          ${
            loading
              ? `<div class="muted">Loading templates…</div>`
              : filtered.length === 0
                ? `<div class="muted">No templates match.</div>`
                : `<div class="grid">
                    ${filtered
                      .map(
                        (t) => `
                      <div class="tpl-card">
                        <div class="row">
                          <strong class="spread" style="word-break:break-word;">${esc(t.name)}</strong>
                          <span class="badge b-${esc(t.status)}">${esc(t.status)}</span>
                        </div>
                        <div class="muted">${esc(t.category)} · ${esc(t.language)}</div>
                        <div class="soft" style="font-size:12px;white-space:pre-wrap;flex:1;">${esc(renderTemplatePreview(t))}</div>
                        <div class="row">
                          <button type="button" class="primary mini-btn" data-action="openBulk" data-name="${esc(t.name)}" data-lang="${esc(
                            t.language,
                          )}" ${t.status !== 'APPROVED' ? 'disabled' : ''}>Bulk Send</button>
                          <span class="spread"></span>
                          <button type="button" class="mini-btn bad" data-action="deleteTemplate" data-name="${esc(t.name)}" data-id="${esc(
                            t.id || '',
                          )}" ${busy ? 'disabled' : ''}>Delete</button>
                        </div>
                      </div>
                    `,
                      )
                      .join('')}
                  </div>`
          }
        </div>
        ${this.renderBulkModal()}
      </div>
    `;
  }
}

define('the-whatsapp-templates', TheWhatsappTemplates);
