// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  createSampleSite,
  createSection,
  normalizeSite,
  SECTION_CATALOG,
  STARTER_TEMPLATES,
} from '../src/page-builder/schema';
import { renderPageBody, renderSectionHtml, renderStandaloneHtml } from '../src/page-builder/renderer';
import '../src/page-builder/the-page-builder';
import type { ThePageBuilder } from '../src/page-builder/the-page-builder';

describe('page-builder schema & renderer', () => {
  it('renders all 11 section types and escapes XSS in text fields', () => {
    const site = createSampleSite();
    for (const meta of SECTION_CATALOG) {
      const sec = createSection(meta.type);
      if (meta.type !== 'rich_html') {
        sec.data['heading'] = '<script>alert(1)</script>';
        sec.data['headline'] = '<img src=x onerror=alert(1)>';
      }
      const html = renderSectionHtml(sec, site);
      expect(html.length).toBeGreaterThan(20);
      if (meta.type !== 'rich_html') {
        expect(html).not.toContain('<script>alert(1)</script>');
        expect(html).not.toContain('<img src=x onerror=alert(1)>');
      }
    }
  });

  it('emits valid FAQPage JSON-LD for faq sections', () => {
    const site = createSampleSite();
    const faq = createSection('faq');
    const html = renderSectionHtml(faq, site);
    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(match).not.toBeNull();
    const parsed = JSON.parse(match![1]);
    expect(parsed['@type']).toBe('FAQPage');
    expect(parsed.mainEntity.length).toBeGreaterThan(0);
  });

  it('gates WhatsApp CTAs and floating button on whatsapp_direct.enable', () => {
    const site = createSampleSite();
    site.whatsapp_direct.enable = true;
    site.whatsapp_direct.floating_button = true;
    const onHtml = renderPageBody(site, site.pages[0]);
    expect(onHtml).toContain('wa.me/919876543210');
    expect(onHtml).toContain('sf-float-wa');

    site.whatsapp_direct.enable = false;
    const offHtml = renderPageBody(site, site.pages[0]);
    expect(offHtml).not.toContain('wa.me/');
    expect(offHtml).not.toContain('sf-float-wa');
  });

  it('normalizes partial site payloads and provides starter templates', () => {
    expect(STARTER_TEMPLATES.length).toBe(4);
    const norm = normalizeSite({ brand: { name: 'Custom Store' } });
    expect(norm.brand.name).toBe('Custom Store');
    expect(norm.pages.length).toBeGreaterThan(0);
  });

  it('exports complete standalone HTML with meta description', () => {
    const site = createSampleSite();
    const html = renderStandaloneHtml(site, 'home');
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('<title>Home — Rent or Buy Appliances</title>');
    expect(html).toContain('name="description"');
  });
});

describe('<the-page-builder>', () => {
  it('mounts, adds/reorders/hides/edits sections, supports undo/redo, and emits the-save', () => {
    const el = document.createElement('the-page-builder') as ThePageBuilder;
    document.body.appendChild(el);

    const initialCount = el.getSite().pages[0].sections.length;

    // Add a section via palette
    (el.shadowRoot!.querySelector('[data-action="toggle-palette"]') as HTMLElement).click();
    (el.shadowRoot!.querySelector('[data-action="add-section"][data-type="faq"]') as HTMLElement).click();
    expect(el.getSite().pages[0].sections.length).toBe(initialCount + 1);

    // Edit headline on first section
    (el.shadowRoot!.querySelector('[data-action="select-section"]') as HTMLElement).click();
    const headlineInput = el.shadowRoot!.querySelector('input[data-pb-sec="headline"]') as HTMLInputElement;
    expect(headlineInput).not.toBeNull();
    headlineInput.value = 'Updated Headline';
    headlineInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(el.getSite().pages[0].sections[0].data['headline']).toBe('Updated Headline');

    // Undo restores previous headline
    (el.shadowRoot!.querySelector('[data-action="undo"]') as HTMLElement).click();
    expect(el.getSite().pages[0].sections[0].data['headline']).not.toBe('Updated Headline');

    // Redo restores updated headline
    (el.shadowRoot!.querySelector('[data-action="redo"]') as HTMLElement).click();
    expect(el.getSite().pages[0].sections[0].data['headline']).toBe('Updated Headline');

    // Toggle hide on and back off
    const firstHide = el.shadowRoot!.querySelector('[data-action="toggle-hide"]') as HTMLElement;
    firstHide.click();
    expect(el.getSite().pages[0].sections[0].hidden).toBe(true);
    (el.shadowRoot!.querySelector('[data-action="toggle-hide"]') as HTMLElement).click();
    expect(el.getSite().pages[0].sections[0].hidden).toBe(false);

    // Export JSON & HTML
    const exported = JSON.parse(el.exportJson());
    expect(exported.version).toBe(1);
    expect(el.exportHtml('home')).toContain('Updated Headline');

    // Save event
    const saved: any[] = [];
    el.addEventListener('the-save', (e) => saved.push((e as CustomEvent).detail));
    (el.shadowRoot!.querySelector('[data-action="save"]') as HTMLElement).click();
    expect(saved.length).toBe(1);
    expect(saved[0].site.pages[0].sections[0].data['headline']).toBe('Updated Headline');

    el.remove();
  });
});
