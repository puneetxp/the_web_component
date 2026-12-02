import { esc } from '../core/the-element';

export type WaStatusKey = 'read' | 'delivered' | 'sent' | 'pending' | 'failed' | 'unread';

export interface WaFieldView {
  key: string;
  label: string;
  secret: boolean;
  hint?: string;
  options?: string[];
  set: boolean;
  hint_value: string;
}

export interface WaSettingsResponse {
  configured: boolean;
  readable: boolean;
  webhook_url: string;
  otp_template: string;
  calling_enabled: boolean;
  whatsapp: { fields: WaFieldView[]; updated_at: string | null; updated_by: number | null };
  telegram: { fields: WaFieldView[]; updated_at: string | null; updated_by: number | null };
}

export interface WaMessage {
  id: number;
  book_id?: number;
  wa_id: string;
  wamid?: string | null;
  context_id?: string | null;
  received: number;
  status?: string;
  read: number;
  error_text?: string | null;
  msg?: string | null;
  media_id?: string | null;
  media_type?: string | null;
  filename?: string | null;
  file_ref?: string | null;
  template_name?: string | null;
  template_data?: string | null;
  client_id?: number | null;
  user_id?: number | null;
  created_at: string;
  updated_at?: string;
  offline_queued?: boolean;
}

export interface WaContact {
  wa_id: string;
  name?: string | null;
  client_id?: number | null;
  unsubscribed?: number;
}

export interface WaConversation {
  wa_id: string;
  displayName: string;
  client_id: number | null;
  unsubscribed: boolean;
  lastMsg: string;
  lastTimestamp: number;
  lastAt: string;
  lastStatus: WaStatusKey;
  lastReceived: boolean;
  unreadCount: number;
  hasReplied: boolean;
  lastInboundAt: string | null;
  windowOpen: boolean;
}

export interface WaTemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS' | string;
  format?: string;
  text?: string;
  buttons?: { type: string; text?: string; url?: string; phone_number?: string }[];
  example?: Record<string, unknown>;
}

export interface WaTemplate {
  id?: string;
  name: string;
  status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED' | string;
  category: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION' | string;
  language: string;
  components?: WaTemplateComponent[];
}

export interface WaCall {
  id: number;
  wa_id: string;
  call_id?: string | null;
  direction: string;
  status: string;
  duration_sec: number;
  note?: string | null;
  created_at: string;
}

export interface WaStatusMeta {
  key: WaStatusKey;
  label: string;
  badgeLabel: string;
  shortDescription: string;
  detailedDescription: string;
  color: string;
}

export const WA_STATUS_META: Record<WaStatusKey, WaStatusMeta> = {
  read: {
    key: 'read',
    label: 'Read',
    badgeLabel: 'Read',
    shortDescription: 'Read by recipient',
    detailedDescription: 'The recipient has opened the WhatsApp conversation and viewed this message (double blue ticks).',
    color: '#0ea5e9',
  },
  delivered: {
    key: 'delivered',
    label: 'Delivered',
    badgeLabel: 'Delivered',
    shortDescription: 'Delivered to recipient device',
    detailedDescription: 'The message reached the recipient device via WhatsApp Cloud API (double slate ticks).',
    color: '#64748b',
  },
  sent: {
    key: 'sent',
    label: 'Sent',
    badgeLabel: 'Sent',
    shortDescription: 'Transmitted to WhatsApp cloud',
    detailedDescription: 'Accepted by Meta WhatsApp Cloud servers and on its way to the recipient (single tick).',
    color: '#71717a',
  },
  pending: {
    key: 'pending',
    label: 'Pending',
    badgeLabel: 'Pending',
    shortDescription: 'Queued for dispatch',
    detailedDescription: 'Queued locally or offline and waiting to be transmitted when network connectivity resumes.',
    color: '#d97706',
  },
  failed: {
    key: 'failed',
    label: 'Failed',
    badgeLabel: 'Failed',
    shortDescription: 'Rejected by WhatsApp',
    detailedDescription: 'Delivery failed (for example outside the 24-hour window or invalid number). Open details to inspect error.',
    color: '#dc2626',
  },
  unread: {
    key: 'unread',
    label: 'Unread Inbound',
    badgeLabel: 'Unread',
    shortDescription: 'Inbound message awaiting review',
    detailedDescription: 'New incoming customer message awaiting reply.',
    color: '#059669',
  },
};

