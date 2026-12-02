import { define, esc, options, TheElement, when } from '../core/the-element';
import type { WaFieldView, WaSettingsResponse } from './whatsapp-types';

/**
 * <the-whatsapp-settings endpoint="/api/islogin/book/1/whatsapp">
 *
 * Lets any user connect their own Meta WhatsApp Cloud API credentials (Access Token,
 * Phone Number ID, WABA ID, Webhook Verify Token, App Secret, OTP template), test
 * the live Graph API connection, configure WhatsApp Voice Calling, and optionally set
 * Telegram alerts for new inbound messages.
 *
 * Events:
 *   the-whatsapp-settings-saved  { configured, webhook_url }
 *   the-whatsapp-tested          { section, success, message }
 */

interface State {
  data: WaSettingsResponse | null;
  values: Record<string, string>;
  clear: string[];
  callingEnabled: boolean;
  loading: boolean;
  busy: boolean;
  error: string;
  notice: string;
  testResult: { success: boolean; message: string; phone?: any; waba?: any } | null;
  copied: boolean;
}

export class TheWhatsappSettings extends TheElement<State> {
  protected state: State = {
    data: null,
    values: {},
    clear: [],
    callingEnabled: false,
    loading: true,
    busy: false,
    error: '',
    notice: '',
    testResult: null,
    copied: false,
  };

  private endpoint(): string {
    return (this.getAttribute('endpoint') || '/api/islogin/whatsapp').replace(/\/+$/, '');
  }

  protected override init() {
    return this.reload();
  }

  async reload() {
    this.set({ loading: true, error: '' });
    try {
      const data = await this.api().get<WaSettingsResponse>(`${this.endpoint()}/settings`);
      this.set({
        data,
        callingEnabled: Boolean(data.calling_enabled),
        values: {},
        clear: [],
        loading: false,
      });
    } catch (err) {
      this.set({ loading: false, error: err instanceof Error ? err.message : String(err) });
    }
  }

