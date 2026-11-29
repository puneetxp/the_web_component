// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TheApi } from '../src/core/api';
import { localDate, when } from '../src/core/the-element';
import { THEME_CSS } from '../src/core/theme';

describe('core helpers', () => {
  it('when() formats a date and is empty for missing or bad input', () => {
    expect(when('2026-11-23T10:07:00Z')).toMatch(/23/);
    expect(when(null)).toBe('');
    expect(when('not a date')).toBe('');
  });

  it('localDate() uses the local calendar day, not the UTC one', () => {
    // 00:30 local on 24 Nov is still 23 Nov in UTC for any zone east of UTC.
    expect(localDate(new Date(2026, 10, 24, 0, 30))).toBe('2026-11-24');
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('components can shrink to a narrow parent and stay readable in dark mode', () => {
    expect(THEME_CSS).toContain('min-width: 0');
    expect(THEME_CSS).toContain('--the-link-dark');
    expect(THEME_CSS).toContain('--the-good-dark');
  });
});

describe('TheApi', () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (body: string, status = 200) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));

  it('a GET that answers 200 with nothing or with HTML is an error, not null', async () => {
    const api = new TheApi('');
    reply('');
    await expect(api.get('/api/x/campaign/v1/templates?a=1')).rejects.toThrow('/api/x/campaign/v1/templates sent an empty answer (HTTP 200)');
    reply('<html><body>Fatal error: out of memory</body></html>');
    await expect(api.get('/api/x/v1/templates')).rejects.toThrow('not JSON: Fatal error: out of memory');
  });

  it('JSON still comes through; an empty answer to a write is fine', async () => {
    const api = new TheApi('');
    reply('{"templates":[]}');
    await expect(api.get('/v1/templates')).resolves.toEqual({ templates: [] });
    reply('', 200);
    await expect(api.delete('/v1/suppressions/a%40b.in')).resolves.toBeNull();
  });
});
