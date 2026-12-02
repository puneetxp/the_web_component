import { define, esc, TheElement, when } from '../core/the-element';
import {
  ALL_WA_STATUSES,
  buildConversations,
  buildTemplateComponents,
  extractTemplateVars,
  initials,
  normalizePhone,
  renderTemplatePreview,
  statusOfMessage,
  statusSvg,
  type WaContact,
  type WaConversation,
  type WaMessage,
  type WaTemplate,
} from './whatsapp-types';

/**
 * <the-whatsapp-inbox endpoint="/api/islogin/book/1/whatsapp" poll="15" initial-wa-id="">
 *
 * Framework-free 2-way WhatsApp inbox + chat thread:
 *  - Conversation list with search, replied/unread filters, unsubscribed filter, and pagination
 *  - 2-way chat thread with delivery/read/failed ticks, inline media preview & attachments
 *  - 24-hour customer service window warning + "Pick Template" / "Force Send"
 *  - Approved template quick-send drawer with {{1}} variable inputs & live preview
 *  - WhatsApp voice calling (Initiate Call + Send Call Request Button)
 *  - Offline message queue in localStorage with automatic replay when back online
 *  - New Chat dialog (pick from book contacts or type any number) & Status Guide dialog
 *
 * Events:
 *   the-whatsapp-selected  { wa_id }
 *   the-whatsapp-sent      { wa_id, message }
 *   the-whatsapp-error     { error }
 */

interface OfflineQueuedItem {
  id: string;
  wa_id: string;
  msg: string;
  created_at: string;
}

interface State {
  configured: boolean;
  messages: WaMessage[];
  contacts: WaContact[];
  templates: WaTemplate[];
  templatesLoaded: boolean;
  selectedWaId: string;
  search: string;
  repliedFilter: 'all' | 'replied' | 'not_replied' | 'unread';
  excludeUnsubscribed: boolean;
  limit: number;
  draft: string;
  attachment: File | null;
  sending: boolean;
  loading: boolean;
  error: string;
  notice: string;
  windowClosedDraft: string;
  showTemplates: boolean;
  selectedTplKey: string;
  tplVars: Record<string, string>;
  showNewChat: boolean;
  newChatPhone: string;
  newChatName: string;
  showStatusGuide: boolean;
  showCallMenu: boolean;
  offlineQueue: OfflineQueuedItem[];
  online: boolean;
}

const PAGE_SIZE = 60;

export class TheWhatsappInbox extends TheElement<State> {
  protected state: State = {
    configured: true,
    messages: [],
    contacts: [],
    templates: [],
    templatesLoaded: false,
    selectedWaId: '',
    search: '',
    repliedFilter: 'all',
    excludeUnsubscribed: true,
    limit: PAGE_SIZE,
    draft: '',
    attachment: null,
    sending: false,
    loading: true,
    error: '',
    notice: '',
    windowClosedDraft: '',
    showTemplates: false,
    selectedTplKey: '',
    tplVars: {},
    showNewChat: false,
    newChatPhone: '',
    newChatName: '',
    showStatusGuide: false,
    showCallMenu: false,
    offlineQueue: [],
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  };

  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private lastFingerprint = '';
  private shouldScrollBottom = false;
  private onOnlineBound = () => {
    this.state.online = true;
    void this.syncOfflineQueue();
  };
  private onOfflineBound = () => {
    this.set({ online: false });
  };
  private onKeyDownBound = (e: Event) => {
    const ke = e as KeyboardEvent;
    const target = ke.target as HTMLElement | null;
    if (target?.dataset?.['composer'] === '1' && ke.key === 'Enter' && !ke.shiftKey) {
      ke.preventDefault();
      void this.sendDraft(false);
    }
  };
  private onFileChangeBound = (e: Event) => {
    const input = e.target as HTMLInputElement | null;
    if (input?.dataset?.['fileInput'] === '1') {
      const file = input.files?.[0] ?? null;
      this.set({ attachment: file, error: '' });
    }
  };

