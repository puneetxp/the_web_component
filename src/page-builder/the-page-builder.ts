import { define, esc, TheElement } from '../core/the-element';
import { renderPageBody, renderStandaloneHtml, SITE_CSS } from './renderer';
import {
  createSampleSite,
  createSection,
  normalizeSite,
  PageDocument,
  PageSection,
  SECTION_CATALOG,
  SectionType,
  SiteDocument,
  STARTER_TEMPLATES,
  uid,
} from './schema';

interface BuilderState {
  site: SiteDocument;
  activePageId: string;
  selectedSectionId: string | null;
  viewport: 'desktop' | 'tablet' | 'mobile';
  rightTab: 'section' | 'site';
  showAddPalette: boolean;
  undoStack: string[];
  redoStack: string[];
  draggedId: string | null;
  statusMsg: string;
  busy: boolean;
  error: string;
}

function cloneSite(site: SiteDocument): SiteDocument {
  return JSON.parse(JSON.stringify(site)) as SiteDocument;
}

export class ThePageBuilder extends TheElement<BuilderState> {
  protected state: BuilderState;

  constructor() {
    super();
    const site = createSampleSite();
    this.state = {
      site,
      activePageId: site.pages[0]?.id ?? 'page_home',
      selectedSectionId: site.pages[0]?.sections[0]?.id ?? null,
      viewport: 'desktop',
      rightTab: 'section',
      showAddPalette: false,
      undoStack: [],
      redoStack: [],
      draggedId: null,
      statusMsg: '',
      busy: false,
      error: '',
    };

    // Delegate field edits without re-rendering on every keystroke (keeps input focus)
    const onEdit = (e: Event) => {
      const el = e.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      const pageField = el?.dataset?.['pbPage'];
      const secField = el?.dataset?.['pbSec'];
      const itemIdx = el?.dataset?.['pbItemIdx'];
      const itemKey = el?.dataset?.['pbItemKey'];
      const sitePath = el?.dataset?.['pbSite'];
      const val =
        el instanceof HTMLInputElement && el.type === 'checkbox'
          ? el.checked
          : el instanceof HTMLInputElement && el.type === 'number'
            ? Number(el.value)
            : el.value;

      if (pageField) {
        const page = this.activePage();
        if (!page) return;
        this.pushHistory();
        (page as any)[pageField] = pageField === 'slug' ? String(val).replace(/^\/+/, '') : val;
        if (e.type === 'change') this.render();
        return;
      }

      if (sitePath) {
        this.pushHistory();
        const parts = sitePath.split('.');
        let target: any = this.state.site;
        for (let i = 0; i < parts.length - 1; i++) {
          if (!target[parts[i]] || typeof target[parts[i]] !== 'object') target[parts[i]] = {};
          target = target[parts[i]];
        }
        target[parts[parts.length - 1]] = val;
        if (e.type === 'change') this.refreshPreviewOnly();
        return;
      }

      if (secField) {
        const sec = this.selectedSection();
        if (!sec) return;
        this.pushHistory();
        if (itemIdx !== undefined && itemKey) {
          const list = Array.isArray(sec.data[secField]) ? sec.data[secField] : [];
          const idx = Number(itemIdx);
          if (itemKey === '__scalar__') {
            list[idx] = val;
          } else if (list[idx] && typeof list[idx] === 'object') {
            list[idx][itemKey] = val;
          }
          sec.data[secField] = list;
        } else {
          sec.data[secField] = val;
        }
        if (e.type === 'change') this.refreshPreviewOnly();
      }
    };

    this.root.addEventListener('input', onEdit);
    this.root.addEventListener('change', onEdit);

    // Drag & drop reorder in section stack
    this.root.addEventListener('dragstart', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-pb-drag-id]');
      if (el) this.state.draggedId = el.dataset['pbDragId'] ?? null;
    });
    this.root.addEventListener('dragover', (e) => {
      if ((e.target as HTMLElement).closest('[data-pb-drag-id]')) e.preventDefault();
    });
    this.root.addEventListener('drop', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-pb-drag-id]');
      const fromId = this.state.draggedId;
      const toId = target?.dataset['pbDragId'];
      this.state.draggedId = null;
      if (!fromId || !toId || fromId === toId) return;
      e.preventDefault();
      this.moveSectionTo(fromId, toId);
    });
  }

  protected override async init(): Promise<void> {
    const loadUrl = this.getAttribute('load-url');
    if (loadUrl) {
      this.set({ busy: true, error: '' });
      const data = await this.api().get<unknown>(loadUrl);
      this.loadSite(normalizeSite(data));
      this.set({ busy: false });
    }
  }

  public loadSite(site: SiteDocument): void {
    const clean = normalizeSite(site);
    this.set({
      site: clean,
      activePageId: clean.pages[0]?.id ?? '',
      selectedSectionId: clean.pages[0]?.sections[0]?.id ?? null,
      undoStack: [],
      redoStack: [],
      statusMsg: '',
      error: '',
    });
  }

  public getSite(): SiteDocument {
    return cloneSite(this.state.site);
  }

  public exportJson(): string {
    return JSON.stringify(this.state.site, null, 2);
  }

  public exportHtml(pageSlug?: string): string {
    const slug = pageSlug || this.activePage()?.slug || 'home';
    return renderStandaloneHtml(this.state.site, slug);
  }

  private activePage(): PageDocument | undefined {
    return (
      this.state.site.pages.find((p) => p.id === this.state.activePageId) ??
      this.state.site.pages[0]
    );
  }

  private selectedSection(): PageSection | undefined {
    const page = this.activePage();
    if (!page || !this.state.selectedSectionId) return undefined;
    return page.sections.find((s) => s.id === this.state.selectedSectionId);
  }

  private pushHistory(): void {
    const snap = JSON.stringify(this.state.site);
    const last = this.state.undoStack[this.state.undoStack.length - 1];
    if (snap === last) return;
    this.state.undoStack.push(snap);
    if (this.state.undoStack.length > 30) this.state.undoStack.shift();
    this.state.redoStack = [];
  }

  private refreshPreviewOnly(): void {
    const frame = this.root.querySelector<HTMLElement>('.pb-canvas-frame');
    const page = this.activePage();
    if (frame && page) {
      frame.innerHTML = renderPageBody(this.state.site, page, {
        editorMode: true,
        selectedId: this.state.selectedSectionId ?? undefined,
      });
    }
  }

  private moveSectionTo(fromId: string, toId: string): void {
    const page = this.activePage();
    if (!page) return;
    const fromIdx = page.sections.findIndex((s) => s.id === fromId);
    const toIdx = page.sections.findIndex((s) => s.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;
    this.pushHistory();
    const [moved] = page.sections.splice(fromIdx, 1);
    page.sections.splice(toIdx, 0, moved);
    this.render();
  }

  protected override actions: Record<string, (el: HTMLElement) => void | Promise<void>> = {
    'set-viewport': (el) => {
      const vp = (el.dataset['vp'] as BuilderState['viewport']) || 'desktop';
      this.set({ viewport: vp });
    },
    'set-right-tab': (el) => {
      const tab = el.dataset['tab'] === 'site' ? 'site' : 'section';
      this.set({ rightTab: tab });
    },
    'toggle-palette': () => {
      this.set({ showAddPalette: !this.state.showAddPalette });
    },
    'select-page': (el) => {
      const id = el.dataset['id'] || '';
      const page = this.state.site.pages.find((p) => p.id === id);
      if (!page) return;
      this.set({
        activePageId: page.id,
        selectedSectionId: page.sections[0]?.id ?? null,
      });
    },
    'add-page': () => {
      this.pushHistory();
      const n = this.state.site.pages.length + 1;
      const page: PageDocument = {
        id: uid('page'),
        slug: `page-${n}`,
        title: `New Page ${n}`,
        meta_description: '',
        sections: [createSection('hero'), createSection('whatsapp_banner')],
      };
      this.state.site.pages.push(page);
      this.set({
        activePageId: page.id,
        selectedSectionId: page.sections[0]?.id ?? null,
      });
    },
    'delete-page': () => {
      if (this.state.site.pages.length <= 1) return;
      this.pushHistory();
      const idx = this.state.site.pages.findIndex((p) => p.id === this.state.activePageId);
      if (idx >= 0) this.state.site.pages.splice(idx, 1);
      const next = this.state.site.pages[0];
      this.set({
        activePageId: next?.id ?? '',
        selectedSectionId: next?.sections[0]?.id ?? null,
      });
    },
    'apply-template': (el) => {
      const tpl = STARTER_TEMPLATES.find((t) => t.id === el.dataset['tpl']);
      const page = this.activePage();
      if (!tpl || !page) return;
      this.pushHistory();
      page.sections = tpl.build();
      this.set({
        selectedSectionId: page.sections[0]?.id ?? null,
        showAddPalette: false,
        statusMsg: `Applied "${tpl.name}"`,
      });
    },
    'add-section': (el) => {
      const type = el.dataset['type'] as SectionType;
      const page = this.activePage();
      if (!type || !page) return;
      this.pushHistory();
      const sec = createSection(type);
      page.sections.push(sec);
      this.set({
        selectedSectionId: sec.id,
        rightTab: 'section',
        showAddPalette: false,
      });
    },
    'select-section': (el) => {
      const id = el.dataset['id'] ?? el.dataset['pbSectionId'] ?? null;
      if (id) this.set({ selectedSectionId: id, rightTab: 'section' });
    },
    'move-section': (el) => {
      const id = el.dataset['id'];
      const dir = Number(el.dataset['dir'] || 0);
      const page = this.activePage();
      if (!id || !page) return;
      const idx = page.sections.findIndex((s) => s.id === id);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= page.sections.length) return;
      this.pushHistory();
      const [item] = page.sections.splice(idx, 1);
      page.sections.splice(next, 0, item);
      this.render();
    },
    'duplicate-section': (el) => {
      const id = el.dataset['id'];
      const page = this.activePage();
      if (!id || !page) return;
      const idx = page.sections.findIndex((s) => s.id === id);
      if (idx < 0) return;
      this.pushHistory();
      const copy = JSON.parse(JSON.stringify(page.sections[idx])) as PageSection;
      copy.id = uid(copy.type);
      page.sections.splice(idx + 1, 0, copy);
      this.set({ selectedSectionId: copy.id });
    },
    'toggle-hide': (el) => {
      const id = el.dataset['id'];
      const page = this.activePage();
      const sec = page?.sections.find((s) => s.id === id);
      if (!sec) return;
      this.pushHistory();
      sec.hidden = !sec.hidden;
      this.render();
    },
    'delete-section': (el) => {
      const id = el.dataset['id'];
      const page = this.activePage();
      if (!id || !page) return;
      this.pushHistory();
      page.sections = page.sections.filter((s) => s.id !== id);
      if (this.state.selectedSectionId === id) {
        this.state.selectedSectionId = page.sections[0]?.id ?? null;
      }
      this.render();
    },
    'add-list-item': (el) => {
      const sec = this.selectedSection();
      const field = el.dataset['field'];
      if (!sec || !field) return;
      this.pushHistory();
      const arr = Array.isArray(sec.data[field]) ? sec.data[field] : [];
      const defaults: Record<string, any> = {
        buttons: { label: 'New Button', href: '#', style: 'primary', action: 'link' },
        plans: { name: 'New Plan', price: '₹999', period: '/mo', deposit: '₹1,500 deposit', badge: '', cta: 'Book', href: '#rentals', highlight: false },
        items:
          sec.type === 'faq'
            ? { q: 'New question?', a: 'Answer here.' }
            : sec.type === 'testimonials'
              ? { name: 'Customer', city: 'Delhi', rating: 5, quote: 'Great service!' }
              : sec.type === 'steps'
                ? { step: String(arr.length + 1), title: 'Step title', text: 'Step details.' }
                : { icon: '✨', title: 'Benefit', text: 'Benefit description.' },
        bullets: 'New highlight point',
      };
      arr.push(defaults[field] ?? {});
      sec.data[field] = arr;
      this.render();
    },
    'remove-list-item': (el) => {
      const sec = this.selectedSection();
      const field = el.dataset['field'];
      const idx = Number(el.dataset['idx']);
      if (!sec || !field || !Array.isArray(sec.data[field])) return;
      this.pushHistory();
      sec.data[field].splice(idx, 1);
      this.render();
    },
    undo: () => {
      const prev = this.state.undoStack.pop();
      if (!prev) return;
      this.state.redoStack.push(JSON.stringify(this.state.site));
      const site = JSON.parse(prev) as SiteDocument;
      this.set({ site, statusMsg: 'Undid last change' });
    },
    redo: () => {
      const next = this.state.redoStack.pop();
      if (!next) return;
      this.state.undoStack.push(JSON.stringify(this.state.site));
      const site = JSON.parse(next) as SiteDocument;
      this.set({ site, statusMsg: 'Redid change' });
    },
    'export-json': () => {
      this.downloadFile('site.json', this.exportJson(), 'application/json');
      this.emit('the-export-json', { json: this.exportJson(), site: this.getSite() });
      this.set({ statusMsg: 'Exported site.json' });
    },
    'export-html': () => {
      const page = this.activePage();
      const html = this.exportHtml(page?.slug);
      this.downloadFile(`${page?.slug || 'index'}.html`, html, 'text/html');
      this.emit('the-export-html', { html, slug: page?.slug || 'home' });
      this.set({ statusMsg: `Exported ${page?.slug || 'home'}.html` });
    },
    save: async () => {
      const site = this.getSite();
      const page = this.activePage();
      this.emit('the-save', { site, page });
      const saveUrl = this.getAttribute('save-url');
      if (saveUrl) {
        this.set({ busy: true, error: '' });
        await this.api().post(saveUrl, { site });
        this.set({ busy: false, statusMsg: 'Saved to server' });
      } else {
        this.set({ statusMsg: 'Saved' });
      }
    },
  };

  private downloadFile(name: string, content: string, mime: string): void {
    try {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 500);
    } catch {
      // Ignore in headless test environments without Blob URLs
    }
  }

  protected override styles(): string {
    return `
      ${SITE_CSS}
      .pb-shell { display: flex; flex-direction: column; border: 1px solid var(--_border); border-radius: var(--_radius); overflow: hidden; background: var(--_surface-2); min-height: 620px; }
      .pb-top { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 12px; background: var(--_surface); border-bottom: 1px solid var(--_border); }
      .pb-work { display: grid; grid-template-columns: 260px 1fr 310px; min-height: 560px; }
      @media (max-width: 980px) { .pb-work { grid-template-columns: 1fr; } }
      .pb-pane { background: var(--_surface); padding: 12px; overflow-y: auto; max-height: 75vh; }
      .pb-left { border-right: 1px solid var(--_border); }
      .pb-right { border-left: 1px solid var(--_border); }
      .pb-canvas { padding: 16px; overflow: auto; max-height: 75vh; display: flex; justify-content: center; align-items: flex-start; }
      .pb-canvas-frame { background: #fff; border: 1px solid var(--_border); border-radius: 12px; overflow: hidden; box-shadow: 0 8px 24px rgba(15,23,42,.08); width: 100%; transition: max-width .18s; }
      .pb-vp-desktop { max-width: 100%; }
      .pb-vp-tablet { max-width: 768px; }
      .pb-vp-mobile { max-width: 390px; }
      .pb-sec-row { border: 1px solid var(--_border); border-radius: 8px; padding: 8px; background: var(--_surface); cursor: pointer; }
      .pb-sec-row.active { border-color: var(--_primary); background: color-mix(in srgb, var(--_primary) 7%, var(--_surface)); }
      .pb-mini-btn { padding: 3px 7px; font-size: 11px; border-radius: 6px; }
      .pb-palette { display: grid; gap: 6px; margin-top: 8px; }
      .pb-palette button { text-align: left; padding: 7px 9px; font-size: 12px; }
      .pb-tab { padding: 6px 10px; font-size: 12px; }
      .pb-tab.on { background: var(--_primary); color: var(--_on-primary); border-color: var(--_primary); }
      .pb-check { display: flex; flex-direction: row; align-items: center; gap: 8px; font-size: 13px; color: var(--_text); }
      .pb-check input { width: auto; }
    `;
  }

  private renderInspector(sec: PageSection | undefined): string {
    if (!sec) return `<p class="muted">Select a section on the left or click one in the preview.</p>`;
    const d = sec.data || {};
    const field = (label: string, key: string, kind: 'text' | 'textarea' | 'select' | 'check' = 'text', opts?: string[]) => {
      if (kind === 'textarea') {
        return `<label>${esc(label)}<textarea data-pb-sec="${esc(key)}">${esc(d[key] ?? '')}</textarea></label>`;
      }
      if (kind === 'check') {
        return `<label class="pb-check"><input type="checkbox" data-pb-sec="${esc(key)}" ${d[key] ? 'checked' : ''}> ${esc(label)}</label>`;
      }
      if (kind === 'select' && opts) {
        return `<label>${esc(label)}<select data-pb-sec="${esc(key)}">${opts
          .map((o) => `<option value="${esc(o)}" ${d[key] === o ? 'selected' : ''}>${esc(o)}</option>`)
          .join('')}</select></label>`;
      }
      return `<label>${esc(label)}<input type="text" data-pb-sec="${esc(key)}" value="${esc(d[key] ?? '')}"></label>`;
    };

    const listEditor = (title: string, fieldName: string, cols: { key: string; label: string }[]) => {
      const arr = Array.isArray(d[fieldName]) ? d[fieldName] : [];
      return `<div class="soft stack">
        <div class="row"><strong>${esc(title)}</strong><span class="spread"></span><button class="pb-mini-btn" data-action="add-list-item" data-field="${esc(fieldName)}">+ Add</button></div>
        ${arr
          .map(
            (item: any, idx: number) => `<div class="card stack" style="padding:8px">
              <div class="row"><span class="muted">#${idx + 1}</span><span class="spread"></span><button class="pb-mini-btn" data-action="remove-list-item" data-field="${esc(fieldName)}" data-idx="${idx}">Remove</button></div>
              ${cols
                .map((c) => {
                  const v = c.key === '__scalar__' ? item : item?.[c.key];
                  return `<label>${esc(c.label)}<input type="text" data-pb-sec="${esc(fieldName)}" data-pb-item-idx="${idx}" data-pb-item-key="${esc(c.key)}" value="${esc(v ?? '')}"></label>`;
                })
                .join('')}
            </div>`,
          )
          .join('')}
      </div>`;
    };

    const parts: string[] = [`<div class="row"><span class="chip">${esc(sec.type)}</span><span class="spread"></span></div>`];
    switch (sec.type) {
      case 'hero':
        parts.push(
          field('Badge', 'badge'),
          field('Headline', 'headline'),
          field('Subtext', 'subtext', 'textarea'),
          field('Layout', 'layout', 'select', ['split', 'centered']),
          field('Image URL', 'image'),
          listEditor('Buttons', 'buttons', [
            { key: 'label', label: 'Label' },
            { key: 'href', label: 'Link' },
            { key: 'style', label: 'Style (primary|secondary|whatsapp)' },
            { key: 'action', label: 'Action (link|whatsapp)' },
          ]),
        );
        break;
      case 'product_grid':
      case 'rental_grid':
        parts.push(
          field('Heading', 'heading'),
          field('Subheading', 'subheading', 'textarea'),
          field('Show WhatsApp Button', 'show_whatsapp', 'check'),
        );
        break;
      case 'pricing_plans':
        parts.push(
          field('Heading', 'heading'),
          field('Subheading', 'subheading', 'textarea'),
          listEditor('Plans', 'plans', [
            { key: 'name', label: 'Plan Name' },
            { key: 'price', label: 'Price' },
            { key: 'period', label: 'Period' },
            { key: 'deposit', label: 'Deposit Note' },
            { key: 'badge', label: 'Badge' },
            { key: 'cta', label: 'Button Text' },
            { key: 'href', label: 'Link' },
          ]),
        );
        break;
      case 'whatsapp_banner':
        parts.push(
          field('Heading', 'heading'),
          field('Subtext', 'subtext', 'textarea'),
          field('Button Label', 'button_label'),
          field('Prefilled Message', 'message', 'textarea'),
          field('Force show even if WhatsApp Direct is OFF', 'force_show', 'check'),
        );
        break;
      case 'features':
        parts.push(
          field('Heading', 'heading'),
          listEditor('Feature Cards', 'items', [
            { key: 'icon', label: 'Icon' },
            { key: 'title', label: 'Title' },
            { key: 'text', label: 'Description' },
          ]),
        );
        break;
      case 'steps':
        parts.push(
          field('Heading', 'heading'),
          listEditor('Steps', 'items', [
            { key: 'step', label: 'Step #' },
            { key: 'title', label: 'Title' },
            { key: 'text', label: 'Description' },
          ]),
        );
        break;
      case 'split':
        parts.push(
          field('Heading', 'heading'),
          field('Body Text', 'text', 'textarea'),
          field('Image URL', 'image'),
          field('Image Side', 'image_side', 'select', ['left', 'right']),
          listEditor('Bullets', 'bullets', [{ key: '__scalar__', label: 'Bullet' }]),
          field('CTA Label', 'cta_label'),
          field('CTA Link', 'cta_href'),
        );
        break;
      case 'testimonials':
        parts.push(
          field('Heading', 'heading'),
          listEditor('Reviews', 'items', [
            { key: 'name', label: 'Name' },
            { key: 'city', label: 'City' },
            { key: 'quote', label: 'Quote' },
          ]),
        );
        break;
      case 'faq':
        parts.push(
          field('Heading', 'heading'),
          listEditor('Questions', 'items', [
            { key: 'q', label: 'Question' },
            { key: 'a', label: 'Answer' },
          ]),
        );
        break;
      case 'rich_html':
        parts.push(field('Heading', 'heading'), field('HTML Content', 'html', 'textarea'));
        break;
    }
    return `<div class="stack">${parts.join('')}</div>`;
  }

  private renderSiteSettings(): string {
    const s = this.state.site;
    const mk = s.marketing || {};
    const pay = s.payment || {};
    return `<div class="stack">
      <div class="soft stack">
        <h4>Brand & Domain</h4>
        <label>Store Name<input type="text" data-pb-site="brand.name" value="${esc(s.brand.name)}"></label>
        <label>Custom Domain<input type="text" data-pb-site="brand.domain" value="${esc(s.brand.domain ?? '')}" placeholder="myshop.com"></label>
        <label>Accent Colour<input type="text" data-pb-site="brand.accent" value="${esc(s.brand.accent ?? '#2563eb')}"></label>
        <label>City<input type="text" data-pb-site="brand.city" value="${esc(s.brand.city ?? '')}"></label>
      </div>
      <div class="soft stack">
        <h4>WhatsApp Direct Order</h4>
        <label class="pb-check"><input type="checkbox" data-pb-site="whatsapp_direct.enable" ${s.whatsapp_direct.enable ? 'checked' : ''}> Enable WhatsApp Direct Order</label>
        <label class="pb-check"><input type="checkbox" data-pb-site="whatsapp_direct.floating_button" ${s.whatsapp_direct.floating_button ? 'checked' : ''}> Show Floating WhatsApp Button</label>
        <label>WhatsApp Number (with country code)<input type="text" data-pb-site="whatsapp_direct.number" value="${esc(s.whatsapp_direct.number)}"></label>
        <label>Message Template<textarea data-pb-site="whatsapp_direct.message_template">${esc(s.whatsapp_direct.message_template ?? '')}</textarea></label>
      </div>
      <div class="soft stack">
        <h4>Facebook & Google Ads</h4>
        <label>Meta Pixel ID<input type="text" data-pb-site="marketing.meta_pixel_id" value="${esc(mk.meta_pixel_id ?? '')}"></label>
        <label>GA4 Measurement ID<input type="text" data-pb-site="marketing.ga4_id" value="${esc(mk.ga4_id ?? '')}" placeholder="G-XXXX"></label>
        <label>Google Tag Manager ID<input type="text" data-pb-site="marketing.gtm_id" value="${esc(mk.gtm_id ?? '')}" placeholder="GTM-XXXX"></label>
        <label>Google Ads ID<input type="text" data-pb-site="marketing.google_ads_id" value="${esc(mk.google_ads_id ?? '')}" placeholder="AW-XXXX"></label>
      </div>
      <div class="soft stack">
        <h4>Payments (Paid Custom Domain)</h4>
        <label>Razorpay Key ID<input type="text" data-pb-site="payment.razorpay_key_id" value="${esc(pay.razorpay_key_id ?? '')}"></label>
        <label>Paytm MID<input type="text" data-pb-site="payment.paytm_mid" value="${esc(pay.paytm_mid ?? '')}"></label>
        <label class="pb-check"><input type="checkbox" data-pb-site="payment.cod_enable" ${pay.cod_enable ? 'checked' : ''}> Allow Cash on Delivery / Enquiry</label>
      </div>
    </div>`;
  }

  protected override view(): string {
    const page = this.activePage();
    const sec = this.selectedSection();
    const vpClass =
      this.state.viewport === 'mobile'
        ? 'pb-vp-mobile'
        : this.state.viewport === 'tablet'
          ? 'pb-vp-tablet'
          : 'pb-vp-desktop';

    return `<div class="pb-shell">
      <div class="pb-top">
        <strong>Page Builder</strong>
        <div class="row">
          <button class="pb-tab ${this.state.viewport === 'desktop' ? 'on' : ''}" data-action="set-viewport" data-vp="desktop">Desktop</button>
          <button class="pb-tab ${this.state.viewport === 'tablet' ? 'on' : ''}" data-action="set-viewport" data-vp="tablet">Tablet</button>
          <button class="pb-tab ${this.state.viewport === 'mobile' ? 'on' : ''}" data-action="set-viewport" data-vp="mobile">Mobile</button>
        </div>
        <span class="spread"></span>
        ${this.state.statusMsg ? `<span class="chip">${esc(this.state.statusMsg)}</span>` : ''}
        <button class="pb-mini-btn" data-action="undo" ${this.state.undoStack.length ? '' : 'disabled'}>Undo</button>
        <button class="pb-mini-btn" data-action="redo" ${this.state.redoStack.length ? '' : 'disabled'}>Redo</button>
        <button class="pb-mini-btn" data-action="export-json">Export site.json</button>
        <button class="pb-mini-btn" data-action="export-html">Export HTML</button>
        <button class="primary pb-mini-btn" data-action="save" ${this.state.busy ? 'disabled' : ''}>Save</button>
      </div>
      ${this.errorView()}
      <div class="pb-work">
        <aside class="pb-pane pb-left stack">
          <div class="row">
            <h4>Pages</h4>
            <span class="spread"></span>
            <button class="pb-mini-btn" data-action="add-page">+ Page</button>
            ${this.state.site.pages.length > 1 ? `<button class="pb-mini-btn" data-action="delete-page">Del</button>` : ''}
          </div>
          <div class="row">
            ${this.state.site.pages
              .map(
                (p) => `<button class="pb-tab ${p.id === page?.id ? 'on' : ''}" data-action="select-page" data-id="${esc(p.id)}">${esc(p.title)}</button>`,
              )
              .join('')}
          </div>
          ${
            page
              ? `<div class="soft stack">
                  <label>Page Title<input type="text" data-pb-page="title" value="${esc(page.title)}"></label>
                  <label>Slug<input type="text" data-pb-page="slug" value="${esc(page.slug)}"></label>
                  <label>SEO Description<input type="text" data-pb-page="meta_description" value="${esc(page.meta_description ?? '')}"></label>
                </div>`
              : ''
          }
          <div class="row">
            <h4>Sections</h4>
            <span class="spread"></span>
            <button class="primary pb-mini-btn" data-action="toggle-palette">${this.state.showAddPalette ? 'Close' : '+ Add Section'}</button>
          </div>
          ${
            this.state.showAddPalette
              ? `<div class="soft stack">
                  <h4>Starter Templates</h4>
                  <div class="pb-palette">${STARTER_TEMPLATES.map(
                    (t) => `<button data-action="apply-template" data-tpl="${esc(t.id)}"><strong>${esc(t.name)}</strong><div class="muted">${esc(t.description)}</div></button>`,
                  ).join('')}</div>
                  <h4>Add Block</h4>
                  <div class="pb-palette">${SECTION_CATALOG.map(
                    (m) => `<button data-action="add-section" data-type="${esc(m.type)}"><strong>${esc(m.label)}</strong><div class="muted">${esc(m.description)}</div></button>`,
                  ).join('')}</div>
                </div>`
              : ''
          }
          <div class="stack">
            ${(page?.sections ?? [])
              .map(
                (s, idx, arr) => `<div class="pb-sec-row ${s.id === this.state.selectedSectionId ? 'active' : ''}" draggable="true" data-pb-drag-id="${esc(s.id)}" data-action="select-section" data-id="${esc(s.id)}">
                  <div class="row">
                    <strong>${idx + 1}. ${esc(SECTION_CATALOG.find((m) => m.type === s.type)?.label || s.type)}</strong>
                    <span class="spread"></span>
                    ${s.hidden ? '<span class="chip">Hidden</span>' : ''}
                  </div>
                  <div class="row" style="margin-top:6px">
                    <button class="pb-mini-btn" data-action="move-section" data-id="${esc(s.id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''}>↑</button>
                    <button class="pb-mini-btn" data-action="move-section" data-id="${esc(s.id)}" data-dir="1" ${idx === arr.length - 1 ? 'disabled' : ''}>↓</button>
                    <button class="pb-mini-btn" data-action="duplicate-section" data-id="${esc(s.id)}">Dup</button>
                    <button class="pb-mini-btn" data-action="toggle-hide" data-id="${esc(s.id)}">${s.hidden ? 'Show' : 'Hide'}</button>
                    <button class="pb-mini-btn" data-action="delete-section" data-id="${esc(s.id)}">✕</button>
                  </div>
                </div>`,
              )
              .join('')}
          </div>
        </aside>

        <section class="pb-canvas">
          <div class="pb-canvas-frame ${vpClass}">
            ${page ? renderPageBody(this.state.site, page, { editorMode: true, selectedId: this.state.selectedSectionId ?? undefined }) : ''}
          </div>
        </section>

        <aside class="pb-pane pb-right stack">
          <div class="row">
            <button class="pb-tab ${this.state.rightTab === 'section' ? 'on' : ''}" data-action="set-right-tab" data-tab="section">Section</button>
            <button class="pb-tab ${this.state.rightTab === 'site' ? 'on' : ''}" data-action="set-right-tab" data-tab="site">Site & WhatsApp</button>
          </div>
          ${this.state.rightTab === 'site' ? this.renderSiteSettings() : this.renderInspector(sec)}
        </aside>
      </div>
    </div>`;
  }
}

define('the-page-builder', ThePageBuilder);
