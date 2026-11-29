import { define, esc, TheElement } from '../core/the-element';
import { unwrapEntity } from './helpers';

/**
 * <the-brand-form api="https://host" endpoint="/api/islogin/brand" heading="Add Brand">
 *
 * Framework-free brand creation web component styled via --the-* CSS variables and ::part().
 *
 * Events:
 *   the-brand-saved  { brand, payload }
 *   the-cancel       {}
 */

interface State {
  name: string;
  busy: boolean;
  error: string;
  success: string;
}

export class TheBrandForm extends TheElement<State> {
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
    return (this.getAttribute('endpoint') || '/api/islogin/brand').replace(/\/+$/, '');
  }

  protected override actions = {
    submit: () => this.submitForm(),
    cancel: () => this.emit('the-cancel', {}),
  };

  private async submitForm() {
    const trimmedName = this.state.name.trim();
    if (!trimmedName) {
      this.set({ error: 'Brand name is required.', success: '' });
      return;
    }

    const payload = { name: trimmedName };
    this.set({ busy: true, error: '', success: '' });
    const res = await this.api().post<unknown>(this.endpoint(), payload);
    const brand = unwrapEntity(res);

    this.set({
      name: '',
      busy: false,
      success: `Saved brand "${trimmedName}".`,
    });
    this.emit('the-brand-saved', { brand, payload });
  }

  protected override styles(): string {
    return `
      .actions-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding-top: 4px; }
    `;
  }

  protected view(): string {
    const heading = this.getAttribute('heading') || 'Add Brand';
    return `
      <form class="card stack" part="card" novalidate>
        <div part="header">
          <h3>${esc(heading)}</h3>
          <div class="muted">Create a manufacturer or brand label for your catalog.</div>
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
            placeholder="e.g. Dell, Logitech, Samsung"
          />
        </label>

        <div class="actions-row">
          <button type="submit" class="primary" part="button-primary" data-action="submit" ${this.state.busy ? 'disabled' : ''}>
            ${this.state.busy ? 'Saving…' : 'Save Brand'}
          </button>
          <button type="button" part="button" data-action="cancel" ${this.state.busy ? 'disabled' : ''}>
            Cancel
          </button>
        </div>
      </form>
    `;
  }
}

define('the-brand-form', TheBrandForm);
