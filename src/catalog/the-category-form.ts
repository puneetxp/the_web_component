import { define, esc, TheElement } from '../core/the-element';
import { buildCategoryTreeOptions, CategoryNode, mergeChips, slugify, toItems, unwrapEntity } from './helpers';

/**
 * <the-category-form api="https://host" endpoint="/api/islogin/category" heading="Add Category">
 *
 * Framework-free category create/edit web component styled entirely via --the-* CSS custom
 * properties and ::part() selectors.
 *
 * Attributes:
 *   endpoint     API path for category CRUD (default: /api/islogin/category)
 *   heading      Card title (default: "Add Category", or "Edit Category" when category-id is set)
 *   category-id  Optional existing category ID to edit
 *   show-specs   Set to "false" to hide asset/consumable/spec chip inputs on create
 *
 * Events:
 *   the-category-saved  { category, payload }
 *   the-cancel          {}
 */

type ChipListKey = 'category_assets' | 'consumables' | 'category_products';
type DraftKey = 'draftAssets' | 'draftConsumables' | 'draftSpecs';

interface ChipGroupConfig {
  listKey: ChipListKey;
  draftKey: DraftKey;
  label: string;
  placeholder: string;
  hint: string;
}

const CHIP_GROUPS: readonly ChipGroupConfig[] = [
  {
    listKey: 'category_assets',
    draftKey: 'draftAssets',
    label: 'Asset fields',
    placeholder: 'e.g. Serial number, Warranty',
    hint: 'Fields tracked for fixed assets in this category (Enter or comma to add).',
  },
  {
    listKey: 'consumables',
    draftKey: 'draftConsumables',
    label: 'Consumables',
    placeholder: 'e.g. Toner, Paper',
    hint: 'Consumables used by items in this category.',
  },
  {
    listKey: 'category_products',
    draftKey: 'draftSpecs',
    label: 'Product specs',
    placeholder: 'e.g. RAM, Storage, Screen size',
    hint: 'Specification fields products in this category fill in.',
  },
];

interface State {
  categories: CategoryNode[];
  name: string;
  category_id: string;
  slug: string;
  category_assets: string[];
  consumables: string[];
  category_products: string[];
  draftAssets: string;
  draftConsumables: string;
  draftSpecs: string;
  loading: boolean;
  busy: boolean;
  error: string;
  success: string;
}

export class TheCategoryForm extends TheElement<State> {
  protected state: State = {
    categories: [],
    name: '',
    category_id: '',
    slug: '',
    category_assets: [],
    consumables: [],
    category_products: [],
    draftAssets: '',
    draftConsumables: '',
    draftSpecs: '',
    loading: false,
    busy: false,
    error: '',
    success: '',
  };

  static get observedAttributes() {
    return ['endpoint', 'heading', 'category-id', 'show-specs'];
  }

