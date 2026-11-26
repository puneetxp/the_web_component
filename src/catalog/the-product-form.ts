import { define, esc, TheElement } from '../core/the-element';
import { buildCategoryTreeOptions, CategoryNode, toItems, unwrapEntity } from './helpers';

/**
 * <the-product-form
 *   api="https://host"
 *   endpoint="/api/islogin/product"
 *   categories-endpoint="/api/islogin/category"
 *   brands-endpoint="/api/islogin/brand"
 *   units-endpoint="/api/islogin/unit"
 *   ai-endpoint="/api/islogin/ai/product-lookup"
 *   stock-endpoint="/api/islogin/book/1/stock"
 *   accounts-endpoint="/api/islogin/book/1/account"
 * />
 *
 * Framework-free product creation form with optional AI autofill and optional opening stock +
 * marketplace publishing, styled purely via --the-* CSS variables and ::part() selectors.
 *
 * Events:
 *   the-product-saved  { product, payload }
 *   the-cancel         {}
 */

interface RefItem {
  id: number;
  name: string;
  account_type_id?: number;
}

interface State {
  categories: CategoryNode[];
  brands: RefItem[];
  units: RefItem[];
  accounts: RefItem[];
  /** Supplier (creditor) ledgers of the book, for stock bought on credit. */
  suppliers: RefItem[];
  aiQuery: string;
  aiBusy: boolean;
  aiNotice: string;
  name: string;
  category_id: string;
  brand_id: string;
  unit_id: string;
  head: string;
  short_description: string;
  description: string;
  add_to_stock: boolean;
  account_id: string;
  opening_qty: string;
  unit_cost: string;
  paid_by: string;
  supplier_account_id: string;
  new_supplier: string;
  low_stock: string;
  public_price: string;
  publish_online: boolean;
  loading: boolean;
  busy: boolean;
  error: string;
  success: string;
}

export class TheProductForm extends TheElement<State> {
  protected state: State = {
    categories: [],
    brands: [],
    units: [],
    accounts: [],
    suppliers: [],
    aiQuery: '',
    aiBusy: false,
    aiNotice: '',
    name: '',
    category_id: '',
    brand_id: '',
    unit_id: '',
    head: '',
    short_description: '',
    description: '',
    add_to_stock: true,
    account_id: '',
    opening_qty: '10',
    unit_cost: '',
    paid_by: 'opening',
    supplier_account_id: '',
    new_supplier: '',
    low_stock: '3',
    public_price: '',
    publish_online: true,
    loading: false,
    busy: false,
    error: '',
    success: '',
  };

  static get observedAttributes() {
    return [
      'endpoint',
      'categories-endpoint',
      'brands-endpoint',
      'units-endpoint',
      'ai-endpoint',
      'stock-endpoint',
      'accounts-endpoint',
      'heading',
    ];
  }

