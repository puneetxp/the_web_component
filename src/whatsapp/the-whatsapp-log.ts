import { define, esc, TheElement, when } from '../core/the-element';
import {
  ALL_WA_STATUSES,
  parseTs,
  statusOfMessage,
  statusSvg,
  type WaCall,
  type WaContact,
  type WaMessage,
} from './whatsapp-types';

/**
 * <the-whatsapp-log endpoint="/api/islogin/book/1/whatsapp">
 *
 * Message & Voice Call records explorer (ported from Angular WhatsappTable + DetailModal):
 *  - Filters: Direction, Status (read/delivered/sent/pending/failed/unread), Type, Date range, Search + Scope
 *  - Row density (comfortable / compact), column chooser, pagination
 *  - Row selection with Bulk Mark Read and Export CSV
 *  - Click any row to open full Message Detail Modal + "Open in Chat" action
 *  - Voice Calls sub-tab showing all inbound & outbound WhatsApp calls
 *
 * Events:
 *   the-whatsapp-open-chat  { wa_id }
 */

interface State {
  tab: 'messages' | 'calls';
  messages: WaMessage[];
  contacts: WaContact[];
  calls: WaCall[];
  loading: boolean;
  error: string;
  direction: 'all' | 'inbound' | 'outbound';
  statusFilter: 'all' | 'read' | 'delivered' | 'sent' | 'pending' | 'failed' | 'unread';
  typeFilter: 'all' | 'text' | 'template' | 'media';
  dateRange: 'all' | 'today' | 'yesterday' | 'week' | 'month';
  query: string;
  scope: 'all' | 'sender' | 'content' | 'phone';
  density: 'comfortable' | 'compact';
  page: number;
  pageSize: number;
  selectedIds: number[];
  detailMsg: WaMessage | null;
  showStatusGuide: boolean;
  showWamidCol: boolean;
}

export class TheWhatsappLog extends TheElement<State> {
  protected state: State = {
    tab: 'messages',
    messages: [],
    contacts: [],
    calls: [],
    loading: true,
    error: '',
    direction: 'all',
    statusFilter: 'all',
    typeFilter: 'all',
    dateRange: 'all',
    query: '',
    scope: 'all',
    density: 'comfortable',
    page: 1,
    pageSize: 25,
    selectedIds: [],
    detailMsg: null,
    showStatusGuide: false,
    showWamidCol: false,
  };

