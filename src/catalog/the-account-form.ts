import { define, esc, TheElement } from '../core/the-element';
import { buildTreeOptions, toItems, unwrapEntity } from './helpers';

/**
 * <the-account-form
 *   api="https://host"
 *   endpoint="/api/islogin/book/1/account"
 *   types-endpoint="/api/islogin/account_type"
 *   company-types-endpoint="/api/islogin/account_type_company"
 *   gstns-endpoint="/api/islogin/gstn"
 *   attributes-endpoint="/api/islogin/account_attribute"
 *   preset="supplier"
 * />
 *
 * Framework-free ledger account & supplier creation web component covering all
 * account-connected entities (`account_type`, `account_type_company`, `gstn`,
 * `account_attribute` / `account_attribute_value`) with inline "+ Add" prerequisite
 * creation whenever a connected dropdown is missing an item.
 *
 * Events:
 *   the-account-saved  { account, payload }
 *   the-cancel         {}
 */

interface AccountTypeItem {
  id: number;
  name: string;
}

interface CompanyGroupItem {
  id: number;
  name: string;
  account_type_company_id?: number | null;
}

interface GstnItem {
  id: number;
  gstn: string;
  tradename?: string | null;
  status?: string;
}

interface AccountAttrItem {
  id: number;
  name: string;
  account_type_id: number;
}

interface PresetConfig {
  key: string;
  label: string;
  typeHints: readonly string[];
  groupName: string;
  groupHints: readonly string[];
  placeholder: string;
}

const PRESETS: readonly PresetConfig[] = [
  {
    key: 'supplier',
    label: 'Supplier / Vendor',
    typeHints: ['bs', 'trading'],
    groupName: 'Sundry Creditors',
    groupHints: ['sundry creditor', 'creditor', 'supplier', 'vendor'],
    placeholder: 'e.g. Apex Hardware Supplies',
  },
  {
    key: 'customer',
    label: 'Customer / Debtor',
    typeHints: ['bs', 'trading'],
    groupName: 'Sundry Debtors',
    groupHints: ['sundry debtor', 'debtor', 'customer', 'client'],
    placeholder: 'e.g. Sharma Enterprises',
  },
  {
    key: 'bank',
    label: 'Bank',
    typeHints: ['bs'],
    groupName: 'Bank Accounts',
    groupHints: ['bank'],
    placeholder: 'e.g. HDFC Current Account',
  },
  {
    key: 'cash',
    label: 'Cash',
    typeHints: ['bs'],
    groupName: 'Cash-in-Hand',
    groupHints: ['cash'],
    placeholder: 'e.g. Petty Cash',
  },
  {
    key: 'expense',
    label: 'Expense',
    typeHints: ['pl'],
    groupName: 'Indirect Expenses',
    groupHints: ['expense'],
    placeholder: 'e.g. Office Rent, Freight Charges',
  },
  {
    key: 'income',
    label: 'Sales / Income',
    typeHints: ['trading', 'pl'],
    groupName: 'Sales Accounts',
    groupHints: ['sales', 'income', 'revenue'],
    placeholder: 'e.g. Domestic Sales',
  },
  {
    key: 'asset',
    label: 'Fixed Asset',
    typeHints: ['bs'],
    groupName: 'Fixed Assets',
    groupHints: ['fixed asset', 'asset'],
    placeholder: 'e.g. Office Laptop, Delivery Van',
  },
  {
    key: 'stock',
    label: 'Stock',
    typeHints: ['stock', 'bs', 'trading'],
    groupName: 'Stock-in-Hand',
    groupHints: ['stock', 'inventory'],
    placeholder: 'e.g. Main Warehouse Stock',
  },
];

