import { define, esc, TheElement } from '../core/the-element';
import { mergeChips, parseChipTokens } from './helpers';

/**
 * <the-chips-input label="Product specs" name="category_products" placeholder="RAM, Storage" value='["RAM"]'>
 *
 * Framework-free tag / chip list input (Shadow DOM replacement for legacy <editable-list>).
 * Press Enter or comma to add chips, Backspace on empty input to remove the last chip, or click ×.
 *
 * Attributes: label, placeholder, value (JSON array or comma-separated string), name, hint
 * Property:   el.items (string[])
 * Event:      the-chips-change { name, items }
 */

interface State {
  items: string[];
  draft: string;
  error: string;
}

export class TheChipsInput extends TheElement<State> {
  protected state: State = { items: [], draft: '', error: '' };

  static get observedAttributes() {
    return ['value', 'label', 'placeholder', 'hint', 'name'];
  }

  constructor() {
    super();
    this.root.addEventListener('keydown', (ev) => {
      const e = ev as KeyboardEvent;
      const target = e.target as HTMLInputElement | null;
      if (!target || target.dataset['model'] !== 'draft') return;
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        this.commitDraft(true);
      } else if (e.key === 'Backspace' && !target.value && this.state.items.length > 0) {
        e.preventDefault();
        this.removeChipAt(this.state.items.length - 1, true);
      }
    });
  }

  attributeChangedCallback(attr: string, oldVal: string | null, newVal: string | null) {
    if (oldVal === newVal) return;
    if (attr === 'value') {
      this.state.items = parseChipTokens(newVal);
    }
    if (this.isConnected) this.render();
  }

  /** Gets the current chip list. */
  get items(): string[] {
    return [...this.state.items];
  }

  /** Replaces the current chip list and re-renders. */
  set items(next: string[]) {
    const clean = Array.isArray(next)
      ? next.map((s) => String(s).trim()).filter((s, i, a) => s !== '' && a.indexOf(s) === i)
      : [];
    this.set({ items: clean });
  }

  protected override actions = {
    addChip: () => this.commitDraft(true),
    removeChip: (el: HTMLElement) => {
      const idx = Number(el.dataset['index']);
      if (!Number.isNaN(idx)) this.removeChipAt(idx, true);
    },
    focusInput: () => {
      this.root.querySelector<HTMLInputElement>('input[data-model="draft"]')?.focus();
    },
  };

  private commitDraft(refocus: boolean) {
    const next = mergeChips(this.state.items, this.state.draft);
    if (next.length === this.state.items.length && !this.state.draft.trim()) return;
    this.set({ items: next, draft: '' });
    this.emitChange();
    if (refocus) {
      this.root.querySelector<HTMLInputElement>('input[data-model="draft"]')?.focus();
    }
  }

  private removeChipAt(index: number, refocus: boolean) {
    if (index < 0 || index >= this.state.items.length) return;
    const next = this.state.items.filter((_, i) => i !== index);
    this.set({ items: next });
    this.emitChange();
    if (refocus) {
      this.root.querySelector<HTMLInputElement>('input[data-model="draft"]')?.focus();
    }
  }

  private emitChange() {
    this.emit('the-chips-change', {
      name: this.getAttribute('name') || '',
      items: [...this.state.items],
    });
  }

  protected override styles(): string {
    return `
      .chips-wrap { display: flex; flex-direction: column; gap: 4px; }
      .field-label { font-size: 12px; color: var(--_label-color); }
      .add-btn { padding: 4px 10px; font-size: 12px; }
    `;
  }

  protected view(): string {
    const label = this.getAttribute('label') || '';
    const placeholder = this.getAttribute('placeholder') || 'Type and press Enter…';
    const hint = this.getAttribute('hint') || '';

    return `
      <div class="chips-wrap" part="field">
        ${label ? `<span class="field-label" part="label">${esc(label)}</span>` : ''}
        <div class="chips-box" part="chips-box" data-action="focusInput">
          ${this.state.items
            .map(
              (item, i) => `
            <span class="chip-item" part="chip">
              <span>${esc(item)}</span>
              <button
                type="button"
                class="chip-remove"
                part="chip-remove"
                data-action="removeChip"
                data-index="${i}"
                aria-label="Remove ${esc(item)}"
              >&times;</button>
            </span>`,
            )
            .join('')}
          <input
            type="text"
            part="input"
            data-model="draft"
            value="${esc(this.state.draft)}"
            placeholder="${esc(placeholder)}"
          />
          <button type="button" class="add-btn" part="button" data-action="addChip">Add</button>
        </div>
        ${hint ? `<span class="hint" part="hint">${esc(hint)}</span>` : ''}
        ${this.errorView()}
      </div>
    `;
  }
}

define('the-chips-input', TheChipsInput);
