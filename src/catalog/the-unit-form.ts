import { define, esc, TheElement } from '../core/the-element';
import { unwrapEntity } from './helpers';

/**
 * <the-unit-form api="https://host" endpoint="/api/islogin/unit" heading="Add Unit">
 *
 * Framework-free unit of measure creation web component styled via --the-* CSS variables and ::part().
 *
 * Events:
 *   the-unit-saved  { unit, payload }
 *   the-cancel      {}
 */

interface State {
  name: string;
  busy: boolean;
  error: string;
  success: string;
}

export class TheUnitForm extends TheElement<State> {
  protected state: State = { name: '', busy: false, error: '', success: '' };

  static get observedAttributes() {
    return ['endpoint', 'heading'];
  }

  constructor() {
    super();
    this.root.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submitForm().catch((err) => this.fail(err));
    });
  }

  attributeChangedCallback(_attr: string, oldVal: string | null, newVal: string | null) {
    if (this.isConnected && oldVal !== newVal) this.render();
  }

  private endpoint(): string {
    return (this.getAttribute('endpoint') || '/api/islogin/unit').replace(/\/+$/, '');
  }

  protected override actions = {
    submit: () => this.submitForm(),
    cancel: () => this.emit('the-cancel', {}),
  };

  private async submitForm() {
    const trimmedName = this.state.name.trim();
    if (!trimmedName) {
      this.set({ error: 'Unit name is required.', success: '' });
      return;
    }

    const payload = { name: trimmedName };
    this.set({ busy: true, error: '', success: '' });
    const res = await this.api().post<unknown>(this.endpoint(), payload);
    const unit = unwrapEntity(res);

    this.set({
      name: '',
      busy: false,
      success: `Saved unit "${trimmedName}".`,
    });
    this.emit('the-unit-saved', { unit, payload });
  }

  protected override styles(): string {
    return `
      .actions-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding-top: 4px; }
    `;
  }

  protected view(): string {
    const heading = this.getAttribute('heading') || 'Add Unit';
    return `
      <form class="card stack" part="card" novalidate>
        <div part="header">
          <h3>${esc(heading)}</h3>
          <div class="muted">Create a measurement unit for products and invoices.</div>
        </div>

        ${this.errorView()}
        ${this.state.success ? `<div class="notice ok" part="notice">${esc(this.state.success)}</div>` : ''}

        <label part="field">
          <span>Name *</span>
          <input
            type="text"
            part="input"
            required
            data-model="name"
            value="${esc(this.state.name)}"
            placeholder="e.g. Pcs, Kg, Box"
          />
        </label>

        <div class="actions-row">
          <button type="submit" class="primary" part="button-primary" data-action="submit" ${this.state.busy ? 'disabled' : ''}>
            ${this.state.busy ? 'Saving…' : 'Save Unit'}
          </button>
          <button type="button" part="button" data-action="cancel" ${this.state.busy ? 'disabled' : ''}>
            Cancel
          </button>
        </div>
      </form>
    `;
  }
}

define('the-unit-form', TheUnitForm);