const TYPE_LABELS: Record<string, { short: string; help: string }> = {
  manufacture: { short: 'Manufacture', help: 'Manufacturing account (raw material, production costs)' },
  trading: { short: 'Trading', help: 'Trading account (sales, purchases, direct expenses)' },
  pl: { short: 'Profit & Loss', help: 'Profit & loss (indirect income and expenses)' },
  appropriation: { short: 'Appropriation', help: 'Appropriation (distribution of profit)' },
  bs: { short: 'Balance Sheet', help: 'Balance sheet (assets, liabilities, suppliers, customers, bank, cash)' },
  stock: { short: 'Stock', help: 'Stock / inventory' },
};

const GSTIN_RE = /^[0-9]{2}[A-Z0-9]{13}$/;

type InlinePanel = '' | 'group' | 'gstn' | 'attr';

interface State {
  accountTypes: AccountTypeItem[];
  companyTypes: CompanyGroupItem[];
  gstns: GstnItem[];
  attributes: AccountAttrItem[];
  activePreset: string;
  name: string;
  account_type_id: string;
  account_type_company_id: string;
  gstn_id: string;
  attrValues: Record<number, string>;
  inlinePanel: InlinePanel;
  inlineBusy: boolean;
  newGroupName: string;
  newGroupParentId: string;
  newGstn: string;
  newGstnTrade: string;
  newAttrName: string;
  loading: boolean;
  busy: boolean;
  error: string;
  success: string;
}

export class TheAccountForm extends TheElement<State> {
  protected state: State = {
    accountTypes: [],
    companyTypes: [],
    gstns: [],
    attributes: [],
    activePreset: '',
    name: '',
    account_type_id: '',
    account_type_company_id: '',
    gstn_id: '',
    attrValues: {},
    inlinePanel: '',
    inlineBusy: false,
    newGroupName: '',
    newGroupParentId: '',
    newGstn: '',
    newGstnTrade: '',
    newAttrName: '',
    loading: false,
    busy: false,
    error: '',
    success: '',
  };

  static get observedAttributes() {
    return [
      'endpoint',
      'types-endpoint',
      'company-types-endpoint',
      'gstns-endpoint',
      'attributes-endpoint',
      'preset',
      'initial-name',
      'heading',
    ];
  }