  constructor() {
    super();
    this.root.addEventListener('keydown', this.onKeyDownBound);
    this.root.addEventListener('change', this.onFileChangeBound);
    this.root.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement | null;
      if (target?.dataset?.['search'] === '1') {
        this.actions.setSearch(target);
      }
    });
    this.root.addEventListener('change', (e) => {
      const target = e.target as HTMLElement | null;
      const role = target?.dataset?.['control'];
      if (role === 'repliedFilter') this.actions.setFilter(target!);
      else if (role === 'excludeUnsub') this.actions.toggleExcludeUnsub(target!);
      else if (role === 'pickTpl') this.actions.pickTpl(target!);
    });
  }

  static get observedAttributes() {
    return ['endpoint', 'initial-wa-id', 'poll'];
  }

  attributeChangedCallback(name: string, oldVal: string | null, newVal: string | null) {
    if (oldVal === newVal || !this.isConnected) return;
    if (name === 'initial-wa-id' && newVal) {
      void this.openChat(newVal);
    } else if (name === 'endpoint') {
      this.lastFingerprint = '';
      void this.reload();
    } else if (name === 'poll') {
      this.startPolling();
    }
  }

  private endpoint(): string {
    return (this.getAttribute('endpoint') || '/api/islogin/whatsapp').replace(/\/+$/, '');
  }

  private queueKey(): string {
    return `the_wa_offline_${this.endpoint()}`;
  }

  private loadOfflineQueue(): OfflineQueuedItem[] {
    try {
      const raw = localStorage.getItem(this.queueKey());
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private saveOfflineQueue(items: OfflineQueuedItem[]) {
    this.state.offlineQueue = items;
    try {
      localStorage.setItem(this.queueKey(), JSON.stringify(items));
    } catch {
      // storage full/blocked
    }
  }

  protected override init() {
    this.state.offlineQueue = this.loadOfflineQueue();
    const initial = this.getAttribute('initial-wa-id');
    if (initial) {
      this.state.selectedWaId = normalizePhone(initial) || initial;
    }
    window.addEventListener('online', this.onOnlineBound);
    window.addEventListener('offline', this.onOfflineBound);
    this.startPolling();
    return this.reload(true);
  }

  disconnectedCallback() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
    window.removeEventListener('online', this.onOnlineBound);
    window.removeEventListener('offline', this.onOfflineBound);
  }

  private startPolling() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    const sec = Number(this.getAttribute('poll') ?? 15);
    if (!Number.isFinite(sec) || sec <= 0) return;
    this.pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void this.pollRefresh();
    }, Math.max(5, sec) * 1000);
  }

  private fingerprint(messages: WaMessage[], contacts: WaContact[], configured: boolean): string {
    const last = messages[messages.length - 1];
    const unread = messages.reduce((n, m) => n + (m.received && !m.read ? 1 : 0), 0);
    const statuses = messages.slice(-20).map((m) => `${m.id}:${m.status}:${m.read}`).join(',');
    return `${configured}|${messages.length}|${last?.id ?? 0}|${unread}|${contacts.length}|${statuses}`;
  }

  async reload(scroll = false) {
    if (scroll) this.shouldScrollBottom = true;
    try {
      const res = await this.api().get<{ configured: boolean; messages: WaMessage[]; contacts: WaContact[] }>(
        `${this.endpoint()}/messages`,
      );
      const msgs = res.messages || [];
      const cts = res.contacts || [];
      this.lastFingerprint = this.fingerprint(msgs, cts, res.configured);
      this.set({
        configured: res.configured,
        messages: msgs,
        contacts: cts,
        loading: false,
        error: '',
      });
      if (this.state.selectedWaId) {
        void this.markChatRead(this.state.selectedWaId);
      }
      if (this.state.online && this.state.offlineQueue.length) {
        void this.syncOfflineQueue();
      }
    } catch (err) {
      this.set({ loading: false, error: err instanceof Error ? err.message : String(err) });
    }
  }

  private async pollRefresh() {
    try {
      const res = await this.api().get<{ configured: boolean; messages: WaMessage[]; contacts: WaContact[] }>(
        `${this.endpoint()}/messages`,
      );
      const msgs = res.messages || [];
      const cts = res.contacts || [];
      const fp = this.fingerprint(msgs, cts, res.configured);
      if (fp === this.lastFingerprint) return;
      this.lastFingerprint = fp;
      // Preserve live composer draft & focus
      const composer = this.root.querySelector<HTMLTextAreaElement>('[data-composer="1"]');
      const hadFocus = this.root.activeElement === composer;
      const selStart = composer?.selectionStart ?? null;
      const selEnd = composer?.selectionEnd ?? null;
      if (composer) this.state.draft = composer.value;
      const thread = this.root.querySelector<HTMLElement>('[data-thread="1"]');
      const prevBottomGap = thread ? thread.scrollHeight - thread.scrollTop - thread.clientHeight : 0;

      this.set({ configured: res.configured, messages: msgs, contacts: cts });

      if (hadFocus) {
        const nextComposer = this.root.querySelector<HTMLTextAreaElement>('[data-composer="1"]');
        if (nextComposer) {
          nextComposer.focus();
          if (selStart !== null && selEnd !== null) nextComposer.setSelectionRange(selStart, selEnd);
        }
      }
      const nextThread = this.root.querySelector<HTMLElement>('[data-thread="1"]');
      if (nextThread && prevBottomGap < 60) {
        nextThread.scrollTop = nextThread.scrollHeight;
      }
      if (this.state.selectedWaId) {
        void this.markChatRead(this.state.selectedWaId);
      }
    } catch {
      // Quiet on background poll
    }
  }

  async openChat(waId: string) {
    const norm = normalizePhone(waId) || waId.trim();
    if (!norm) return;
    this.shouldScrollBottom = true;
    this.set({
      selectedWaId: norm,
      error: '',
      notice: '',
      windowClosedDraft: '',
      showNewChat: false,
      showCallMenu: false,
    });
    this.emit('the-whatsapp-selected', { wa_id: norm });
    await this.markChatRead(norm);
  }

  private async markChatRead(waId: string) {
    const hasUnread = this.state.messages.some((m) => m.wa_id === waId && m.received && !m.read);
    if (!hasUnread) return;
    this.state.messages = this.state.messages.map((m) =>
      m.wa_id === waId && m.received && !m.read ? { ...m, read: 1 } : m,
    );
    try {
      await this.api().post(`${this.endpoint()}/read/${encodeURIComponent(waId)}`, {});
    } catch {
      // Best-effort
    }
  }

  private async ensureTemplates() {
    if (this.state.templatesLoaded) return;
    try {
      const res = await this.api().get<{ data?: WaTemplate[] }>(`${this.endpoint()}/templates`);
      const approved = (res.data || []).filter((t) => !t.status || t.status === 'APPROVED');
      this.set({
        templates: approved,
        templatesLoaded: true,
        selectedTplKey: approved[0] ? `${approved[0].name}::${approved[0].language}` : '',
      });
    } catch (err) {
      this.set({ error: err instanceof Error ? err.message : String(err), templatesLoaded: true });
    }
  }

  private async syncOfflineQueue() {
    const q = [...this.state.offlineQueue];
    if (!q.length) return;
    const remaining: OfflineQueuedItem[] = [];
    let sentAny = false;
    for (const item of q) {
      try {
        await this.api().post(`${this.endpoint()}/send`, { to: item.wa_id, msg: item.msg });
        sentAny = true;
      } catch (err: any) {
        if (!err?.status || err.status === 0) remaining.push(item);
        // Server refusal (400 etc.) drops the item rather than retrying forever
      }
    }
    this.saveOfflineQueue(remaining);
    if (sentAny) await this.reload(true);
    else this.render();
  }

  private async sendDraft(force = false) {
    const waId = this.state.selectedWaId;
    if (!waId || this.state.sending) return;
    const composer = this.root.querySelector<HTMLTextAreaElement>('[data-composer="1"]');
    const text = (composer ? composer.value : this.state.draft).trim();
    const file = this.state.attachment;
    if (!text && !file) return;

    if (file) {
      this.set({ sending: true, error: '', notice: '' });
      try {
        const form = new FormData();
        form.append('to', waId);
        form.append('file', file);
        if (text) form.append('caption', text);
        const res = await this.api().postForm<{ message: WaMessage }>(`${this.endpoint()}/send-media`, form);
        this.shouldScrollBottom = true;
        this.set({
          sending: false,
          draft: '',
          attachment: null,
          messages: [...this.state.messages, res.message],
        });
        this.emit('the-whatsapp-sent', { wa_id: waId, message: res.message });
      } catch (err) {
        this.set({ sending: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (!this.state.online) {
      const queued: OfflineQueuedItem = {
        id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        wa_id: waId,
        msg: text,
        created_at: new Date().toISOString(),
      };
      this.saveOfflineQueue([...this.state.offlineQueue, queued]);
      this.shouldScrollBottom = true;
      this.set({ draft: '', notice: 'Offline — message queued and will send when connected.' });
      return;
    }

    this.set({ sending: true, error: '', notice: '', windowClosedDraft: '' });
    try {
      const res = await this.api().post<{ message: WaMessage }>(`${this.endpoint()}/send`, {
        to: waId,
        msg: text,
        ...(force ? { force: 1 } : {}),
      });
      this.shouldScrollBottom = true;
      this.set({
        sending: false,
        draft: '',
        windowClosedDraft: '',
        messages: [...this.state.messages, res.message],
      });
      this.emit('the-whatsapp-sent', { wa_id: waId, message: res.message });
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      const isWinClosed = Boolean(err?.data?.window_closed);
      if (err?.status === 0 || msg.includes('Failed to fetch')) {
        const queued: OfflineQueuedItem = {
          id: `q_${Date.now()}`,
          wa_id: waId,
          msg: text,
          created_at: new Date().toISOString(),
        };
        this.saveOfflineQueue([...this.state.offlineQueue, queued]);
        this.set({ sending: false, draft: '', notice: 'Network unreachable — queued for retry.' });
        return;
      }
      this.set({
        sending: false,
        error: msg,
        ...(isWinClosed ? { windowClosedDraft: text } : {}),
      });
      this.emit('the-whatsapp-error', { error: msg });
    }
  }

  protected override actions = {
    refresh: () => this.reload(false),
    moreConversations: () => this.set({ limit: this.state.limit + PAGE_SIZE }),
    selectChat: (el: HTMLElement) => {
      const wa = el.dataset['wa'] || '';
      if (wa) return this.openChat(wa);
    },
    backToList: () => this.set({ selectedWaId: '' }),
    openNewChat: async () => {
      this.set({ showNewChat: true, newChatPhone: '', newChatName: '' });
      try {
        const res = await this.api().get<{ contacts: WaContact[] }>(`${this.endpoint()}/contacts`);
        this.set({ contacts: res.contacts || this.state.contacts });
      } catch {
        // Keep existing contacts
      }
    },
    closeNewChat: () => this.set({ showNewChat: false }),
    startNewChat: () => {
      const rawPhone = this.root.querySelector<HTMLInputElement>('[data-model="newChatPhone"]')?.value ?? this.state.newChatPhone;
      const rawName = this.root.querySelector<HTMLInputElement>('[data-model="newChatName"]')?.value ?? this.state.newChatName;
      const wa = normalizePhone(rawPhone);
      if (!wa || wa.length < 10) {
        this.set({ error: 'Enter a valid 10–15 digit WhatsApp number.' });
        return;
      }
      if (rawName.trim()) {
        void this.api().post(`${this.endpoint()}/contact/${encodeURIComponent(wa)}`, { name: rawName.trim() }).catch(() => {});
        const exists = this.state.contacts.some((c) => c.wa_id === wa);
        if (!exists) {
          this.state.contacts = [...this.state.contacts, { wa_id: wa, name: rawName.trim(), unsubscribed: 0 }];
        }
      }
      return this.openChat(wa);
    },
    pickContactForChat: (el: HTMLElement) => {
      const wa = el.dataset['wa'] || '';
      if (wa) return this.openChat(wa);
    },
    openStatusGuide: () => this.set({ showStatusGuide: true }),
    closeStatusGuide: () => this.set({ showStatusGuide: false }),
    toggleTemplates: async () => {
      const next = !this.state.showTemplates;
      this.set({ showTemplates: next });
      if (next) await this.ensureTemplates();
    },
    pickTpl: (el: HTMLElement) => {
      const sel = el as HTMLSelectElement;
      this.set({ selectedTplKey: sel.value, tplVars: {} });
    },
    sendSelectedTemplate: async () => {
      const waId = this.state.selectedWaId;
      const tpl = this.selectedTemplate();
      if (!waId || !tpl) return;
      const vars = extractTemplateVars(tpl);
      const values: Record<string, string> = {};
      for (const v of vars) {
        const inp = this.root.querySelector<HTMLInputElement>(`[data-tpl-var="${v.key}"]`);
        values[v.key] = (inp ? inp.value : this.state.tplVars[v.key] || '').trim();
      }
      const components = buildTemplateComponents(tpl, values);
      const preview = renderTemplatePreview(tpl, values);
      this.set({ sending: true, error: '', notice: '' });
      try {
        const res = await this.api().post<{ message: WaMessage }>(`${this.endpoint()}/send-template`, {
          to: waId,
          template_name: tpl.name,
          language: tpl.language,
          components,
          preview,
        });
        this.shouldScrollBottom = true;
        this.set({
          sending: false,
          showTemplates: false,
          windowClosedDraft: '',
          tplVars: {},
          messages: [...this.state.messages, res.message],
        });
        this.emit('the-whatsapp-sent', { wa_id: waId, message: res.message });
      } catch (err) {
        this.set({ sending: false, error: err instanceof Error ? err.message : String(err) });
      }
    },
    sendMsg: () => this.sendDraft(false),
    forceSend: async () => {
      if (this.state.windowClosedDraft) this.state.draft = this.state.windowClosedDraft;
      await this.sendDraft(true);
    },
    pickFile: () => {
      this.root.querySelector<HTMLInputElement>('[data-file-input="1"]')?.click();
    },
    clearFile: () => this.set({ attachment: null }),
    toggleCallMenu: () => this.set({ showCallMenu: !this.state.showCallMenu }),
    initiateCall: async () => {
      const waId = this.state.selectedWaId;
      if (!waId) return;
      this.set({ sending: true, showCallMenu: false, error: '', notice: '' });
      try {
        const res = await this.api().post<{ message: WaMessage }>(`${this.endpoint()}/call/initiate`, { to: waId });
        this.shouldScrollBottom = true;
        this.set({
          sending: false,
          notice: 'Outbound WhatsApp voice call initiated.',
          messages: res.message ? [...this.state.messages, res.message] : this.state.messages,
        });
      } catch (err) {
        this.set({ sending: false, error: err instanceof Error ? err.message : String(err) });
      }
    },
    sendCallButton: async () => {
      const waId = this.state.selectedWaId;
      if (!waId) return;
      this.set({ sending: true, showCallMenu: false, error: '', notice: '' });
      try {
        const res = await this.api().post<{ message: WaMessage }>(`${this.endpoint()}/call/button`, { to: waId });
        this.shouldScrollBottom = true;
        this.set({
          sending: false,
          notice: 'Voice call request button sent.',
          messages: res.message ? [...this.state.messages, res.message] : this.state.messages,
        });
      } catch (err) {
        this.set({ sending: false, error: err instanceof Error ? err.message : String(err) });
      }
    },
    toggleUnsub: async () => {
      const waId = this.state.selectedWaId;
      if (!waId) return;
      const cur = this.state.contacts.find((c) => c.wa_id === waId);
      const nextUnsub = cur?.unsubscribed ? 0 : 1;
      try {
        await this.api().post(`${this.endpoint()}/contact/${encodeURIComponent(waId)}`, { unsubscribed: nextUnsub });
        const nextContacts = cur
          ? this.state.contacts.map((c) => (c.wa_id === waId ? { ...c, unsubscribed: nextUnsub } : c))
          : [...this.state.contacts, { wa_id: waId, unsubscribed: nextUnsub }];
        this.set({
          contacts: nextContacts,
          notice: nextUnsub ? 'Contact marked as unsubscribed.' : 'Contact resubscribed.',
        });
      } catch (err) {
        this.set({ error: err instanceof Error ? err.message : String(err) });
      }
    },
    retryOffline: () => this.syncOfflineQueue(),
    setFilter: (el: HTMLElement) => {
      this.set({ repliedFilter: (el as HTMLSelectElement).value as any });
    },
    setSearch: (el: HTMLElement) => {
      this.state.search = (el as HTMLInputElement).value;
      // Re-render list without stealing search input focus
      const val = this.state.search;
      const pos = (el as HTMLInputElement).selectionStart ?? val.length;
      this.render();
      const next = this.root.querySelector<HTMLInputElement>('[data-search="1"]');
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    },
    toggleExcludeUnsub: (el: HTMLElement) => {
      this.set({ excludeUnsubscribed: (el as HTMLInputElement).checked });
    },
  };

  protected override render() {
    super.render();
    if (this.shouldScrollBottom) {
      this.shouldScrollBottom = false;
      const thread = this.root.querySelector<HTMLElement>('[data-thread="1"]');
      if (thread) thread.scrollTop = thread.scrollHeight;
    }
  }

  private selectedTemplate(): WaTemplate | undefined {
    return this.state.templates.find((t) => `${t.name}::${t.language}` === this.state.selectedTplKey);
  }

  private filteredConversations(all: WaConversation[]): WaConversation[] {
    const q = this.state.search.trim().toLowerCase();
    return all.filter((c) => {
      if (this.state.excludeUnsubscribed && c.unsubscribed) return false;
      if (this.state.repliedFilter === 'replied' && !c.hasReplied) return false;
      if (this.state.repliedFilter === 'not_replied' && c.hasReplied) return false;
      if (this.state.repliedFilter === 'unread' && c.unreadCount === 0) return false;
      if (q) {
        const hay = `${c.displayName} ${c.wa_id} ${c.lastMsg}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  protected override styles(): string {
    return `
      .shell { display: grid; grid-template-columns: 320px 1fr; height: 640px; max-height: 78vh; border: 1px solid var(--_border); border-radius: var(--_radius); overflow: hidden; background: var(--_surface); box-shadow: var(--_shadow); }
      .pane-left { display: flex; flex-direction: column; border-right: 1px solid var(--_border); background: var(--_surface); min-height: 0; }
      .pane-right { display: flex; flex-direction: column; background: var(--_surface-2); min-height: 0; position: relative; }
      .left-top { padding: 10px; border-bottom: 1px solid var(--_border); display: flex; flex-direction: column; gap: 8px; }
      .conv-list { flex: 1; overflow-y: auto; }
      .conv { display: flex; gap: 10px; padding: 10px 12px; border-bottom: 1px solid var(--_border); cursor: pointer; align-items: flex-start; text-align: left; width: 100%; border-radius: 0; border-left: 3px solid transparent; border-right: 0; border-top: 0; background: transparent; }
      .conv:hover { background: var(--_surface-2); }
      .conv.active { background: color-mix(in srgb, var(--_primary) 8%, var(--_surface)); border-left-color: var(--_primary); }
      .avatar { width: 38px; height: 38px; border-radius: 999px; background: color-mix(in srgb, var(--_primary) 14%, var(--_surface)); color: var(--_primary); font-weight: 700; font-size: 13px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .conv-meta { min-width: 0; flex: 1; }
      .conv-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
      .conv-name { font-weight: 600; font-size: 13px; color: var(--_text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .conv-time { font-size: 11px; color: var(--_muted); flex-shrink: 0; }
      .conv-prev { font-size: 12px; color: var(--_muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; display: flex; align-items: center; gap: 4px; }
      .unread-pill { background: #16a34a; color: #fff; font-size: 10px; font-weight: 700; border-radius: 999px; padding: 1px 6px; flex-shrink: 0; }
      .chat-hdr { padding: 10px 14px; background: var(--_surface); border-bottom: 1px solid var(--_border); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
      .win-pill { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; }
      .win-open { background: color-mix(in srgb, var(--_good) 14%, transparent); color: var(--_good); }
      .win-closed { background: color-mix(in srgb, var(--_warn) 14%, transparent); color: var(--_warn); }
      .thread { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
      .bubble-wrap { display: flex; flex-direction: column; max-width: 78%; }
      .bubble-wrap.in { align-self: flex-start; }
      .bubble-wrap.out { align-self: flex-end; }
      .bubble { padding: 8px 12px; border-radius: 12px; font-size: 13px; line-height: 1.45; white-space: pre-wrap; word-break: break-word; border: 1px solid var(--_border); }
      .bubble-wrap.in .bubble { background: var(--_surface); border-bottom-left-radius: 4px; }
      .bubble-wrap.out .bubble { background: color-mix(in srgb, var(--_primary) 11%, var(--_surface)); border-color: color-mix(in srgb, var(--_primary) 24%, var(--_border)); border-bottom-right-radius: 4px; }
      .bubble-foot { display: flex; align-items: center; justify-content: flex-end; gap: 5px; font-size: 10px; color: var(--_muted); margin-top: 3px; }
      .tpl-tag { display: inline-block; font-size: 10px; font-weight: 600; padding: 1px 6px; border-radius: 4px; background: var(--_surface-2); border: 1px solid var(--_border); margin-bottom: 4px; color: var(--_muted); }
      .media-img { max-width: 240px; max-height: 220px; border-radius: 8px; display: block; margin-bottom: 4px; }
      .composer { padding: 10px 12px; background: var(--_surface); border-top: 1px solid var(--_border); display: flex; flex-direction: column; gap: 6px; }
      .composer-row { display: flex; gap: 8px; align-items: flex-end; }
      .composer textarea { min-height: 40px; max-height: 110px; resize: none; }
      .drawer { padding: 10px 12px; background: var(--_surface); border-top: 1px solid var(--_border); max-height: 240px; overflow-y: auto; }
      .empty-chat { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 24px; text-align: center; color: var(--_muted); }
      .modal-bg { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.5); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; }
      .modal { background: var(--_surface); border: 1px solid var(--_border); border-radius: var(--_radius); max-width: 520px; width: 100%; max-height: 85vh; overflow-y: auto; padding: 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.25); }
      .back-btn { display: none; }
      @media (max-width: 820px) {
        .shell { grid-template-columns: 1fr; }
        .shell.has-chat .pane-left { display: none; }
        .shell:not(.has-chat) .pane-right { display: none; }
        .back-btn { display: inline-flex; }
      }
    `;
  }

  private renderThreadMessage(m: WaMessage): string {
    const side = m.received ? 'in' : 'out';
    const st = statusOfMessage(m);
    const mediaUrl = m.id > 0 ? this.api().url(`${this.endpoint()}/media/${m.id}`) : '';
    let mediaHtml = '';
    if (m.media_id || m.file_ref) {
      if (m.media_type === 'image' || /\.(png|jpe?g|webp|gif)$/i.test(m.filename || '')) {
        mediaHtml = `<a href="${esc(mediaUrl)}" target="_blank" rel="noopener"><img class="media-img" src="${esc(mediaUrl)}" alt="${esc(m.filename || 'Image')}"></a>`;
      } else if (m.media_type === 'audio' || /\.(ogg|mp3|wav|m4a)$/i.test(m.filename || '')) {
        mediaHtml = `<audio controls src="${esc(mediaUrl)}" style="max-width:240px;margin-bottom:4px;"></audio>`;
      } else {
        mediaHtml = `<div style="margin-bottom:4px;"><a href="${esc(mediaUrl)}" target="_blank" rel="noopener" style="color:var(--_link);font-weight:600;">📎 ${esc(m.filename || 'Download attachment')}</a></div>`;
      }
    }

    return `
      <div class="bubble-wrap ${side}">
        <div class="bubble">
          ${m.template_name ? `<div class="tpl-tag">Template: ${esc(m.template_name)}</div>` : ''}
          ${mediaHtml}
          ${m.msg ? `<div>${esc(m.msg)}</div>` : ''}
          ${m.error_text ? `<div class="bad" style="font-size:11px;margin-top:4px;">${esc(m.error_text)}</div>` : ''}
          <div class="bubble-foot">
            <span>${esc(when(m.created_at) || 'Just now')}</span>
            ${!m.received ? statusSvg(st, 13) : ''}
          </div>
        </div>
      </div>
    `;
  }

  private renderModals(): string {
    if (this.state.showStatusGuide) {
      return `
        <div class="modal-bg">
          <div class="modal stack">
            <div class="row">
              <h3 class="spread">WhatsApp Message Status Guide</h3>
              <button type="button" data-action="closeStatusGuide">Close</button>
            </div>
            <div class="stack">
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
          </div>
        </div>
      `;
    }

    if (this.state.showNewChat) {
      return `
        <div class="modal-bg">
          <div class="modal stack">
            <div class="row">
              <h3 class="spread">Start New WhatsApp Chat</h3>
              <button type="button" data-action="closeNewChat">Close</button>
            </div>
            <div class="field-grid">
              <label>WhatsApp Number
                <input type="tel" data-model="newChatPhone" value="${esc(this.state.newChatPhone)}" placeholder="98765 43210 or +44...">
              </label>
              <label>Contact Name (optional)
                <input type="text" data-model="newChatName" value="${esc(this.state.newChatName)}" placeholder="Customer name">
              </label>
            </div>
            <div class="row">
              <button type="button" class="primary" data-action="startNewChat">Open Chat</button>
            </div>
            ${
              this.state.contacts.length
                ? `
              <div class="stack">
                <div class="section-head">Book Customers & Contacts</div>
                <div style="max-height:200px;overflow-y:auto;border:1px solid var(--_border);border-radius:8px;">
                  ${this.state.contacts
                    .slice(0, 50)
                    .map(
                      (c) => `
                    <button type="button" class="conv" data-action="pickContactForChat" data-wa="${esc(c.wa_id)}">
                      <div class="avatar">${esc(initials(c.name || c.wa_id))}</div>
                      <div class="conv-meta">
                        <div class="conv-name">${esc(c.name || `+${c.wa_id}`)}</div>
                        <div class="conv-prev">+${esc(c.wa_id)}</div>
                      </div>
                    </button>
                  `,
                    )
                    .join('')}
                </div>
              </div>`
                : ''
            }
          </div>
        </div>
      `;
    }

    return '';
  }

  protected override view(): string {
    const {
      configured,
      messages,
      contacts,
      selectedWaId,
      search,
      repliedFilter,
      excludeUnsubscribed,
      limit,
      loading,
      error,
      notice,
      windowClosedDraft,
      showTemplates,
      showCallMenu,
      offlineQueue,
      online,
      attachment,
      sending,
    } = this.state;

    const allConvs = buildConversations(messages, contacts);
    const filtered = this.filteredConversations(allConvs);
    const visibleConvs = filtered.slice(0, limit);
    const activeConv = selectedWaId
      ? allConvs.find((c) => c.wa_id === selectedWaId) ?? {
          wa_id: selectedWaId,
          displayName: contacts.find((c) => c.wa_id === selectedWaId)?.name || `+${selectedWaId}`,
          client_id: null,
          unsubscribed: false,
          lastMsg: '',
          lastTimestamp: 0,
          lastAt: '',
          lastStatus: 'sent' as const,
          lastReceived: false,
          unreadCount: 0,
          hasReplied: false,
          lastInboundAt: null,
          windowOpen: false,
        }
      : null;

    const activeMsgs: WaMessage[] = selectedWaId
      ? [
          ...messages.filter((m) => m.wa_id === selectedWaId),
          ...offlineQueue
            .filter((q) => q.wa_id === selectedWaId)
            .map((q, idx) => ({
              id: -(idx + 1),
              wa_id: q.wa_id,
              received: 0,
              read: 0,
              status: 'pending',
              msg: q.msg,
              created_at: q.created_at,
              offline_queued: true,
            })),
        ]
      : [];

    const activeTpl = this.selectedTemplate();
    const activeTplVars = activeTpl ? extractTemplateVars(activeTpl) : [];

    return `
      <div class="stack">
        ${
          !configured
            ? `<div class="notice info">WhatsApp Cloud API is not connected for this book yet. Connect your token & Phone Number ID in <strong>API Settings</strong> to send and receive messages.</div>`
            : ''
        }
        ${
          offlineQueue.length
            ? `<div class="notice info row">
                <span class="spread">${online ? 'Back online.' : 'Offline.'} ${offlineQueue.length} message(s) queued.</span>
                <button type="button" class="mini-btn" data-action="retryOffline">Retry Queue</button>
              </div>`
            : ''
        }
        ${notice ? `<div class="notice ok">${esc(notice)}</div>` : ''}
        ${error ? `<div class="notice error">${esc(error)}</div>` : ''}

        <div class="shell ${selectedWaId ? 'has-chat' : ''}">
          <div class="pane-left">
            <div class="left-top">
              <div class="row">
                <strong class="spread">Chats (${filtered.length})</strong>
                <button type="button" class="mini-btn" data-action="openStatusGuide" title="Status guide">? Status</button>
                <button type="button" class="mini-btn" data-action="openNewChat">+ New Chat</button>
                <button type="button" class="mini-btn" data-action="refresh">Refresh</button>
              </div>
              <input type="search" data-search="1" value="${esc(search)}" placeholder="Search name, phone, message…">
              <div class="row">
                <select data-control="repliedFilter" style="flex:1;padding:5px 8px;font-size:12px;">
                  <option value="all"${repliedFilter === 'all' ? ' selected' : ''}>All chats</option>
                  <option value="replied"${repliedFilter === 'replied' ? ' selected' : ''}>Replied</option>
                  <option value="not_replied"${repliedFilter === 'not_replied' ? ' selected' : ''}>Outbound only</option>
                  <option value="unread"${repliedFilter === 'unread' ? ' selected' : ''}>Unread</option>
                </select>
                <label class="checkbox-row" style="font-size:11px;white-space:nowrap;">
                  <input type="checkbox" data-control="excludeUnsub" ${excludeUnsubscribed ? 'checked' : ''}> Hide unsub
                </label>
              </div>
            </div>

            <div class="conv-list">
              ${
                loading
                  ? `<div class="muted" style="padding:16px;">Loading conversations…</div>`
                  : visibleConvs.length === 0
                    ? `<div class="muted" style="padding:18px;text-align:center;">No conversations yet. Click <strong>+ New Chat</strong> to message a customer.</div>`
                    : visibleConvs
                        .map(
                          (c) => `
                        <button type="button" class="conv ${c.wa_id === selectedWaId ? 'active' : ''}" data-action="selectChat" data-wa="${esc(c.wa_id)}">
                          <div class="avatar">${esc(initials(c.displayName))}</div>
                          <div class="conv-meta">
                            <div class="conv-top">
                              <span class="conv-name">${esc(c.displayName)}${c.unsubscribed ? ' (Unsub)' : ''}</span>
                              <span class="conv-time">${esc(when(c.lastAt))}</span>
                            </div>
                            <div class="conv-prev">
                              ${!c.lastReceived && c.lastAt ? statusSvg(c.lastStatus, 12) : ''}
                              <span style="overflow:hidden;text-overflow:ellipsis;flex:1;">${esc(c.lastMsg)}</span>
                              ${c.unreadCount > 0 ? `<span class="unread-pill">${c.unreadCount}</span>` : ''}
                            </div>
                          </div>
                        </button>
                      `,
                        )
                        .join('')
              }
              ${
                filtered.length > visibleConvs.length
                  ? `<div style="padding:10px;text-align:center;"><button type="button" data-action="moreConversations">Show more (${filtered.length - visibleConvs.length} more)</button></div>`
                  : ''
              }
            </div>
          </div>

          <div class="pane-right">
            ${
              activeConv
                ? `
              <div class="chat-hdr">
                <div class="row" style="min-width:0;">
                  <button type="button" class="back-btn mini-btn" data-action="backToList">← Chats</button>
                  <div class="avatar">${esc(initials(activeConv.displayName))}</div>
                  <div style="min-width:0;">
                    <div style="font-weight:700;font-size:14px;">${esc(activeConv.displayName)}</div>
                    <div class="muted">+${esc(activeConv.wa_id)}</div>
                  </div>
                </div>
                <div class="row">
                  <span class="win-pill ${activeConv.windowOpen ? 'win-open' : 'win-closed'}">
                    ${activeConv.windowOpen ? '24h Window Open' : '24h Window Closed'}
                  </span>
                  <button type="button" class="mini-btn" data-action="toggleTemplates">${showTemplates ? 'Hide Templates' : 'Templates'}</button>
                  <button type="button" class="mini-btn" data-action="toggleCallMenu">📞 Call</button>
                  <button type="button" class="mini-btn" data-action="toggleUnsub">${activeConv.unsubscribed ? 'Resubscribe' : 'Unsubscribe'}</button>
                </div>
              </div>

              ${
                showCallMenu
                  ? `<div class="soft row" style="margin:8px 12px 0;justify-content:space-between;">
                      <span class="muted">WhatsApp Voice Call with +${esc(activeConv.wa_id)}</span>
                      <div class="row">
                        <button type="button" class="mini-btn" data-action="initiateCall" ${sending ? 'disabled' : ''}>Start Voice Call</button>
                        <button type="button" class="mini-btn" data-action="sendCallButton" ${sending ? 'disabled' : ''}>Send Call Request Button</button>
                      </div>
                    </div>`
                  : ''
              }

              <div class="thread" data-thread="1">
                ${
                  activeMsgs.length === 0
                    ? `<div class="empty-chat">No messages with +${esc(activeConv.wa_id)} yet. Send a template or message below.</div>`
                    : activeMsgs.map((m) => this.renderThreadMessage(m)).join('')
                }
              </div>

              ${
                windowClosedDraft
                  ? `<div class="notice error row" style="margin:0 12px 8px;">
                      <span class="spread">24-hour free-text window is closed for this customer.</span>
                      <button type="button" class="mini-btn" data-action="toggleTemplates">Pick Approved Template</button>
                      <button type="button" class="mini-btn" data-action="forceSend">Force Send Anyway</button>
                    </div>`
                  : ''
              }

              ${
                showTemplates
                  ? `<div class="drawer stack">
                      <div class="row">
                        <strong class="spread">Send Approved Template</strong>
                        <button type="button" class="mini-btn" data-action="toggleTemplates">Close</button>
                      </div>
                      ${
                        this.state.templates.length === 0
                          ? `<div class="muted">No approved templates found (make sure WABA ID is set in API Settings).</div>`
                          : `
                        <select data-control="pickTpl">
                          ${this.state.templates
                            .map((t) => {
                              const k = `${t.name}::${t.language}`;
                              return `<option value="${esc(k)}"${k === this.state.selectedTplKey ? ' selected' : ''}>${esc(t.name)} (${esc(t.language)} · ${esc(t.category)})</option>`;
                            })
                            .join('')}
                        </select>
                        ${
                          activeTplVars.length
                            ? `<div class="field-grid">
                                ${activeTplVars
                                  .map(
                                    (v) => `
                                  <label>${esc(v.label)}
                                    <input type="text" data-tpl-var="${esc(v.key)}" value="${esc(this.state.tplVars[v.key] ?? '')}" placeholder="Value">
                                  </label>
                                `,
                                  )
                                  .join('')}
                              </div>`
                            : ''
                        }
                        ${activeTpl ? `<div class="soft muted" style="white-space:pre-wrap;">${esc(renderTemplatePreview(activeTpl, this.state.tplVars))}</div>` : ''}
                        <div class="row">
                          <button type="button" class="primary" data-action="sendSelectedTemplate" ${sending ? 'disabled' : ''}>Send Template</button>
                        </div>
                      `
                      }
                    </div>`
                  : ''
              }

              <div class="composer">
                <input type="file" data-file-input="1" style="display:none;">
                ${
                  attachment
                    ? `<div class="row soft" style="padding:5px 8px;">
                        <span class="spread" style="font-size:12px;">📎 ${esc(attachment.name)} (${Math.round(attachment.size / 1024)} KB)</span>
                        <button type="button" class="mini-btn" data-action="clearFile">Remove</button>
                      </div>`
                    : ''
                }
                <div class="composer-row">
                  <button type="button" data-action="pickFile" title="Attach image, PDF, audio or document" ${sending ? 'disabled' : ''}>📎</button>
                  <textarea data-composer="1" data-model="draft" placeholder="${
                    attachment ? 'Optional caption…' : 'Type a WhatsApp message (Enter to send, Shift+Enter for newline)…'
                  }">${esc(this.state.draft)}</textarea>
                  <button type="button" class="primary" data-action="sendMsg" ${sending ? 'disabled' : ''}>${sending ? 'Sending…' : 'Send'}</button>
                </div>
              </div>
            `
                : `
              <div class="empty-chat">
                <strong>Select a conversation</strong>
                <div class="muted">Choose a customer from the left or start a new WhatsApp chat.</div>
                <button type="button" class="primary" data-action="openNewChat">+ Start New Chat</button>
              </div>
            `
            }
          </div>
        </div>
        ${this.renderModals()}
      </div>
    `;
  }
}

define('the-whatsapp-inbox', TheWhatsappInbox);