  constructor() {
    super();
    this.root.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement | null;
      if (el?.dataset?.['ctrl'] === 'query') {
        const pos = el.selectionStart ?? el.value.length;
        this.state.query = el.value;
        this.state.page = 1;
        this.render();
        const next = this.root.querySelector<HTMLInputElement>('[data-ctrl="query"]');
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      }
    });
    this.root.addEventListener('change', (e) => {
      const el = e.target as HTMLSelectElement | HTMLInputElement | null;
      const role = el?.dataset?.['ctrl'];
      if (!role || !el) return;
      if (role === 'direction') this.set({ direction: el.value as any, page: 1 });
      else if (role === 'statusFilter') this.set({ statusFilter: el.value as any, page: 1 });
      else if (role === 'typeFilter') this.set({ typeFilter: el.value as any, page: 1 });
      else if (role === 'dateRange') this.set({ dateRange: el.value as any, page: 1 });
      else if (role === 'scope') this.set({ scope: el.value as any, page: 1 });
      else if (role === 'wamidCol') this.set({ showWamidCol: (el as HTMLInputElement).checked });
      else if (role === 'selectRow') {
        const id = Number(el.dataset['id']);
        const checked = (el as HTMLInputElement).checked;
        const selectedIds = checked
          ? [...new Set([...this.state.selectedIds, id])]
          : this.state.selectedIds.filter((x) => x !== id);
        this.set({ selectedIds });
      } else if (role === 'selectAllPage') {
        const checked = (el as HTMLInputElement).checked;
        const pageIds = this.pagedMessages().map((m) => m.id);
        const selectedIds = checked
          ? [...new Set([...this.state.selectedIds, ...pageIds])]
          : this.state.selectedIds.filter((x) => !pageIds.includes(x));
        this.set({ selectedIds });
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
      const [msgRes, callRes] = await Promise.all([
        this.api().get<{ messages: WaMessage[]; contacts: WaContact[] }>(`${this.endpoint()}/messages?limit=1000`),
        this.api().get<{ calls: WaCall[] }>(`${this.endpoint()}/calls`).catch(() => ({ calls: [] })),
      ]);
      this.set({
        messages: [...(msgRes.messages || [])].reverse(),
        contacts: msgRes.contacts || [],
        calls: callRes.calls || [],
        loading: false,
      });
    } catch (err) {
      this.set({ loading: false, error: err instanceof Error ? err.message : String(err) });
    }
  }

  private contactName(waId: string): string {
    return this.state.contacts.find((c) => c.wa_id === waId)?.name || `+${waId}`;
  }

  private filteredMessages(): WaMessage[] {
    const q = this.state.query.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dayMs = 86400 * 1000;

    return this.state.messages.filter((m) => {
      if (this.state.direction === 'inbound' && !m.received) return false;
      if (this.state.direction === 'outbound' && m.received) return false;
      if (this.state.statusFilter !== 'all' && statusOfMessage(m) !== this.state.statusFilter) return false;
      if (this.state.typeFilter === 'template' && !m.template_name) return false;
      if (this.state.typeFilter === 'media' && !m.media_id && !m.filename) return false;
      if (this.state.typeFilter === 'text' && (m.template_name || m.media_id || m.filename)) return false;

      if (this.state.dateRange !== 'all') {
        const ts = parseTs(m.created_at);
        if (this.state.dateRange === 'today' && ts < startOfToday) return false;
        if (this.state.dateRange === 'yesterday' && (ts < startOfToday - dayMs || ts >= startOfToday)) return false;
        if (this.state.dateRange === 'week' && ts < startOfToday - 7 * dayMs) return false;
        if (this.state.dateRange === 'month' && ts < startOfToday - 30 * dayMs) return false;
      }

      if (q) {
        const sender = this.contactName(m.wa_id).toLowerCase();
        const phone = m.wa_id.toLowerCase();
        const content = `${m.msg || ''} ${m.template_name || ''} ${m.filename || ''}`.toLowerCase();
        if (this.state.scope === 'sender' && !sender.includes(q)) return false;
        if (this.state.scope === 'phone' && !phone.includes(q)) return false;
        if (this.state.scope === 'content' && !content.includes(q)) return false;
        if (this.state.scope === 'all' && !`${sender} ${phone} ${content}`.includes(q)) return false;
      }
      return true;
    });
  }

  private pagedMessages(): WaMessage[] {
    const all = this.filteredMessages();
    const start = (this.state.page - 1) * this.state.pageSize;
    return all.slice(start, start + this.state.pageSize);
  }

  protected override actions = {
    reload: () => this.reload(),
    setTab: (el: HTMLElement) => this.set({ tab: (el.dataset['tab'] as 'messages' | 'calls') || 'messages' }),
    toggleDensity: () => this.set({ density: this.state.density === 'comfortable' ? 'compact' : 'comfortable' }),
    prevPage: () => this.set({ page: Math.max(1, this.state.page - 1) }),
    nextPage: () => {
      const maxPage = Math.max(1, Math.ceil(this.filteredMessages().length / this.state.pageSize));
      this.set({ page: Math.min(maxPage, this.state.page + 1) });
    },
    openDetail: (el: HTMLElement) => {
      const id = Number(el.dataset['id']);
      const msg = this.state.messages.find((m) => m.id === id) || null;
      this.set({ detailMsg: msg });
    },
    closeDetail: () => this.set({ detailMsg: null }),
    openChat: (el: HTMLElement) => {
      const wa = el.dataset['wa'] || '';
      if (wa) {
        this.set({ detailMsg: null });
        this.emit('the-whatsapp-open-chat', { wa_id: wa });
      }
    },
    openStatusGuide: () => this.set({ showStatusGuide: true }),
    closeStatusGuide: () => this.set({ showStatusGuide: false }),
    bulkMarkRead: async () => {
      const selected = this.state.messages.filter((m) => this.state.selectedIds.includes(m.id) && m.received && !m.read);
      const waIds = [...new Set(selected.map((m) => m.wa_id))];
      for (const wa of waIds) {
        await this.api().post(`${this.endpoint()}/read/${encodeURIComponent(wa)}`, {}).catch(() => {});
      }
      this.set({ selectedIds: [] });
      await this.reload();
    },
    exportCsv: () => {
      const rows = this.filteredMessages();
      const escCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = [
        ['ID', 'Date', 'Direction', 'Status', 'Phone', 'Name', 'Message', 'Template', 'Media', 'WAMID'].join(','),
        ...rows.map((m) =>
          [
            m.id,
            m.created_at,
            m.received ? 'Inbound' : 'Outbound',
            statusOfMessage(m),
            m.wa_id,
            this.contactName(m.wa_id),
            m.msg || '',
            m.template_name || '',
            m.filename || '',
            m.wamid || '',
          ]
            .map(escCsv)
            .join(','),
        ),
      ];
      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `whatsapp-log-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    },
  };

  protected override styles(): string {
    return `
      .tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--_border); }
      .tabs button { border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: none; color: var(--_muted); }
      .tabs button.on { color: var(--_text); border-bottom-color: var(--_primary); font-weight: 600; }
      .scroll { overflow-x: auto; }
      table { width: 100%; border-collapse: collapse; font-size: 13px; }
      th { text-align: left; font-weight: 600; color: var(--_muted); font-size: 11px; text-transform: uppercase; padding: 8px 6px; border-bottom: 1px solid var(--_border); }
      td { border-top: 1px solid var(--_border); padding: 9px 6px; vertical-align: top; }
      table.compact td { padding: 4px 6px; font-size: 12px; }
      .msg-cell { max-width: 340px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .modal-bg { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.5); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; }
      .modal { background: var(--_surface); border: 1px solid var(--_border); border-radius: var(--_radius); max-width: 560px; width: 100%; max-height: 85vh; overflow-y: auto; padding: 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.25); }
    `;
  }

  protected override view(): string {
    const {
      tab,
      calls,
      loading,
      error,
      direction,
      statusFilter,
      typeFilter,
      dateRange,
      query,
      scope,
      density,
      page,
      pageSize,
      selectedIds,
      detailMsg,
      showStatusGuide,
      showWamidCol,
    } = this.state;

    const filtered = this.filteredMessages();
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const paged = this.pagedMessages();
    const allPageSelected = paged.length > 0 && paged.every((m) => selectedIds.includes(m.id));

    return `
      <div class="stack">
        ${error ? `<div class="notice error">${esc(error)}</div>` : ''}

        <div class="card stack">
          <div class="row">
            <div class="tabs spread">
              <button type="button" class="${tab === 'messages' ? 'on' : ''}" data-action="setTab" data-tab="messages">Messages (${filtered.length})</button>
              <button type="button" class="${tab === 'calls' ? 'on' : ''}" data-action="setTab" data-tab="calls">Voice Calls (${calls.length})</button>
            </div>
            <button type="button" class="mini-btn" data-action="openStatusGuide">? Status Guide</button>
            <button type="button" class="mini-btn" data-action="toggleDensity">${density === 'compact' ? 'Comfortable rows' : 'Compact rows'}</button>
            <button type="button" class="mini-btn" data-action="exportCsv">Export CSV</button>
            <button type="button" class="mini-btn" data-action="reload" ${loading ? 'disabled' : ''}>Refresh</button>
          </div>

          ${
            tab === 'messages'
              ? `
            <div class="field-grid">
              <label>Search
                <input type="search" data-ctrl="query" value="${esc(query)}" placeholder="Search messages, names, phones…">
              </label>
              <label>Scope
                <select data-ctrl="scope">
                  <option value="all"${scope === 'all' ? ' selected' : ''}>All fields</option>
                  <option value="sender"${scope === 'sender' ? ' selected' : ''}>Sender name</option>
                  <option value="phone"${scope === 'phone' ? ' selected' : ''}>Phone</option>
                  <option value="content"${scope === 'content' ? ' selected' : ''}>Message text</option>
                </select>
              </label>
              <label>Direction
                <select data-ctrl="direction">
                  <option value="all"${direction === 'all' ? ' selected' : ''}>All</option>
                  <option value="inbound"${direction === 'inbound' ? ' selected' : ''}>Inbound</option>
                  <option value="outbound"${direction === 'outbound' ? ' selected' : ''}>Outbound</option>
                </select>
              </label>
              <label>Status
                <select data-ctrl="statusFilter">
                  <option value="all"${statusFilter === 'all' ? ' selected' : ''}>All</option>
                  <option value="read"${statusFilter === 'read' ? ' selected' : ''}>Read</option>
                  <option value="delivered"${statusFilter === 'delivered' ? ' selected' : ''}>Delivered</option>
                  <option value="sent"${statusFilter === 'sent' ? ' selected' : ''}>Sent</option>
                  <option value="pending"${statusFilter === 'pending' ? ' selected' : ''}>Pending</option>
                  <option value="failed"${statusFilter === 'failed' ? ' selected' : ''}>Failed</option>
                  <option value="unread"${statusFilter === 'unread' ? ' selected' : ''}>Unread</option>
                </select>
              </label>
              <label>Type
                <select data-ctrl="typeFilter">
                  <option value="all"${typeFilter === 'all' ? ' selected' : ''}>All</option>
                  <option value="text"${typeFilter === 'text' ? ' selected' : ''}>Text</option>
                  <option value="template"${typeFilter === 'template' ? ' selected' : ''}>Template</option>
                  <option value="media"${typeFilter === 'media' ? ' selected' : ''}>Media</option>
                </select>
              </label>
              <label>Date
                <select data-ctrl="dateRange">
                  <option value="all"${dateRange === 'all' ? ' selected' : ''}>Any time</option>
                  <option value="today"${dateRange === 'today' ? ' selected' : ''}>Today</option>
                  <option value="yesterday"${dateRange === 'yesterday' ? ' selected' : ''}>Yesterday</option>
                  <option value="week"${dateRange === 'week' ? ' selected' : ''}>Last 7 days</option>
                  <option value="month"${dateRange === 'month' ? ' selected' : ''}>Last 30 days</option>
                </select>
              </label>
            </div>

            <div class="row">
              <label class="checkbox-row" style="font-size:12px;">
                <input type="checkbox" data-ctrl="wamidCol" ${showWamidCol ? 'checked' : ''}> Show WAMID column
              </label>
              <span class="spread"></span>
              ${
                selectedIds.length
                  ? `<button type="button" class="primary mini-btn" data-action="bulkMarkRead">Mark ${selectedIds.length} Read</button>`
                  : ''
              }
            </div>

            <div class="scroll">
              <table class="${density === 'compact' ? 'compact' : ''}">
                <thead>
                  <tr>
                    <th><input type="checkbox" data-ctrl="selectAllPage" ${allPageSelected ? 'checked' : ''} style="width:auto;"></th>
                    <th>Date</th>
                    <th>Dir</th>
                    <th>Status</th>
                    <th>Contact</th>
                    <th>Content</th>
                    ${showWamidCol ? '<th>WAMID</th>' : ''}
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    loading
                      ? `<tr><td colspan="${showWamidCol ? 8 : 7}" class="muted">Loading records…</td></tr>`
                      : paged.length === 0
                        ? `<tr><td colspan="${showWamidCol ? 8 : 7}" class="muted">No WhatsApp messages match these filters.</td></tr>`
                        : paged
                            .map((m) => {
                              const st = statusOfMessage(m);
                              const typeLabel = m.template_name ? 'Template' : m.media_id || m.filename ? 'Media' : 'Text';
                              return `
                              <tr>
                                <td><input type="checkbox" data-ctrl="selectRow" data-id="${m.id}" ${
                                  selectedIds.includes(m.id) ? 'checked' : ''
                                } style="width:auto;"></td>
                                <td style="white-space:nowrap;">${esc(when(m.created_at))}</td>
                                <td><span class="chip">${m.received ? 'In' : 'Out'}</span></td>
                                <td title="${esc(st)}"><span class="row" style="gap:4px;">${statusSvg(st, 14)}<span>${esc(st)}</span></span></td>
                                <td>
                                  <div style="font-weight:600;">${esc(this.contactName(m.wa_id))}</div>
                                  <div class="muted">+${esc(m.wa_id)}</div>
                                </td>
                                <td class="msg-cell">
                                  <span class="chip">${esc(typeLabel)}</span>
                                  ${esc(m.msg || m.template_name || m.filename || '')}
                                </td>
                                ${showWamidCol ? `<td class="muted" style="font-family:monospace;font-size:11px;">${esc(m.wamid || '—')}</td>` : ''}
                                <td style="white-space:nowrap;">
                                  <button type="button" class="mini-btn" data-action="openDetail" data-id="${m.id}">Details</button>
                                  <button type="button" class="mini-btn" data-action="openChat" data-wa="${esc(m.wa_id)}">Chat</button>
                                </td>
                              </tr>
                            `;
                            })
                            .join('')
                  }
                </tbody>
              </table>
            </div>

            <div class="row">
              <span class="muted spread">Page ${page} of ${totalPages} (${filtered.length} total)</span>
              <button type="button" data-action="prevPage" ${page <= 1 ? 'disabled' : ''}>Previous</button>
              <button type="button" data-action="nextPage" ${page >= totalPages ? 'disabled' : ''}>Next</button>
            </div>
          `
              : `
            <div class="scroll">
              <table class="${density === 'compact' ? 'compact' : ''}">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Contact</th>
                    <th>Direction</th>
                    <th>Status</th>
                    <th>Duration</th>
                    <th>Note</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    calls.length === 0
                      ? `<tr><td colspan="7" class="muted">No WhatsApp voice call logs yet.</td></tr>`
                      : calls
                          .map(
                            (c) => `
                        <tr>
                          <td>${esc(when(c.created_at))}</td>
                          <td>
                            <div style="font-weight:600;">${esc(this.contactName(c.wa_id))}</div>
                            <div class="muted">+${esc(c.wa_id)}</div>
                          </td>
                          <td><span class="chip">${esc(c.direction)}</span></td>
                          <td>${esc(c.status)}</td>
                          <td>${esc(c.duration_sec)}s</td>
                          <td>${esc(c.note || '—')}</td>
                          <td><button type="button" class="mini-btn" data-action="openChat" data-wa="${esc(c.wa_id)}">Chat</button></td>
                        </tr>
                      `,
                          )
                          .join('')
                  }
                </tbody>
              </table>
            </div>
          `
          }
        </div>

        ${
          detailMsg
            ? `<div class="modal-bg">
                <div class="modal stack">
                  <div class="row">
                    <h3 class="spread">Message #${detailMsg.id}</h3>
                    <button type="button" data-action="closeDetail">Close</button>
                  </div>
                  <div class="soft stack" style="font-size:12px;">
                    <div><strong>Contact:</strong> ${esc(this.contactName(detailMsg.wa_id))} (+${esc(detailMsg.wa_id)})</div>
                    <div><strong>Direction:</strong> ${detailMsg.received ? 'Inbound' : 'Outbound'} · <strong>Status:</strong> ${esc(
                      statusOfMessage(detailMsg),
                    )}</div>
                    <div><strong>Timestamp:</strong> ${esc(when(detailMsg.created_at))}</div>
                    ${detailMsg.wamid ? `<div><strong>WAMID:</strong> <code>${esc(detailMsg.wamid)}</code></div>` : ''}
                    ${detailMsg.context_id ? `<div><strong>Reply To:</strong> <code>${esc(detailMsg.context_id)}</code></div>` : ''}
                    ${detailMsg.template_name ? `<div><strong>Template:</strong> ${esc(detailMsg.template_name)}</div>` : ''}
                    ${detailMsg.filename ? `<div><strong>Attachment:</strong> ${esc(detailMsg.filename)}</div>` : ''}
                    ${detailMsg.error_text ? `<div class="bad"><strong>Error:</strong> ${esc(detailMsg.error_text)}</div>` : ''}
                  </div>
                  ${detailMsg.msg ? `<div class="card" style="white-space:pre-wrap;">${esc(detailMsg.msg)}</div>` : ''}
                  <div class="row">
                    <button type="button" class="primary" data-action="openChat" data-wa="${esc(detailMsg.wa_id)}">Open in Chat</button>
                  </div>
                </div>
              </div>`
            : ''
        }

        ${
          showStatusGuide
            ? `<div class="modal-bg">
                <div class="modal stack">
                  <div class="row">
                    <h3 class="spread">WhatsApp Status Legend</h3>
                    <button type="button" data-action="closeStatusGuide">Close</button>
                  </div>
                  ${ALL_WA_STATUSES.map(
                    (s) => `
                    <div class="soft row" style="align-items:flex-start;">
                      <span style="padding-top:2px;">${statusSvg(s.key, 18)}</span>
                      <div class="spread">
                        <strong>${esc(s.label)}</strong> — <span class="muted">${esc(s.shortDescription)}</span>
                        <div class="hint">${esc(s.detailedDescription)}</div>
                      </div>
                    </div>
                  `,
                  ).join('')}
                </div>
              </div>`
            : ''
        }
      </div>
    `;
  }
}

define('the-whatsapp-log', TheWhatsappLog);