  constructor() {
    super();
    this.root.addEventListener('change', (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.dataset?.['model'] === 'add_to_stock') {
        this.render();
      }
    });
    this.root.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.saveProduct().catch((err) => this.fail(err));
    });
  }

  attributeChangedCallback(attr: string, oldVal: string | null, newVal: string | null) {
    if (!this.isConnected || oldVal === newVal) return;
    if (
      attr === 'categories-endpoint' ||
      attr === 'brands-endpoint' ||
      attr === 'units-endpoint' ||
      attr === 'accounts-endpoint'
    ) {
      void this.loadLookups().catch((err) => this.fail(err));
    } else {
      this.render();
    }
  }

  protected override async init() {
    await this.loadLookups();
  }

  private attrPath(name: string, fallback: string): string {
    return (this.getAttribute(name) ?? fallback).trim().replace(/\/+$/, '');
  }

  private async loadLookups() {
    this.set({ loading: true, error: '' });
    const api = this.api();
    const accountsEp = this.attrPath('accounts-endpoint', '');
    const [categories, brands, units, accounts] = await Promise.all([
      api.get<unknown>(this.attrPath('categories-endpoint', '/api/islogin/category')).then(toItems<CategoryNode>).catch(() => [] as CategoryNode[]),
      api.get<unknown>(this.attrPath('brands-endpoint', '/api/islogin/brand')).then(toItems<RefItem>).catch(() => [] as RefItem[]),
      api.get<unknown>(this.attrPath('units-endpoint', '/api/islogin/unit')).then(toItems<RefItem>).catch(() => [] as RefItem[]),
      accountsEp
        ? api.get<unknown>(accountsEp).then(toItems<RefItem>).catch(() => [] as RefItem[])
        : Promise.resolve([] as RefItem[]),
    ]);

    const pcs = units.find((u) => u.name?.toLowerCase().includes('pcs'));
    const defaultUnitId = this.state.unit_id || (pcs ? String(pcs.id) : units[0]?.id ? String(units[0].id) : '');
    const stockAccounts = accounts.filter(
      (a) =>
        Number(a.account_type_id) === 6 ||
        a.name?.toLowerCase().includes('stock') ||
        a.name?.toLowerCase().includes('inventory'),
    );
    const filteredAccounts = stockAccounts.length > 0 ? stockAccounts : accounts;
    const SYSTEM = new Set(['cash', 'bank', 'debtors', 'creditors', 'gst output', 'gst input', 'opening balance equity']);
    const suppliers = accounts.filter(
      (a) => Number(a.account_type_id) === 5 && !SYSTEM.has(String(a.name || '').trim().toLowerCase()),
    );
    const defaultAccId =
      this.state.account_id || (filteredAccounts[0]?.id ? String(filteredAccounts[0].id) : '');

    this.set({
      categories,
      brands,
      units,
      accounts: filteredAccounts,
      suppliers,
      unit_id: defaultUnitId,
      account_id: defaultAccId,
      loading: false,
    });
  }

  protected override actions = {
    runAi: () => this.runAiLookup(),
    save: () => this.saveProduct(),
    cancel: () => this.emit('the-cancel', {}),
  };

  private findMatchId(list: RefItem[], rawName: unknown): string {
    if (typeof rawName !== 'string' || !rawName.trim()) return '';
    const needle = rawName.trim().toLowerCase();
    const exact = list.find((item) => item.name?.toLowerCase() === needle);
    if (exact) return String(exact.id);
    const partial = list.find(
      (item) => item.name?.toLowerCase().includes(needle) || needle.includes(item.name?.toLowerCase() || ''),
    );
    return partial ? String(partial.id) : '';
  }

  private async runAiLookup() {
    const aiEndpoint = this.attrPath('ai-endpoint', '');
    if (!aiEndpoint) return;
    const query = this.state.aiQuery.trim() || this.state.name.trim();
    if (!query) {
      this.set({ error: 'Enter a product title or query for AI autofill.', aiNotice: '' });
      return;
    }

    this.set({ aiBusy: true, error: '', aiNotice: '' });
    try {
      const res = await this.api().post<Record<string, any>>(aiEndpoint, { query, type: 'product' });
      const d = (res?.['data'] && typeof res['data'] === 'object' ? res['data'] : res) as Record<string, any>;
      if (!d || res?.['ok'] === false) {
        throw new Error(res?.['error'] || 'AI lookup could not find matching product specs.');
      }

      const catMatch = this.findMatchId(this.state.categories, d['category_name']);
      const brandMatch = this.findMatchId(this.state.brands, d['brand_name']);
      const unitMatch = this.findMatchId(this.state.units, d['unit_name']);
      const source = res?.['source'];
      const aiNotice =
        source === 'none'
          ? 'Nothing found online. Fill in the details yourself.'
          : `Autofilled${source ? ` from ${source}` : ''}. Review fields before saving.`;

      this.set({
        name: typeof d['name'] === 'string' && d['name'] ? d['name'] : query,
        head: typeof d['head'] === 'string' ? d['head'] : this.state.head,
        short_description:
          typeof d['short_description'] === 'string' ? d['short_description'] : this.state.short_description,
        description: typeof d['description'] === 'string' ? d['description'] : this.state.description,
        public_price: d['estimated_price'] != null ? String(d['estimated_price']) : this.state.public_price,
        category_id: catMatch || this.state.category_id,
        brand_id: brandMatch || this.state.brand_id,
        unit_id: unitMatch || this.state.unit_id,
        aiBusy: false,
        aiNotice,
      });
    } catch (err) {
      this.set({ aiBusy: false, error: err instanceof Error ? err.message : String(err) });
    }
  }

  private async saveProduct() {
    const trimmedName = this.state.name.trim();
    if (!trimmedName) {
      this.set({ error: 'Product name is required.', success: '' });
      return;
    }
    const unitNum = Number(this.state.unit_id);
    if (!unitNum) {
      this.set({ error: 'Unit of measurement is required.', success: '' });
      return;
    }

    const payload: Record<string, any> = {
      name: trimmedName,
      unit_id: unitNum,
    };
    if (this.state.category_id) payload['category_id'] = Number(this.state.category_id);
    if (this.state.brand_id) payload['brand_id'] = Number(this.state.brand_id);
    if (this.state.head.trim()) payload['head'] = this.state.head.trim();
    if (this.state.short_description.trim()) payload['short_description'] = this.state.short_description.trim();
    if (this.state.description.trim()) payload['description'] = this.state.description.trim();

    const api = this.api();
    const qtyIn = Number(this.state.opening_qty) || 0;
    const costIn = Number(this.state.unit_cost) || 0;
    let supplierId = Number(this.state.supplier_account_id) || 0;
    const onCredit = this.state.add_to_stock && qtyIn > 0 && costIn > 0 && this.state.paid_by === 'credit';
    if (onCredit && !supplierId) {
      const newName = this.state.new_supplier.trim();
      const accountsEp = this.attrPath('accounts-endpoint', '');
      if (!newName || !accountsEp) {
        this.set({ error: 'Select the supplier you bought this stock from on credit, or type a new supplier name.', success: '' });
        return;
      }
      const created = unwrapEntity<Record<string, any>>(
        await api.post<unknown>(accountsEp, { name: newName, account_type_id: 5 }),
      );
      supplierId = Number(created?.['id']) || 0;
      if (!supplierId) {
        this.set({ error: 'Could not create the supplier account.', success: '' });
        return;
      }
    }

    this.set({ busy: true, error: '', success: '' });
    const res = await api.post<unknown>(this.attrPath('endpoint', '/api/islogin/product'), payload);
    const product = unwrapEntity<Record<string, any>>(res);

    const stockEndpoint = this.attrPath('stock-endpoint', '');
    if (stockEndpoint && this.state.add_to_stock && product?.['id']) {
      const stockPayload: Record<string, any> = {
        product_id: Number(product['id']),
        unit_id: unitNum,
        low_stock: Number(this.state.low_stock) || 3,
        publish: this.state.publish_online ? 1 : 0,
        public_price: this.state.public_price ? Number(this.state.public_price) : null,
      };
      if (this.state.account_id) stockPayload['account_id'] = Number(this.state.account_id);
      const qty = Number(this.state.opening_qty) || 0;
      if (qty > 0) {
        stockPayload['opening_qty'] = qty;
        const cost = Number(this.state.unit_cost) || 0;
        if (cost > 0) {
          stockPayload['unit_cost'] = cost;
          if (this.state.paid_by && this.state.paid_by !== 'opening') stockPayload['paid_by'] = this.state.paid_by;
          if (onCredit && supplierId) stockPayload['contra_account_id'] = supplierId;
        }
      }
      await api.post<unknown>(stockEndpoint, stockPayload);
    }

    this.set({
      name: '',
      head: '',
      short_description: '',
      description: '',
      unit_cost: '',
      new_supplier: '',
      public_price: '',
      aiQuery: '',
      aiNotice: '',
      busy: false,
      success: `Saved product "${trimmedName}".`,
    });

    this.emit('the-product-saved', { product, payload });
  }

  protected override styles(): string {
    return `
      .form-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .ai-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
      .ai-row input { flex: 1; min-width: 180px; }
      .actions-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding-top: 4px; }
    `;
  }

  protected view(): string {
    const heading = this.getAttribute('heading') || 'Add Product';
    const aiEndpoint = this.attrPath('ai-endpoint', '');
    const stockEndpoint = this.attrPath('stock-endpoint', '');
    const catOpts = buildCategoryTreeOptions(this.state.categories);

    return `
      <form class="card stack" part="card" novalidate>
        <div class="form-header" part="header">
          <div>
            <h3>${esc(heading)}</h3>
            <div class="muted">Create a catalog product with category, brand, unit, and optional stock setup.</div>
          </div>
          ${this.state.loading ? '<span class="chip" part="chip">Loading…</span>' : ''}
        </div>

        ${this.errorView()}
        ${this.state.success ? `<div class="notice ok" part="notice">${esc(this.state.success)}</div>` : ''}

        ${
          aiEndpoint
            ? `<div class="soft stack">
                <div class="section-head">AI Search & Autofill</div>
                <div class="ai-row">
                  <input
                    type="text"
                    part="input"
                    data-model="aiQuery"
                    value="${esc(this.state.aiQuery)}"
                    placeholder="e.g. Sony WH-1000XM5, Wireless Mouse…"
                  />
                  <button type="button" part="button" data-action="runAi" ${this.state.aiBusy ? 'disabled' : ''}>
                    ${this.state.aiBusy ? 'Searching…' : 'AI Autofill'}
                  </button>
                </div>
                ${this.state.aiNotice ? `<div class="notice info" part="notice">${esc(this.state.aiNotice)}</div>` : ''}
              </div>`
            : ''
        }

        <div class="field-grid">
          <label part="field">
            <span>Product name *</span>
            <input
              type="text"
              part="input"
              required
              data-model="name"
              value="${esc(this.state.name)}"
              placeholder="e.g. Wireless Ergonomic Mouse"
            />
          </label>

          <label part="field">
            <span>Unit of measurement *</span>
            <select part="select" required data-model="unit_id">
              <option value=""${this.state.unit_id === '' ? ' selected' : ''}>Select unit…</option>
              ${this.state.units
                .map(
                  (u) =>
                    `<option value="${esc(u.id)}"${String(u.id) === this.state.unit_id ? ' selected' : ''}>${esc(u.name)}</option>`,
                )
                .join('')}
            </select>
          </label>

          <label part="field">
            <span>Category</span>
            <select part="select" data-model="category_id">
              <option value=""${this.state.category_id === '' ? ' selected' : ''}>Select a category…</option>
              ${catOpts
                .map(
                  (opt) =>
                    `<option value="${esc(opt.value)}"${opt.value === this.state.category_id ? ' selected' : ''}>${esc(opt.label)}</option>`,
                )
                .join('')}
            </select>
          </label>

          <label part="field">
            <span>Brand</span>
            <select part="select" data-model="brand_id">
              <option value=""${this.state.brand_id === '' ? ' selected' : ''}>Select a brand (optional)…</option>
              ${this.state.brands
                .map(
                  (b) =>
                    `<option value="${esc(b.id)}"${String(b.id) === this.state.brand_id ? ' selected' : ''}>${esc(b.name)}</option>`,
                )
                .join('')}
            </select>
          </label>

          <label class="field-wide" part="field">
            <span>Tagline / Short head</span>
            <input
              type="text"
              part="input"
              data-model="head"
              value="${esc(this.state.head)}"
              placeholder="One-line product summary"
            />
          </label>

          <label class="field-wide" part="field">
            <span>Short description</span>
            <textarea
              part="textarea"
              data-model="short_description"
              placeholder="Quick highlights for listings and invoices"
            >${esc(this.state.short_description)}</textarea>
          </label>

          <label class="field-wide" part="field">
            <span>Detailed description</span>
            <textarea
              part="textarea"
              data-model="description"
              placeholder="Technical specifications, warranty, and included items"
            >${esc(this.state.description)}</textarea>
          </label>
        </div>

        ${
          stockEndpoint
            ? `<div class="soft stack">
                <div class="section-head">Inventory & Publishing</div>
                <label class="checkbox-row">
                  <input type="checkbox" data-model="add_to_stock"${this.state.add_to_stock ? ' checked' : ''} />
                  <span>Add opening stock to active inventory</span>
                </label>
                ${
                  this.state.add_to_stock
                    ? `<div class="field-grid">
                        ${
                          this.state.accounts.length > 0
                            ? `<label part="field">
                                <span>Inventory account</span>
                                <select part="select" data-model="account_id">
                                  ${this.state.accounts
                                    .map(
                                      (a) =>
                                        `<option value="${esc(a.id)}"${String(a.id) === this.state.account_id ? ' selected' : ''}>${esc(a.name)}</option>`,
                                    )
                                    .join('')}
                                </select>
                              </label>`
                            : ''
                        }
                        <label part="field">
                          <span>Opening quantity</span>
                          <input type="number" min="0" step="1" part="input" data-model="opening_qty" value="${esc(this.state.opening_qty)}" />
                        </label>
                        <label part="field">
                          <span>Unit cost (₹)</span>
                          <input type="number" min="0" step="0.01" part="input" data-model="unit_cost" value="${esc(this.state.unit_cost)}" placeholder="Purchase cost per unit" />
                        </label>
                        <label part="field">
                          <span>This stock is</span>
                          <select part="select" data-model="paid_by">
                            <option value="opening"${this.state.paid_by === 'opening' ? ' selected' : ''}>Already owned (opening stock)</option>
                            <option value="cash"${this.state.paid_by === 'cash' ? ' selected' : ''}>Bought, paid Cash</option>
                            <option value="bank"${this.state.paid_by === 'bank' ? ' selected' : ''}>Bought, paid Bank / UPI</option>
                            <option value="credit"${this.state.paid_by === 'credit' ? ' selected' : ''}>Bought on credit from supplier</option>
                          </select>
                        </label>
                        <label part="field">
                          <span>Supplier (required when bought on credit)</span>
                          <select part="select" data-model="supplier_account_id">
                            <option value="">— New supplier (type below) —</option>
                            ${this.state.suppliers
                              .map(
                                (a) =>
                                  `<option value="${esc(a.id)}"${String(a.id) === this.state.supplier_account_id ? ' selected' : ''}>${esc(a.name)}</option>`,
                              )
                              .join('')}
                          </select>
                          <input type="text" part="input" data-model="new_supplier" value="${esc(this.state.new_supplier)}" placeholder="New supplier name — created as its own account" />
                        </label>
                        <label part="field">
                          <span>Selling / Marketplace price</span>
                          <input type="number" min="0" step="0.01" part="input" data-model="public_price" value="${esc(this.state.public_price)}" placeholder="e.g. 2999" />
                        </label>
                        <label part="field">
                          <span>Low stock alert</span>
                          <input type="number" min="0" step="1" part="input" data-model="low_stock" value="${esc(this.state.low_stock)}" />
                        </label>
                        <label class="checkbox-row field-wide">
                          <input type="checkbox" data-model="publish_online"${this.state.publish_online ? ' checked' : ''} />
                          <span>Publish to online storefront when approved</span>
                        </label>
                      </div>`
                    : ''
                }
              </div>`
            : ''
        }

        <div class="actions-row">
          <button type="submit" class="primary" part="button-primary" data-action="save" ${this.state.busy ? 'disabled' : ''}>
            ${this.state.busy ? 'Saving…' : 'Save Product'}
          </button>
          <button type="button" part="button" data-action="cancel" ${this.state.busy ? 'disabled' : ''}>
            Cancel
          </button>
        </div>
      </form>
    `;
  }
}

define('the-product-form', TheProductForm);
