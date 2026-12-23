import { esc } from '../core/the-element';

/** GET {endpoint}/v1/sends/:id/content of the_campaign: what one mail said. */
export interface MailContent {
  subject: string;
  html: string;
  /** false: no copy was kept, so it was put together from today's template. */
  exact: boolean;
  status?: string;
}

/**
 * Subject and body of a sent mail. The frame is fully sandboxed (no scripts), and the base target
 * makes its links open a new window, which the sandbox refuses: nothing in the mail can be triggered.
 */
export function mailContentView(c: MailContent | null, error = ''): string {
  if (error) return `<div class="notice error">${esc(error)}</div>`;
  if (!c) return '<div class="muted">Loading the mail…</div>';
  const note = c.exact
    ? ''
    : c.status === 'queued'
    ? 'Not sent yet. This is how it looks with the template as it is now.'
    : 'No copy of this mail was kept. This is the template as it is now, so what was sent may have been different.';
  // Sticky and no wider than the screen: in a table that scrolls sideways on a phone the mail stays in view.
  return `<div class="stack" style="position:sticky;left:0;max-width:calc(100vw - 72px)">
    ${note ? `<div class="notice info">${note}</div>` : ''}
    <div><span class="muted">Subject:</span> <strong>${esc(c.subject)}</strong></div>
    <iframe title="Content of the mail" sandbox="" referrerpolicy="no-referrer" style="width:100%;height:460px;border:1px solid var(--_border);border-radius:8px;background:#fff" srcdoc="${
    esc('<base target="_blank">' + c.html)
  }"></iframe>
    <div class="muted">Links do not work here, and looking at it does not count as an open.</div></div>`;
}