  private collectValues(fields: WaFieldView[]) {
    const out: Record<string, string> = {};
    for (const f of fields) {
      const input = this.root.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field="${f.key}"]`);
      if (input) {
        const v = input.value.trim();
        if (v) out[f.key] = v;
      }
    }
    return out;
  }

  protected override actions = {
    reload: () => this.reload(),
    toggleClear: (el: HTMLElement) => {
      const key = el.dataset['key'] || '';
      const on = (el as HTMLInputElement).checked;
      const clear = on
        ? [...new Set([...this.state.clear, key])]
        : this.state.clear.filter((k) => k !== key);
      this.set({ clear });
    },
    saveWhatsapp: async () => {
      const d = this.state.data;
      if (!d) return;
      const values = this.collectValues(d.whatsapp.fields);
      const clear = this.state.clear.filter((k) => d.whatsapp.fields.some((f) => f.key === k));
      this.set({ busy: true, error: '', notice: '' });
      try {
        const next = await this.api().post<WaSettingsResponse>(`${this.endpoint()}/settings`, {
          section: 'whatsapp',
          values,
          clear,
        });
        this.set({
          data: next,
          values: {},
          clear: [],
          busy: false,
          notice: 'WhatsApp Cloud API settings saved.',
        });
        this.emit('the-whatsapp-settings-saved', { configured: next.configured, webhook_url: next.webhook_url });
      } catch (err) {
        this.fail(err);
      }
    },
    testWhatsapp: async () => {
      this.set({ busy: true, error: '', testResult: null });
      try {
        const res = await this.api().post<any>(`${this.endpoint()}/settings/test`, { section: 'whatsapp' });
        this.set({ busy: false, testResult: res });
        this.emit('the-whatsapp-tested', { section: 'whatsapp', ...res });
      } catch (err) {
        this.set({ busy: false, testResult: { success: false, message: err instanceof Error ? err.message : String(err) } });
      }
    },
    saveTelegram: async () => {
      const d = this.state.data;
      if (!d) return;
      const values = this.collectValues(d.telegram.fields);
      const clear = this.state.clear.filter((k) => d.telegram.fields.some((f) => f.key === k));
      this.set({ busy: true, error: '', notice: '' });
      try {
        const next = await this.api().post<WaSettingsResponse>(`${this.endpoint()}/settings`, {
          section: 'telegram',
          values,
          clear,
        });
        this.set({
          data: next,
          values: {},
          clear: [],
          busy: false,
          notice: 'Telegram alert settings saved.',
        });
      } catch (err) {
        this.fail(err);
      }
    },
    testTelegram: async () => {
      this.set({ busy: true, error: '', notice: '' });
      try {
        const res = await this.api().post<{ success: boolean; message: string }>(`${this.endpoint()}/settings/test`, {
          section: 'telegram',
        });
        this.set({ busy: false, notice: res.success ? res.message : '', error: res.success ? '' : res.message });
        this.emit('the-whatsapp-tested', { section: 'telegram', ...res });
      } catch (err) {
        this.fail(err);
      }
    },
    saveCalling: async () => {
      const cb = this.root.querySelector<HTMLInputElement>('[data-calling-toggle]');
      const enabled = cb ? cb.checked : this.state.callingEnabled;
      this.set({ busy: true, error: '', notice: '' });
      try {
        const res = await this.api().post<{ calling_enabled: boolean; warning?: string | null }>(
          `${this.endpoint()}/call-settings`,
          { calling_enabled: enabled },
        );
        this.set({
          callingEnabled: Boolean(res.calling_enabled),
          busy: false,
          notice: res.warning
            ? `Saved locally, but Meta returned: ${res.warning}`
            : `WhatsApp voice calling ${res.calling_enabled ? 'enabled' : 'disabled'}.`,
        });
      } catch (err) {
        this.fail(err);
      }
    },
    copyWebhook: async () => {
      const url = this.state.data?.webhook_url || '';
      if (!url) return;
      try {
        await navigator.clipboard.writeText(url);
        this.set({ copied: true });
        setTimeout(() => {
          if (this.isConnected) this.set({ copied: false });
        }, 2000);
      } catch {
        this.set({ notice: `Webhook URL: ${url}` });
      }
    },
  };

  protected override styles(): string {
    return `
      .hdr { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 8px; }
      .badge { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 999px; }
      .badge.on { background: color-mix(in srgb, var(--_good) 14%, transparent); color: var(--_good); }
      .badge.off { background: color-mix(in srgb, var(--_warn) 14%, transparent); color: var(--_warn); }
      .codebox { background: var(--_surface); border: 1px solid var(--_border); border-radius: 6px; padding: 6px 8px; font-family: ui-monospace, monospace; font-size: 12px; word-break: break-all; flex: 1; }
      .clear-row { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--_muted); cursor: pointer; flex-direction: row; }
      .clear-row input { width: auto; }
    `;
  }

  private renderField(f: WaFieldView): string {
    const isClear = this.state.clear.includes(f.key);
    const currentInput = this.state.values[f.key] ?? (!f.secret ? f.hint_value : '');
    const control = f.options
      ? `<select data-field="${esc(f.key)}" ${isClear ? 'disabled' : ''}>${options(f.options, currentInput || f.options[0])}</select>`
      : `<input type="${f.secret ? 'password' : 'text'}" data-field="${esc(f.key)}" value="${esc(currentInput)}" placeholder="${
          f.secret ? (f.set ? `Saved (${f.hint_value}) — enter new to replace` : 'Paste secret') : 'Enter value'
        }" ${isClear ? 'disabled' : ''} autocomplete="off">`;

    return `
      <div class="field-col">
        <div class="field-head">
          <span>${esc(f.label)}</span>
          ${
            f.set
              ? `<label class="clear-row"><input type="checkbox" data-action="toggleClear" data-key="${esc(f.key)}" ${
                  isClear ? 'checked' : ''
                }> Clear</label>`
              : ''
          }
        </div>
        ${control}
        ${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}
      </div>
    `;
  }

  protected override view(): string {
    const { data, loading, busy, error, notice, testResult, copied } = this.state;
    if (loading && !data) {
      return `<div class="card muted">Loading WhatsApp settings…</div>`;
    }
    if (!data) {
      return `<div class="card stack">${this.errorView()}<div class="row"><button type="button" data-action="reload">Retry</button></div></div>`;
    }

    return `
      <div class="stack">
        ${notice ? `<div class="notice ok">${esc(notice)}</div>` : ''}
        ${error ? `<div class="notice error">${esc(error)}</div>` : ''}
        ${
          !data.readable
            ? `<div class="notice error">Saved credentials could not be decrypted (server SECRET_KEY changed). Re-enter your tokens below.</div>`
            : ''
        }

        <div class="card stack" part="card">
          <div class="hdr">
            <div>
              <h3>WhatsApp Cloud API (Your Business Account)</h3>
              <div class="muted">Connect your own Meta WhatsApp Business number. Credentials are encrypted on the server and never sent back to the browser.</div>
            </div>
            <span class="badge ${data.configured ? 'on' : 'off'}">${data.configured ? 'Configured' : 'Not configured'}</span>
          </div>

          ${
            testResult
              ? `<div class="notice ${testResult.success ? 'ok' : 'error'}">
                  <strong>${testResult.success ? 'Connected' : 'Connection check failed'}:</strong> ${esc(testResult.message)}
                  ${
                    testResult.phone
                      ? `<div class="hint">Number: <strong>${esc(testResult.phone.display_phone_number)}</strong> · ${esc(
                          testResult.phone.verified_name || '',
                        )}${testResult.phone.quality_rating ? ` · Quality: ${esc(testResult.phone.quality_rating)}` : ''}</div>`
                      : ''
                  }
                  ${testResult.waba ? `<div class="hint">WABA: <strong>${esc(testResult.waba.name || '')}</strong></div>` : ''}
                </div>`
              : ''
          }

          <div class="field-grid">
            ${data.whatsapp.fields.map((f) => this.renderField(f)).join('')}
          </div>

          <div class="row">
            <button type="button" class="primary" data-action="saveWhatsapp" ${busy ? 'disabled' : ''}>${
              busy ? 'Saving…' : 'Save WhatsApp Keys'
            }</button>
            <button type="button" data-action="testWhatsapp" ${busy || !data.configured ? 'disabled' : ''}>Test Connection</button>
            <span class="spread"></span>
            ${data.whatsapp.updated_at ? `<span class="hint">Saved ${esc(when(data.whatsapp.updated_at))}</span>` : ''}
          </div>

          <div class="soft stack">
            <h4>Meta Webhook Setup (Meta App → WhatsApp → Configuration)</h4>
            <div class="row">
              <div class="codebox">${esc(data.webhook_url)}</div>
              <button type="button" data-action="copyWebhook">${copied ? 'Copied!' : 'Copy URL'}</button>
            </div>
            <div class="hint">
              Paste the Callback URL and your <strong>Webhook Verify Token</strong> in Meta Developer Console, then subscribe to <code>messages</code> (and <code>calls</code> if using voice calling).
            </div>
          </div>
        </div>

        <div class="card stack" part="card">
          <div class="hdr">
            <div>
              <h3>WhatsApp Voice Calling</h3>
              <div class="muted">Allow outbound calls and interactive call-request buttons from chats (requires Meta WhatsApp Calling permission).</div>
            </div>
          </div>
          <label class="checkbox-row">
            <input type="checkbox" data-calling-toggle ${this.state.callingEnabled ? 'checked' : ''}>
            <span>Enable WhatsApp Cloud API voice calling for this book</span>
          </label>
          <div class="row">
            <button type="button" data-action="saveCalling" ${busy ? 'disabled' : ''}>Save Calling Setting</button>
          </div>
        </div>

        <div class="card stack" part="card">
          <div class="hdr">
            <div>
              <h3>Telegram Instant Alerts (Optional)</h3>
              <div class="muted">Forward new inbound WhatsApp customer messages to a Telegram chat or group.</div>
            </div>
          </div>
          <div class="field-grid">
            ${data.telegram.fields.map((f) => this.renderField(f)).join('')}
          </div>
          <div class="row">
            <button type="button" class="primary" data-action="saveTelegram" ${busy ? 'disabled' : ''}>Save Telegram</button>
            <button type="button" data-action="testTelegram" ${busy ? 'disabled' : ''}>Send Test Alert</button>
          </div>
        </div>
      </div>
    `;
  }
}

define('the-whatsapp-settings', TheWhatsappSettings);