  constructor() {
    super();
    this.root.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement | null;
      const attrId = target?.dataset?.['attrId'];
      if (attrId) {
        this.state.attrValues[Number(attrId)] = target.value;
      }
    });
    this.root.addEventListener('change', (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.dataset?.['model'] === 'account_type_id') {
        this.render();
      }
    });
    this.root.addEventListener('keydown', (ev) => {
      const e = ev as KeyboardEvent;
      if (e.key !== 'Enter') return;
      const target = e.target as HTMLElement | null;
      const kind = target?.dataset?.['inlineKind'];
      if (!kind) return;
      e.preventDefault();
      if (kind === 'group') void this.saveGroup().catch((err) => this.failInline(err));
      if (kind === 'gstn') void this.saveGstn().catch((err) => this.failInline(err));
      if (kind === 'attr') void this.saveAttr().catch((err) => this.failInline(err));
    });
    this.root.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submitForm().catch((err) => this.fail(err));
    });
  }

  attributeChangedCallback(attr: string, oldVal: string | null, newVal: string | null) {
    if (!this.isConnected || oldVal === newVal) return;
    if (
      attr === 'types-endpoint' ||
      attr === 'company-types-endpoint' ||
      attr === 'gstns-endpoint' ||
      attr === 'attributes-endpoint'
    ) {
      void this.loadLookups().catch((err) => this.fail(err));
    } else if (attr === 'preset') {
      this.applyPreset(newVal || '');
    } else if (attr === 'initial-name') {
      this.set({ name: newVal || '' });
    } else {
      this.render();
    }
  }

  protected override async init() {
    const initialName = this.getAttribute('initial-name') || '';
    if (initialName && !this.state.name) {
      this.state.name = initialName;
    }
    await this.loadLookups();
  }

  private attrPath(name: string, fallback: string): string {
    return (this.getAttribute(name) ?? fallback).trim().replace(/\/+$/, '');
  }

  private async loadLookups() {
    this.set({ loading: true, error: '' });
    const api = this.api();
    const [accountTypes, companyTypes, gstns, attributes] = await Promise.all([
      api.get<unknown>(this.attrPath('types-endpoint', '/api/islogin/account_type')).then(toItems<AccountTypeItem>).catch(() => [] as AccountTypeItem[]),
      api.get<unknown>(this.attrPath('company-types-endpoint', '/api/islogin/account_type_company')).then(toItems<CompanyGroupItem>).catch(() => [] as CompanyGroupItem[]),
      api.get<unknown>(this.attrPath('gstns-endpoint', '/api/islogin/gstn')).then(toItems<GstnItem>).catch(() => [] as GstnItem[]),
      api.get<unknown>(this.attrPath('attributes-endpoint', '/api/islogin/account_attribute')).then(toItems<AccountAttrItem>).catch(() => [] as AccountAttrItem[]),
    ]);

    const presetAttr = this.state.activePreset || this.getAttribute('preset') || '';
    const presetCfg = PRESETS.find((p) => p.key === presetAttr);
    let nextTypeId = this.state.account_type_id;
    let nextGroupId = this.state.account_type_company_id;
    let nextGroupDraft = this.state.newGroupName;

    if (presetCfg) {
      const matched = this.matchPresetIds(presetCfg, accountTypes, companyTypes);
      if (matched.typeId) nextTypeId = matched.typeId;
      if (matched.groupId) nextGroupId = matched.groupId;
      else if (!nextGroupDraft) nextGroupDraft = presetCfg.groupName;
    }

    this.set({
      accountTypes,
      companyTypes,
      gstns,
      attributes,
      activePreset: presetCfg ? presetCfg.key : this.state.activePreset,
      account_type_id: nextTypeId,
      account_type_company_id: nextGroupId,
      newGroupName: nextGroupDraft,
      loading: false,
    });
  }

  private matchPresetIds(
    preset: PresetConfig,
    accountTypes: AccountTypeItem[],
    companyTypes: CompanyGroupItem[],
  ): { typeId: string; groupId: string } {
    let typeId = '';
    for (const hint of preset.typeHints) {
      const found = accountTypes.find((t) => t.name?.trim().toLowerCase() === hint);
      if (found) {
        typeId = String(found.id);
        break;
      }
    }
    let groupId = '';
    for (const hint of preset.groupHints) {
      const found = companyTypes.find((g) => g.name?.trim().toLowerCase().includes(hint));
      if (found) {
        groupId = String(found.id);
        break;
      }
    }
    return { typeId, groupId };
  }

  private applyPreset(key: string) {
    const preset = PRESETS.find((p) => p.key === key);
    if (!preset) {
      this.set({ activePreset: '' });
      return;
    }
    const matched = this.matchPresetIds(preset, this.state.accountTypes, this.state.companyTypes);
    this.set({
      activePreset: preset.key,
      account_type_id: matched.typeId || this.state.account_type_id,
      account_type_company_id: matched.groupId,
      newGroupName: matched.groupId ? '' : preset.groupName,
      error: '',
    });
  }

  private failInline(err: unknown) {
    this.set({
      inlineBusy: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  private upsertById<T extends { id: number }>(list: T[], item: T): T[] {
    const idx = list.findIndex((x) => Number(x.id) === Number(item.id));
    if (idx >= 0) {
      const copy = [...list];
      copy[idx] = item;
      return copy;
    }
    return [...list, item];
  }

  private async saveGroup() {
    const name = this.state.newGroupName.trim();
    if (!name) {
      this.set({ error: 'Company group name is required.' });
      return;
    }
    this.set({ inlineBusy: true, error: '' });
    const payload: Record<string, unknown> = { name };
    if (this.state.newGroupParentId) {
      payload['account_type_company_id'] = Number(this.state.newGroupParentId);
    }
    const res = await this.api().post<unknown>(
      this.attrPath('company-types-endpoint', '/api/islogin/account_type_company'),
      payload,
    );
    const created = unwrapEntity<CompanyGroupItem>(res);
    const nextList = created?.id ? this.upsertById(this.state.companyTypes, created) : this.state.companyTypes;
    this.set({
      companyTypes: nextList,
      account_type_company_id: created?.id ? String(created.id) : this.state.account_type_company_id,
      inlinePanel: '',
      inlineBusy: false,
      newGroupName: '',
      newGroupParentId: '',
    });
  }

  private async saveGstn() {
    const gstn = this.state.newGstn.trim().toUpperCase();
    if (!GSTIN_RE.test(gstn)) {
      this.set({ error: 'GSTIN must be 15 characters (2-digit state code + 13 alphanumerics).' });
      return;
    }
    this.set({ inlineBusy: true, error: '' });
    const payload: Record<string, unknown> = {
      gstn,
      tradename: this.state.newGstnTrade.trim() || null,
      status: 'active',
    };
    const res = await this.api().post<unknown>(this.attrPath('gstns-endpoint', '/api/islogin/gstn'), payload);
    const created = unwrapEntity<GstnItem>(res);
    const nextList = created?.id ? this.upsertById(this.state.gstns, created) : this.state.gstns;
    this.set({
      gstns: nextList,
      gstn_id: created?.id ? String(created.id) : this.state.gstn_id,
      inlinePanel: '',
      inlineBusy: false,
      newGstn: '',
      newGstnTrade: '',
    });
  }

  private async saveAttr() {
    const typeId = Number(this.state.account_type_id);
    if (!typeId) {
      this.set({ error: 'Select an Account type first before adding an attribute.' });
      return;
    }
    const name = this.state.newAttrName.trim();
    if (!name) {
      this.set({ error: 'Attribute name is required.' });
      return;
    }
    this.set({ inlineBusy: true, error: '' });
    const res = await this.api().post<unknown>(
      this.attrPath('attributes-endpoint', '/api/islogin/account_attribute'),
      { name, account_type_id: typeId },
    );
    const created = unwrapEntity<AccountAttrItem>(res);
    const nextList = created?.id ? this.upsertById(this.state.attributes, created) : this.state.attributes;
    this.set({
      attributes: nextList,
      inlinePanel: '',
      inlineBusy: false,
      newAttrName: '',
    });
  }

  protected override actions = {
    selectPreset: (el: HTMLElement) => this.applyPreset(el.dataset['preset'] || ''),
    togglePanel: (el: HTMLElement) => {
      const panel = (el.dataset['panel'] || '') as InlinePanel;
      if (panel === 'attr' && !this.state.account_type_id) {
        this.set({ error: 'Select an Account type first to add attributes for it.' });
        return;
      }
      this.set({
        inlinePanel: this.state.inlinePanel === panel ? '' : panel,
        error: '',
      });
    },
    openSuggestedGroup: () => {
      const preset = PRESETS.find((p) => p.key === this.state.activePreset);
      this.set({
        inlinePanel: 'group',
        newGroupName: this.state.newGroupName || preset?.groupName || '',
        error: '',
      });
    },
    closePanel: () => this.set({ inlinePanel: '', error: '' }),
    saveGroup: () => this.saveGroup(),
    saveGstn: () => this.saveGstn(),
    saveAttr: () => this.saveAttr(),
    submit: () => this.submitForm(),
    cancel: () => this.emit('the-cancel', {}),
  };

  private async submitForm() {
    const trimmedName = this.state.name.trim();
    if (!trimmedName) {
      this.set({ error: 'Account name is required.', success: '' });
      return;
    }
    const typeId = Number(this.state.account_type_id);
    if (!typeId) {
      this.set({ error: 'Account type is required.', success: '' });
      return;
    }

    const activeAttrs = this.state.attributes.filter((a) => Number(a.account_type_id) === typeId);
    const filledAttrs = activeAttrs
      .map((a) => ({
        account_attribute_id: Number(a.id),
        name: (this.state.attrValues[a.id] ?? '').trim(),
      }))
      .filter((r) => r.name.length > 0);

    const payload: Record<string, any> = {
      name: trimmedName,
      account_type_id: typeId,
    };
    if (this.state.account_type_company_id) {
      payload['account_type_company_id'] = Number(this.state.account_type_company_id);
    }
    if (this.state.gstn_id) {
      payload['gstn_id'] = Number(this.state.gstn_id);
    }
    if (filledAttrs.length > 0) {
      payload['attributes'] = filledAttrs;
    }

    this.set({ busy: true, error: '', success: '' });
    const res = await this.api().post<unknown>(this.attrPath('endpoint', '/api/islogin/account'), payload);
    const account = unwrapEntity(res);

    this.set({
      name: '',
      gstn_id: '',
      attrValues: {},
      busy: false,
      success: `Saved account "${trimmedName}".`,
    });

    this.emit('the-account-saved', { account, payload });
  }

  protected override styles(): string {
    return `
      .form-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .actions-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding-top: 4px; }
    `;
  }

  protected view(): string {
    const activePreset = PRESETS.find((p) => p.key === this.state.activePreset);
    const defaultHeading = activePreset?.key === 'supplier' ? 'Add Supplier / Vendor' : 'Add Account';
    const heading = this.getAttribute('heading') || defaultHeading;
    const selectedType = this.state.accountTypes.find((t) => String(t.id) === this.state.account_type_id);
    const typeMeta = selectedType ? TYPE_LABELS[selectedType.name] : undefined;
    const groupOpts = buildTreeOptions(this.state.companyTypes, 'account_type_company_id');
    const selectedTypeId = Number(this.state.account_type_id || 0);
    const filteredAttrs = selectedTypeId > 0
      ? this.state.attributes.filter((a) => Number(a.account_type_id) === selectedTypeId)
      : [];
    const presetGroupMissing = Boolean(
      activePreset &&
        !activePreset.groupHints.some((hint) =>
          this.state.companyTypes.some((g) => g.name?.trim().toLowerCase().includes(hint)),
        ),
    );

    return `
      <form class="card stack" part="card" novalidate>
        <div class="form-header" part="header">
          <div>
            <h3>${esc(heading)}</h3>
            <div class="muted">Create a ledger account (Supplier, Customer, Bank, Expense, Asset) and any missing prerequisites inline.</div>
          </div>
          ${this.state.loading ? '<span class="chip" part="chip">Loading…</span>' : ''}
        </div>

        ${this.errorView()}
        ${this.state.success ? `<div class="notice ok" part="notice">${esc(this.state.success)}</div>` : ''}

        <div class="stack">
          <div class="section-head">Quick Role Preset</div>
          <div class="preset-row">
            ${PRESETS.map(
              (p) => `
              <button
                type="button"
                class="preset-btn${p.key === this.state.activePreset ? ' active' : ''}"
                part="button"
                data-action="selectPreset"
                data-preset="${p.key}"
              >${esc(p.label)}</button>`,
            ).join('')}
          </div>
        </div>

        <div class="field-grid">
          <label class="field-wide" part="field">
            <span>${esc(activePreset?.key === 'supplier' ? 'Supplier / Account name *' : 'Account name *')}</span>
            <input
              type="text"
              part="input"
              required
              data-model="name"
              value="${esc(this.state.name)}"
              placeholder="${esc(activePreset?.placeholder || 'e.g. Apex Supplies, HDFC Bank, Office Rent')}"
            />
          </label>

          <div class="field-col" part="field">
            <div class="field-head">
              <span>Account type *</span>
            </div>
            <select part="select" required data-model="account_type_id">
              <option value=""${this.state.account_type_id === '' ? ' selected' : ''}>Select account type…</option>
              ${this.state.accountTypes
                .map((t) => {
                  const lbl = TYPE_LABELS[t.name]?.short || t.name;
                  return `<option value="${esc(t.id)}"${String(t.id) === this.state.account_type_id ? ' selected' : ''}>${esc(lbl)}</option>`;
                })
                .join('')}
            </select>
            ${typeMeta ? `<span class="hint" part="hint">${esc(typeMeta.help)}</span>` : ''}
            ${
              !this.state.loading && this.state.accountTypes.length === 0
                ? `<div class="empty-prereq">No account types configured on server yet.</div>`
                : ''
            }
          </div>

          <div class="field-col" part="field">
            <div class="field-head">
              <span>Company group</span>
              <button type="button" class="mini-btn" part="button" data-action="togglePanel" data-panel="group">
                ${this.state.inlinePanel === 'group' ? 'Close' : '+ Add Group'}
              </button>
            </div>
            <select part="select" data-model="account_type_company_id">
              <option value=""${this.state.account_type_company_id === '' ? ' selected' : ''}>None (optional)</option>
              ${groupOpts
                .map(
                  (opt) =>
                    `<option value="${esc(opt.value)}"${opt.value === this.state.account_type_company_id ? ' selected' : ''}>${esc(opt.label)}</option>`,
                )
                .join('')}
            </select>
            ${
              this.state.inlinePanel !== 'group' && (this.state.companyTypes.length === 0 || presetGroupMissing)
                ? `<div class="empty-prereq">
                    <span>${
                      this.state.companyTypes.length === 0
                        ? 'No company groups yet — add one first'
                        : `Recommended group "${esc(activePreset?.groupName)}" is missing`
                    }</span>
                    <button type="button" class="mini-btn" data-action="openSuggestedGroup">
                      Add ${esc(activePreset?.groupName || 'Group')}
                    </button>
                  </div>`
                : ''
            }
            ${
              this.state.inlinePanel === 'group'
                ? `<div class="inline-add stack">
                    <label part="field">
                      <span>New group name *</span>
                      <input
                        type="text"
                        part="input"
                        data-model="newGroupName"
                        data-inline-kind="group"
                        value="${esc(this.state.newGroupName)}"
                        placeholder="e.g. Sundry Creditors"
                      />
                    </label>
                    <label part="field">
                      <span>Parent group (optional)</span>
                      <select part="select" data-model="newGroupParentId">
                        <option value=""${this.state.newGroupParentId === '' ? ' selected' : ''}>None (top level)</option>
                        ${groupOpts
                          .map(
                            (opt) =>
                              `<option value="${esc(opt.value)}"${opt.value === this.state.newGroupParentId ? ' selected' : ''}>${esc(opt.label)}</option>`,
                          )
                          .join('')}
                      </select>
                    </label>
                    <div class="row">
                      <button type="button" class="primary" part="button-primary" data-action="saveGroup" ${this.state.inlineBusy ? 'disabled' : ''}>
                        ${this.state.inlineBusy ? 'Saving…' : 'Save Group'}
                      </button>
                      <button type="button" part="button" data-action="closePanel" ${this.state.inlineBusy ? 'disabled' : ''}>Cancel</button>
                    </div>
                  </div>`
                : ''
            }
          </div>

          <div class="field-col field-wide" part="field">
            <div class="field-head">
              <span>GSTN / Tax registration</span>
              <button type="button" class="mini-btn" part="button" data-action="togglePanel" data-panel="gstn">
                ${this.state.inlinePanel === 'gstn' ? 'Close' : '+ Add GSTN'}
              </button>
            </div>
            <select part="select" data-model="gstn_id">
              <option value=""${this.state.gstn_id === '' ? ' selected' : ''}>None (optional)</option>
              ${this.state.gstns
                .map((g) => {
                  const label = g.tradename ? `${g.gstn} — ${g.tradename}` : g.gstn;
                  return `<option value="${esc(g.id)}"${String(g.id) === this.state.gstn_id ? ' selected' : ''}>${esc(label)}</option>`;
                })
                .join('')}
            </select>
            ${
              this.state.inlinePanel !== 'gstn' && this.state.gstns.length === 0
                ? `<div class="empty-prereq">
                    <span>No GSTNs yet — add one first if this party is GST-registered.</span>
                    <button type="button" class="mini-btn" data-action="togglePanel" data-panel="gstn">Add GSTN</button>
                  </div>`
                : ''
            }
            ${
              this.state.inlinePanel === 'gstn'
                ? `<div class="inline-add stack">
                    <div class="field-grid">
                      <label part="field">
                        <span>15-char GSTIN *</span>
                        <input
                          type="text"
                          part="input"
                          data-model="newGstn"
                          data-inline-kind="gstn"
                          value="${esc(this.state.newGstn)}"
                          placeholder="e.g. 27ABCDE1234F1Z5"
                        />
                      </label>
                      <label part="field">
                        <span>Trade name (optional)</span>
                        <input
                          type="text"
                          part="input"
                          data-model="newGstnTrade"
                          data-inline-kind="gstn"
                          value="${esc(this.state.newGstnTrade)}"
                          placeholder="e.g. Apex Hardware Pvt Ltd"
                        />
                      </label>
                    </div>
                    <div class="row">
                      <button type="button" class="primary" part="button-primary" data-action="saveGstn" ${this.state.inlineBusy ? 'disabled' : ''}>
                        ${this.state.inlineBusy ? 'Saving…' : 'Save GSTN'}
                      </button>
                      <button type="button" part="button" data-action="closePanel" ${this.state.inlineBusy ? 'disabled' : ''}>Cancel</button>
                    </div>
                  </div>`
                : ''
            }
          </div>
        </div>

        <div class="soft stack">
          <div class="field-head">
            <span class="section-head">Account Attributes (Phone, Email, Payment Terms, IFSC…)</span>
            <button type="button" class="mini-btn" part="button" data-action="togglePanel" data-panel="attr">
              ${this.state.inlinePanel === 'attr' ? 'Close' : '+ Add Attribute'}
            </button>
          </div>
          ${
            !selectedTypeId
              ? `<div class="muted">Select an Account type first to view or add custom fields for it.</div>`
              : filteredAttrs.length === 0
                ? `<div class="empty-prereq">
                    <span>No attributes for this account type yet — add fields like Phone, Email, Address, or Payment Terms first.</span>
                    <button type="button" class="mini-btn" data-action="togglePanel" data-panel="attr">Add Attribute</button>
                  </div>`
                : `<div class="field-grid">
                    ${filteredAttrs
                      .map(
                        (a) => `
                      <label part="field">
                        <span>${esc(a.name)}</span>
                        <input
                          type="text"
                          part="input"
                          data-attr-id="${esc(a.id)}"
                          value="${esc(this.state.attrValues[a.id] || '')}"
                          placeholder="Enter ${esc(a.name)}"
                        />
                      </label>`,
                      )
                      .join('')}
                  </div>`
          }
          ${
            this.state.inlinePanel === 'attr'
              ? `<div class="inline-add stack">
                  <label part="field">
                    <span>New attribute name *</span>
                    <input
                      type="text"
                      part="input"
                      data-model="newAttrName"
                      data-inline-kind="attr"
                      value="${esc(this.state.newAttrName)}"
                      placeholder="e.g. Phone, Payment Terms, IFSC Code"
                    />
                  </label>
                  <div class="row">
                    <button type="button" class="primary" part="button-primary" data-action="saveAttr" ${this.state.inlineBusy ? 'disabled' : ''}>
                      ${this.state.inlineBusy ? 'Saving…' : 'Save Attribute'}
                    </button>
                    <button type="button" part="button" data-action="closePanel" ${this.state.inlineBusy ? 'disabled' : ''}>Cancel</button>
                  </div>
                </div>`
              : ''
          }
        </div>

        <div class="actions-row">
          <button type="submit" class="primary" part="button-primary" data-action="submit" ${this.state.busy ? 'disabled' : ''}>
            ${this.state.busy ? 'Saving…' : activePreset?.key === 'supplier' ? 'Save Supplier' : 'Save Account'}
          </button>
          <button type="button" part="button" data-action="cancel" ${this.state.busy ? 'disabled' : ''}>
            Cancel
          </button>
        </div>
      </form>
    `;
  }
}

define('the-account-form', TheAccountForm);