  constructor() {
    super();
    this.root.addEventListener('keydown', (ev) => {
      const e = ev as KeyboardEvent;
      const target = e.target as HTMLInputElement | null;
      const listKey = target?.dataset?.['chipList'] as ChipListKey | undefined;
      if (!target || !listKey) return;
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        this.addChipFromList(listKey, true);
      } else if (e.key === 'Backspace' && !target.value && this.state[listKey].length > 0) {
        e.preventDefault();
        this.removeChipAt(listKey, this.state[listKey].length - 1, true);
      }
    });
    this.root.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submitForm().catch((err) => this.fail(err));
    });
  }

  attributeChangedCallback(attr: string, oldVal: string | null, newVal: string | null) {
    if (!this.isConnected || oldVal === newVal) return;
    if (attr === 'endpoint' || attr === 'category-id') {
      void this.load().catch((err) => this.fail(err));
    } else {
      this.render();
    }
  }

  protected override async init() {
    await this.load();
  }

  private endpoint(): string {
    return (this.getAttribute('endpoint') || '/api/islogin/category').replace(/\/+$/, '');
  }

  private editId(): number {
    const id = Number(this.getAttribute('category-id') || 0);
    return Number.isInteger(id) && id > 0 ? id : 0;
  }

  private showSpecs(): boolean {
    return this.getAttribute('show-specs') !== 'false';
  }

  private async load() {
    const editId = this.editId();
    this.set({ loading: true, error: '' });
    const api = this.api();
    const categories = await api.get<unknown>(this.endpoint()).then(toItems<CategoryNode>).catch(() => [] as CategoryNode[]);
    let patch: Partial<State> = { categories, loading: false };
    if (editId > 0) {
      const raw = await api.get<unknown>(`${this.endpoint()}/${editId}`);
      const row = unwrapEntity<CategoryNode>(raw);
      patch = {
        ...patch,
        name: row.name || '',
        slug: row.slug || '',
        category_id: row.category_id ? String(row.category_id) : '',
      };
    }
    this.set(patch);
  }

  protected override actions = {
    submit: () => this.submitForm(),
    cancel: () => this.emit('the-cancel', {}),
    addChip: (el: HTMLElement) => {
      const listKey = el.dataset['list'] as ChipListKey | undefined;
      if (listKey) this.addChipFromList(listKey, true);
    },
    removeChip: (el: HTMLElement) => {
      const listKey = el.dataset['list'] as ChipListKey | undefined;
      const idx = Number(el.dataset['index']);
      if (listKey && !Number.isNaN(idx)) this.removeChipAt(listKey, idx, true);
    },
    focusChipInput: (el: HTMLElement) => {
      const listKey = el.dataset['list'];
      if (listKey) {
        this.root.querySelector<HTMLInputElement>(`input[data-chip-list="${listKey}"]`)?.focus();
      }
    },
  };

  private draftKeyFor(listKey: ChipListKey): DraftKey {
    return CHIP_GROUPS.find((g) => g.listKey === listKey)!.draftKey;
  }

  private addChipFromList(listKey: ChipListKey, refocus: boolean) {
    const draftKey = this.draftKeyFor(listKey);
    const draftVal = this.state[draftKey];
    const next = mergeChips(this.state[listKey], draftVal);
    if (next.length === this.state[listKey].length && !draftVal.trim()) return;
    this.set({ [listKey]: next, [draftKey]: '' } as Partial<State>);
    if (refocus) {
      this.root.querySelector<HTMLInputElement>(`input[data-chip-list="${listKey}"]`)?.focus();
    }
  }

  private removeChipAt(listKey: ChipListKey, index: number, refocus: boolean) {
    if (index < 0 || index >= this.state[listKey].length) return;
    this.set({ [listKey]: this.state[listKey].filter((_, i) => i !== index) } as Partial<State>);
    if (refocus) {
      this.root.querySelector<HTMLInputElement>(`input[data-chip-list="${listKey}"]`)?.focus();
    }
  }

  private async submitForm() {
    const trimmedName = this.state.name.trim();
    if (!trimmedName) {
      this.set({ error: 'Category name is required.', success: '' });
      return;
    }

    const editId = this.editId();
    const includeSpecs = editId === 0 && this.showSpecs();
    const assets = includeSpecs ? mergeChips(this.state.category_assets, this.state.draftAssets) : [];
    const consumables = includeSpecs ? mergeChips(this.state.consumables, this.state.draftConsumables) : [];
    const specs = includeSpecs ? mergeChips(this.state.category_products, this.state.draftSpecs) : [];

    const payload: Record<string, any> = {
      name: trimmedName,
      slug: this.state.slug.trim() || slugify(trimmedName),
    };
    if (this.state.category_id) {
      payload['category_id'] = Number(this.state.category_id);
    } else if (editId > 0) {
      payload['category_id'] = null;
    }
    if (includeSpecs) {
      payload['category_assets'] = assets;
      payload['consumables'] = consumables;
      payload['category_products'] = specs;
    }

    this.set({ busy: true, error: '', success: '' });
    const api = this.api();
    const targetUrl = editId > 0 ? `${this.endpoint()}/${editId}` : this.endpoint();
    const res = await api.post<unknown>(targetUrl, payload);
    const category = unwrapEntity<CategoryNode>(res);
    const refreshed = await api.get<unknown>(this.endpoint()).then(toItems<CategoryNode>).catch(() => {
      if (category && typeof category.id === 'number' && editId === 0) {
        return [...this.state.categories, category];
      }
      return this.state.categories;
    });

    if (editId > 0) {
      this.set({
        categories: refreshed,
        busy: false,
        success: `Updated category "${trimmedName}".`,
      });
    } else {
      this.set({
        categories: refreshed,
        name: '',
        category_id: '',
        slug: '',
        category_assets: [],
        consumables: [],
        category_products: [],
        draftAssets: '',
        draftConsumables: '',
        draftSpecs: '',
        busy: false,
        success: `Saved category "${trimmedName}".`,
      });
    }

    this.emit('the-category-saved', { category, payload });
  }

  protected override styles(): string {
    return `
      .form-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .chip-group { display: flex; flex-direction: column; gap: 4px; }
      .chip-label { font-size: 12px; color: var(--_label-color); }
      .chip-add-btn { padding: 4px 10px; font-size: 12px; }
      .actions-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding-top: 4px; }
    `;
  }

  protected view(): string {
    const editId = this.editId();
    const heading = this.getAttribute('heading') || (editId > 0 ? 'Edit Category' : 'Add Category');
    const parentOpts = buildCategoryTreeOptions(this.state.categories, editId);
    const showSpecs = editId === 0 && this.showSpecs();

    return `
      <form class="card stack" part="card" novalidate>
        <div class="form-header" part="header">
          <div>
            <h3>${esc(heading)}</h3>
            <div class="muted">${editId > 0 ? 'Update category details and hierarchy.' : 'Create a product or service category.'}</div>
          </div>
          ${this.state.loading ? '<span class="chip" part="chip">Loading…</span>' : ''}
        </div>

        ${this.errorView()}
        ${this.state.success ? `<div class="notice ok" part="notice">${esc(this.state.success)}</div>` : ''}

        <div class="field-grid">
          <label part="field">
            <span>Name *</span>
            <input
              type="text"
              part="input"
              required
              data-model="name"
              value="${esc(this.state.name)}"
              placeholder="e.g. Laptops"
            />
          </label>

          <label part="field">
            <span>Parent category</span>
            <select part="select" data-model="category_id">
              <option value=""${this.state.category_id === '' ? ' selected' : ''}>None (top level)</option>
              ${parentOpts
                .map(
                  (opt) =>
                    `<option value="${esc(opt.value)}"${opt.value === this.state.category_id ? ' selected' : ''}>${esc(opt.label)}</option>`,
                )
                .join('')}
            </select>
          </label>

          <label class="field-wide" part="field">
            <span>Slug</span>
            <input
              type="text"
              part="input"
              data-model="slug"
              value="${esc(this.state.slug)}"
              placeholder="laptops"
            />
            <span class="hint">Leave blank to generate from the name.</span>
          </label>
        </div>

        ${
          showSpecs
            ? `<div class="stack">
                <div class="section-head">Category Templates (Optional)</div>
                ${CHIP_GROUPS.map((g) => {
                  const items = this.state[g.listKey];
                  const draft = this.state[g.draftKey];
                  return `
                    <div class="chip-group" part="field">
                      <span class="chip-label">${esc(g.label)}</span>
                      <div class="chips-box" part="chips-box" data-action="focusChipInput" data-list="${g.listKey}">
                        ${items
                          .map(
                            (item, idx) => `
                          <span class="chip-item" part="chip">
                            <span>${esc(item)}</span>
                            <button
                              type="button"
                              class="chip-remove"
                              part="chip-remove"
                              data-action="removeChip"
                              data-list="${g.listKey}"
                              data-index="${idx}"
                              aria-label="Remove ${esc(item)}"
                            >&times;</button>
                          </span>`,
                          )
                          .join('')}
                        <input
                          type="text"
                          part="input"
                          data-model="${g.draftKey}"
                          data-chip-list="${g.listKey}"
                          value="${esc(draft)}"
                          placeholder="${esc(g.placeholder)}"
                        />
                        <button
                          type="button"
                          class="chip-add-btn"
                          part="button"
                          data-action="addChip"
                          data-list="${g.listKey}"
                        >Add</button>
                      </div>
                      <span class="hint">${esc(g.hint)}</span>
                    </div>
                  `;
                }).join('')}
              </div>`
            : ''
        }

        <div class="actions-row">
          <button type="submit" class="primary" part="button-primary" data-action="submit" ${this.state.busy ? 'disabled' : ''}>
            ${this.state.busy ? 'Saving…' : editId > 0 ? 'Update Category' : 'Save Category'}
          </button>
          <button type="button" part="button" data-action="cancel" ${this.state.busy ? 'disabled' : ''}>
            Cancel
          </button>
        </div>
      </form>
    `;
  }
}

define('the-category-form', TheCategoryForm);