export const ALL_WA_STATUSES: WaStatusMeta[] = [
  WA_STATUS_META.read,
  WA_STATUS_META.delivered,
  WA_STATUS_META.sent,
  WA_STATUS_META.pending,
  WA_STATUS_META.failed,
  WA_STATUS_META.unread,
];

export function statusOfMessage(m: WaMessage): WaStatusKey {
  if (m.offline_queued || m.status === 'pending') return 'pending';
  if (m.status === 'failed') return 'failed';
  if (m.received) return m.read ? 'read' : 'unread';
  if (m.read || m.status === 'read') return 'read';
  if (m.status === 'delivered') return 'delivered';
  return 'sent';
}

export function statusSvg(status: WaStatusKey, size = 14): string {
  const color = WA_STATUS_META[status]?.color || '#64748b';
  if (status === 'read' || status === 'delivered') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>`;
  }
  if (status === 'sent') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;
  }
  if (status === 'pending') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`;
  }
  if (status === 'failed') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="${color}"/></svg>`;
}

export function normalizePhone(raw: string): string {
  const digits = String(raw ?? '').replace(/[^\d]/g, '');
  if (digits.length === 10) return '91' + digits;
  return digits;
}

export function parseTs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const t = new Date(String(iso).replace(' ', 'T')).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function windowIsOpen(lastInboundAt: string | null | undefined, nowMs = Date.now()): boolean {
  const ts = parseTs(lastInboundAt);
  return ts > 0 && nowMs - ts <= 24 * 60 * 60 * 1000;
}

export function buildConversations(messages: WaMessage[], contacts: WaContact[]): WaConversation[] {
  const contactMap = new Map<string, WaContact>();
  for (const c of contacts) {
    if (c?.wa_id) contactMap.set(String(c.wa_id), c);
  }

  const acc = new Map<
    string,
    {
      last: WaMessage | null;
      lastTs: number;
      lastInboundAt: string | null;
      lastInboundTs: number;
      unreadCount: number;
      hasReplied: boolean;
    }
  >();

  for (const m of messages) {
    const wa = String(m.wa_id || '');
    if (!wa) continue;
    const ts = parseTs(m.created_at);
    let entry = acc.get(wa);
    if (!entry) {
      entry = { last: null, lastTs: -1, lastInboundAt: null, lastInboundTs: -1, unreadCount: 0, hasReplied: false };
      acc.set(wa, entry);
    }
    if (ts >= entry.lastTs) {
      entry.last = m;
      entry.lastTs = ts;
    }
    if (m.received) {
      entry.hasReplied = true;
      if (!m.read) entry.unreadCount++;
      if (ts >= entry.lastInboundTs) {
        entry.lastInboundTs = ts;
        entry.lastInboundAt = m.created_at;
      }
    }
  }

  // Ensure saved contacts with no messages yet also appear if needed
  for (const [wa] of contactMap.entries()) {
    if (!acc.has(wa)) {
      acc.set(wa, { last: null, lastTs: 0, lastInboundAt: null, lastInboundTs: 0, unreadCount: 0, hasReplied: false });
    }
  }

  const out: WaConversation[] = [];
  for (const [wa, entry] of acc.entries()) {
    const ct = contactMap.get(wa);
    const last = entry.last;
    const preview = last
      ? last.msg || (last.template_name ? `Template: ${last.template_name}` : '') || (last.filename ? `File: ${last.filename}` : '')
      : 'No messages yet';
    out.push({
      wa_id: wa,
      displayName: (ct?.name || '').trim() || `+${wa}`,
      client_id: ct?.client_id ?? last?.client_id ?? null,
      unsubscribed: Boolean(ct?.unsubscribed),
      lastMsg: preview,
      lastTimestamp: entry.lastTs,
      lastAt: last?.created_at || '',
      lastStatus: last ? statusOfMessage(last) : 'sent',
      lastReceived: Boolean(last?.received),
      unreadCount: entry.unreadCount,
      hasReplied: entry.hasReplied,
      lastInboundAt: entry.lastInboundAt,
      windowOpen: windowIsOpen(entry.lastInboundAt),
    });
  }

  return out.sort((a, b) => b.lastTimestamp - a.lastTimestamp);
}

export interface TemplateVarContext {
  key: string;
  num: number;
  context: 'header' | 'body' | 'footer' | 'button_url';
  buttonIndex?: number;
  label: string;
}

export function extractTemplateVars(tpl: WaTemplate): TemplateVarContext[] {
  const out: TemplateVarContext[] = [];
  const seen = new Set<string>();
  const findNums = (txt?: string) => {
    const nums = new Set<number>();
    if (!txt) return [];
    for (const m of String(txt).matchAll(/\{\{(\d+)\}\}/g)) nums.add(Number(m[1]));
    return [...nums].sort((a, b) => a - b);
  };

  for (const c of tpl.components || []) {
    const type = String(c?.type || '').toUpperCase();
    if (type === 'HEADER' || type === 'BODY' || type === 'FOOTER') {
      const ctx = type.toLowerCase() as 'header' | 'body' | 'footer';
      for (const n of findNums(c.text)) {
        const key = `${ctx}:${n}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ key, num: n, context: ctx, label: `${type} {{${n}}}` });
        }
      }
    }
    if (type === 'BUTTONS' && Array.isArray(c.buttons)) {
      c.buttons.forEach((b, idx) => {
        for (const n of findNums(b?.url)) {
          const key = `button_url:${idx}:${n}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push({
              key,
              num: n,
              context: 'button_url',
              buttonIndex: idx,
              label: `Button "${b.text || idx + 1}" URL {{${n}}}`,
            });
          }
        }
      });
    }
  }
  return out;
}

export function buildTemplateComponents(tpl: WaTemplate, values: Record<string, string>): any[] {
  const vars = extractTemplateVars(tpl);
  const out: any[] = [];
  const byCtx = (ctx: TemplateVarContext['context']) => vars.filter((v) => v.context === ctx).sort((a, b) => a.num - b.num);

  const headerVars = byCtx('header');
  if (headerVars.length) {
    out.push({
      type: 'header',
      parameters: headerVars.map((v) => ({ type: 'text', text: values[v.key] ?? '' })),
    });
  }
  const bodyVars = byCtx('body');
  if (bodyVars.length) {
    out.push({
      type: 'body',
      parameters: bodyVars.map((v) => ({ type: 'text', text: values[v.key] ?? '' })),
    });
  }
  const btnVars = byCtx('button_url');
  for (const v of btnVars) {
    out.push({
      type: 'button',
      sub_type: 'url',
      index: String(v.buttonIndex ?? 0),
      parameters: [{ type: 'text', text: values[v.key] ?? '' }],
    });
  }
  return out;
}

export function renderTemplatePreview(tpl: WaTemplate, values: Record<string, string> = {}): string {
  const parts: string[] = [];
  const replaceVars = (txt: string, ctx: 'header' | 'body' | 'footer') =>
    txt.replace(/\{\{(\d+)\}\}/g, (_, n) => values[`${ctx}:${n}`] || `{{${n}}}`);
  for (const c of tpl.components || []) {
    const t = String(c.type || '').toUpperCase();
    if (t === 'HEADER' && c.text) parts.push(`*${replaceVars(c.text, 'header')}*`);
    if (t === 'BODY' && c.text) parts.push(replaceVars(c.text, 'body'));
    if (t === 'FOOTER' && c.text) parts.push(`_${replaceVars(c.text, 'footer')}_`);
  }
  if (!parts.length && tpl.category === 'AUTHENTICATION') {
    parts.push('{{1}} is your verification code.');
  }
  return parts.join('\n\n') || `Template: ${tpl.name}`;
}

export function initials(name: string): string {
  const clean = name.replace(/^\+/, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase() || 'WA';
}

export function copyButtonHtml(value: string, label = 'Copy'): string {
  return `<button type="button" class="mini-btn" data-action="copy" data-value="${esc(value)}">${esc(label)}</button>`;
}
