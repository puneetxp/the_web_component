import { esc } from '../core/the-element';
import {
  buildWhatsAppUrl,
  CatalogProduct,
  PageDocument,
  PageSection,
  RentalService,
  SiteDocument,
} from './schema';

export const SITE_CSS = `
:root { --brand-accent: #2563eb; --sf-bg: #ffffff; --sf-soft: #f8fafc; --sf-text: #0f172a; --sf-muted: #475569; --sf-border: #e2e8f0; }
.sf-root { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: var(--sf-text); background: var(--sf-bg); line-height: 1.5; }
.sf-root * { box-sizing: border-box; }
.sf-wrap { max-width: 1120px; margin: 0 auto; padding: 0 20px; }
.sf-nav { border-bottom: 1px solid var(--sf-border); background: #fff; position: sticky; top: 0; z-index: 20; }
.sf-nav-in { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 60px; flex-wrap: wrap; }
.sf-brand { font-weight: 800; font-size: 18px; color: var(--sf-text); text-decoration: none; display: inline-flex; align-items: center; gap: 8px; }
.sf-nav-links { display: flex; gap: 16px; flex-wrap: wrap; align-items: center; }
.sf-nav-links a { color: var(--sf-muted); text-decoration: none; font-size: 14px; font-weight: 500; }
.sf-nav-links a:hover { color: var(--brand-accent); }
.sf-sec { padding: 44px 0; }
.sf-sec-alt { background: var(--sf-soft); }
.sf-h2 { font-size: 28px; font-weight: 800; margin: 0 0 8px; letter-spacing: -0.02em; }
.sf-sub { color: var(--sf-muted); margin: 0 0 24px; font-size: 15px; }
.sf-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 10px 18px; border-radius: 10px; font-weight: 600; font-size: 14px; text-decoration: none; border: 1px solid var(--sf-border); cursor: pointer; background: #fff; color: var(--sf-text); }
.sf-btn-primary { background: var(--brand-accent); border-color: var(--brand-accent); color: #fff; }
.sf-btn-wa { background: #16a34a; border-color: #16a34a; color: #fff; }
.sf-btn-sm { padding: 8px 12px; font-size: 13px; border-radius: 8px; }
.sf-grid { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); }
.sf-card { background: #fff; border: 1px solid var(--sf-border); border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; }
.sf-card-bd { padding: 16px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
.sf-card img { width: 100%; height: 190px; object-fit: cover; background: #f1f5f9; display: block; }
.sf-badge { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: color-mix(in srgb, var(--brand-accent) 12%, #fff); color: var(--brand-accent); }
.sf-price { font-size: 20px; font-weight: 800; }
.sf-mrp { font-size: 13px; color: var(--sf-muted); text-decoration: line-through; margin-left: 6px; font-weight: 400; }
.sf-hero { padding: 48px 0; }
.sf-hero-split { display: grid; gap: 32px; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); align-items: center; }
.sf-hero-center { text-align: center; max-width: 760px; margin: 0 auto; }
.sf-hero h1 { font-size: clamp(28px, 4vw, 44px); line-height: 1.12; margin: 12px 0; font-weight: 900; letter-spacing: -0.025em; }
.sf-hero p { font-size: 17px; color: var(--sf-muted); margin: 0 0 22px; }
.sf-hero img { width: 100%; border-radius: 16px; max-height: 380px; object-fit: cover; box-shadow: 0 12px 32px rgba(15,23,42,.1); }
.sf-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.sf-hero-center .sf-actions { justify-content: center; }
.sf-wa-strip { background: linear-gradient(135deg, #15803d, #16a34a); color: #fff; border-radius: 16px; padding: 28px; display: flex; flex-wrap: wrap; gap: 18px; align-items: center; justify-content: space-between; }
.sf-wa-strip h3 { margin: 0 0 4px; font-size: 22px; }
.sf-wa-strip p { margin: 0; opacity: .92; }
.sf-step-num { width: 32px; height: 32px; border-radius: 999px; background: var(--brand-accent); color: #fff; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; }
.sf-faq details { border: 1px solid var(--sf-border); border-radius: 10px; padding: 12px 16px; background: #fff; }
.sf-faq details + details { margin-top: 10px; }
.sf-faq summary { font-weight: 700; cursor: pointer; }
.sf-faq p { margin: 8px 0 0; color: var(--sf-muted); }
.sf-footer { border-top: 1px solid var(--sf-border); padding: 28px 0; color: var(--sf-muted); font-size: 13px; }
.sf-float-wa { position: fixed; right: 18px; bottom: 18px; z-index: 40; background: #16a34a; color: #fff; border-radius: 999px; padding: 12px 18px; font-weight: 700; text-decoration: none; box-shadow: 0 10px 24px rgba(22,163,74,.35); }
.pb-editable { position: relative; cursor: pointer; transition: outline .12s; }
.pb-editable:hover { outline: 2px dashed var(--brand-accent); outline-offset: -2px; }
.pb-selected { outline: 2px solid var(--brand-accent) !important; outline-offset: -2px; }
.pb-dimmed { opacity: .45; }
`;

function formatInr(n: number): string {
  return `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
}

function lowestMonthly(r: RentalService): number {
  let min = Number(r.monthly_from) || 0;
  for (const plan of r.plans || []) {
    for (const p of plan.prices || []) {
      const m = Number(p.months) || 1;
      const perMo = Math.round((Number(p.amount) || 0) / m);
      if (perMo > 0 && (min === 0 || perMo < min)) min = perMo;
    }
  }
  return min;
}

function renderButtons(buttons: any[], site: SiteDocument): string {
  if (!Array.isArray(buttons) || !buttons.length) return '';
  return `<div class="sf-actions">${buttons
    .map((b) => {
      const isWa = b?.action === 'whatsapp' || b?.style === 'whatsapp';
      if (isWa && !site.whatsapp_direct.enable) return '';
      const href = isWa
        ? buildWhatsAppUrl(site.whatsapp_direct, b?.message || site.whatsapp_direct.message_template)
        : String(b?.href || '#');
      const cls = isWa ? 'sf-btn sf-btn-wa' : b?.style === 'primary' ? 'sf-btn sf-btn-primary' : 'sf-btn';
      const target = isWa ? ' target="_blank" rel="noopener"' : '';
      return `<a class="${cls}" href="${esc(href)}"${target}>${esc(b?.label || 'Learn More')}</a>`;
    })
    .join('')}</div>`;
}

function renderProductCard(p: CatalogProduct, site: SiteDocument, showWa: boolean): string {
  const waOn = showWa && site.whatsapp_direct.enable && p.whatsapp_enable !== false;
  const waMsg = (site.whatsapp_direct.message_template || 'Hi! I want to buy {{item}} ({{price}}).')
    .replace('{{item}}', p.name)
    .replace('{{price}}', formatInr(p.price));
  const waUrl = buildWhatsAppUrl(site.whatsapp_direct, waMsg);
  return `<article class="sf-card">
    ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy">` : ''}
    <div class="sf-card-bd">
      ${p.category ? `<span class="sf-badge">${esc(p.category)}</span>` : ''}
      <h3 style="margin:0;font-size:17px">${esc(p.name)}</h3>
      ${p.description ? `<p style="margin:0;color:var(--sf-muted);font-size:13px">${esc(p.description)}</p>` : ''}
      <div class="sf-price">${formatInr(p.price)}${p.mrp && p.mrp > p.price ? `<span class="sf-mrp">${formatInr(p.mrp)}</span>` : ''}</div>
      <div class="sf-actions" style="margin-top:auto">
        <a class="sf-btn sf-btn-primary sf-btn-sm" href="/product/${esc(p.slug)}" data-sf-buy="${esc(p.id)}">Buy Now</a>
        ${waOn ? `<a class="sf-btn sf-btn-wa sf-btn-sm" href="${esc(waUrl)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      </div>
    </div>
  </article>`;
}

function renderRentalCard(r: RentalService, site: SiteDocument, showWa: boolean): string {
  const mo = lowestMonthly(r);
  const waOn = showWa && site.whatsapp_direct.enable;
  const waUrl = buildWhatsAppUrl(
    site.whatsapp_direct,
    `Hi! I want to rent ${r.name} (from ${formatInr(mo)}/mo).`,
  );
  return `<article class="sf-card">
    ${r.image ? `<img src="${esc(r.image)}" alt="${esc(r.name)}" loading="lazy">` : ''}
    <div class="sf-card-bd">
      ${r.category ? `<span class="sf-badge">${esc(r.category)}</span>` : ''}
      <h3 style="margin:0;font-size:17px">${esc(r.name)}</h3>
      ${r.description ? `<p style="margin:0;color:var(--sf-muted);font-size:13px">${esc(r.description)}</p>` : ''}
      <div class="sf-price">${mo > 0 ? `${formatInr(mo)}<small style="font-size:13px;font-weight:500;color:var(--sf-muted)">/mo</small>` : 'Custom Quote'}</div>
      <div class="sf-actions" style="margin-top:auto">
        ${(r.plans || []).slice(0, 3).map((pl) => `<a class="sf-btn sf-btn-sm" href="/rent/${esc(r.slug)}?plan=${esc(pl.slug)}">${esc(pl.name)}</a>`).join('')}
        <a class="sf-btn sf-btn-primary sf-btn-sm" href="/rent/${esc(r.slug)}" data-sf-rent="${esc(r.id)}">Rent Now</a>
        ${waOn ? `<a class="sf-btn sf-btn-wa sf-btn-sm" href="${esc(waUrl)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      </div>
    </div>
  </article>`;
}

export function renderSectionHtml(
  section: PageSection,
  site: SiteDocument,
  opts: { editorMode?: boolean; selectedId?: string } = {},
): string {
  const d = section.data || {};
  const waEnabled = Boolean(site.whatsapp_direct?.enable);
  let inner = '';

  switch (section.type) {
    case 'hero': {
      const centered = d['layout'] === 'centered';
      inner = `<section class="sf-hero"><div class="sf-wrap">
        <div class="${centered ? 'sf-hero-center' : 'sf-hero-split'}">
          <div>
            ${d['badge'] ? `<span class="sf-badge">${esc(d['badge'])}</span>` : ''}
            <h1>${esc(d['headline'] || '')}</h1>
            ${d['subtext'] ? `<p>${esc(d['subtext'])}</p>` : ''}
            ${renderButtons(d['buttons'], site)}
          </div>
          ${!centered && d['image'] ? `<div><img src="${esc(d['image'])}" alt="${esc(d['headline'] || 'Hero')}"></div>` : ''}
        </div>
      </div></section>`;
      break;
    }
    case 'product_grid': {
      const showWa = d['show_whatsapp'] !== false;
      inner = `<section id="products" class="sf-sec"><div class="sf-wrap">
        <h2 class="sf-h2">${esc(d['heading'] || 'Products')}</h2>
        ${d['subheading'] ? `<p class="sf-sub">${esc(d['subheading'])}</p>` : ''}
        <div class="sf-grid">${(site.products || []).map((p) => renderProductCard(p, site, showWa)).join('') || '<p class="sf-sub">No direct-sell products added yet.</p>'}</div>
      </div></section>`;
      break;
    }
    case 'rental_grid': {
      const showWa = d['show_whatsapp'] !== false;
      inner = `<section id="rentals" class="sf-sec sf-sec-alt"><div class="sf-wrap">
        <h2 class="sf-h2">${esc(d['heading'] || 'Available on Rent')}</h2>
        ${d['subheading'] ? `<p class="sf-sub">${esc(d['subheading'])}</p>` : ''}
        <div class="sf-grid">${(site.rentals || []).map((r) => renderRentalCard(r, site, showWa)).join('') || '<p class="sf-sub">No rental services added yet.</p>'}</div>
      </div></section>`;
      break;
    }
    case 'pricing_plans': {
      const plans = Array.isArray(d['plans']) ? d['plans'] : [];
      inner = `<section class="sf-sec"><div class="sf-wrap">
        <h2 class="sf-h2">${esc(d['heading'] || 'Pricing Plans')}</h2>
        ${d['subheading'] ? `<p class="sf-sub">${esc(d['subheading'])}</p>` : ''}
        <div class="sf-grid">${plans
          .map(
            (pl: any) => `<div class="sf-card" style="${pl?.highlight ? 'border-color:var(--brand-accent);border-width:2px' : ''}">
              <div class="sf-card-bd">
                ${pl?.badge ? `<span class="sf-badge">${esc(pl.badge)}</span>` : ''}
                <h3 style="margin:0;font-size:18px">${esc(pl?.name || '')}</h3>
                <div class="sf-price">${esc(pl?.price || '')} <small style="font-size:13px;color:var(--sf-muted);font-weight:500">${esc(pl?.period || '')}</small></div>
                ${pl?.deposit ? `<div style="font-size:13px;color:var(--sf-muted)">${esc(pl.deposit)}</div>` : ''}
                <a class="sf-btn ${pl?.highlight ? 'sf-btn-primary' : ''}" style="margin-top:auto" href="${esc(pl?.href || '#rentals')}">${esc(pl?.cta || 'Select')}</a>
              </div>
            </div>`,
          )
          .join('')}</div>
      </div></section>`;
      break;
    }
    case 'whatsapp_banner': {
      if (!waEnabled && !d['force_show']) {
        if (!opts.editorMode) return '';
        inner = `<section class="sf-sec pb-dimmed"><div class="sf-wrap"><div class="sf-card"><div class="sf-card-bd"><strong>WhatsApp Direct Banner (hidden because WhatsApp Direct is OFF)</strong></div></div></div></section>`;
        break;
      }
      const waUrl = buildWhatsAppUrl(site.whatsapp_direct, d['message']);
      inner = `<section class="sf-sec"><div class="sf-wrap">
        <div class="sf-wa-strip">
          <div>
            <h3>${esc(d['heading'] || 'Chat with us on WhatsApp')}</h3>
            ${d['subtext'] ? `<p>${esc(d['subtext'])}</p>` : ''}
          </div>
          <a class="sf-btn" style="background:#fff;color:#15803d;border:0" href="${esc(waUrl)}" target="_blank" rel="noopener">${esc(d['button_label'] || 'Chat on WhatsApp')}</a>
        </div>
      </div></section>`;
      break;
    }
    case 'features': {
      const items = Array.isArray(d['items']) ? d['items'] : [];
      inner = `<section class="sf-sec sf-sec-alt"><div class="sf-wrap">
        <h2 class="sf-h2">${esc(d['heading'] || 'Features')}</h2>
        <div class="sf-grid">${items
          .map(
            (it: any) => `<div class="sf-card"><div class="sf-card-bd">
              <div style="font-size:24px">${esc(it?.icon || '★')}</div>
              <h3 style="margin:0;font-size:16px">${esc(it?.title || '')}</h3>
              <p style="margin:0;color:var(--sf-muted);font-size:14px">${esc(it?.text || '')}</p>
            </div></div>`,
          )
          .join('')}</div>
      </div></section>`;
      break;
    }
    case 'steps': {
      const items = Array.isArray(d['items']) ? d['items'] : [];
      inner = `<section class="sf-sec"><div class="sf-wrap">
        <h2 class="sf-h2">${esc(d['heading'] || 'How It Works')}</h2>
        <div class="sf-grid">${items
          .map(
            (it: any, idx: number) => `<div class="sf-card"><div class="sf-card-bd">
              <span class="sf-step-num">${esc(it?.step || String(idx + 1))}</span>
              <h3 style="margin:4px 0 0;font-size:16px">${esc(it?.title || '')}</h3>
              <p style="margin:0;color:var(--sf-muted);font-size:14px">${esc(it?.text || '')}</p>
            </div></div>`,
          )
          .join('')}</div>
      </div></section>`;
      break;
    }
    case 'split': {
      const bullets = Array.isArray(d['bullets']) ? d['bullets'] : [];
      const imgRight = d['image_side'] === 'right';
      const imgHtml = d['image'] ? `<div><img src="${esc(d['image'])}" alt="${esc(d['heading'] || '')}" style="width:100%;border-radius:14px;max-height:340px;object-fit:cover"></div>` : '';
      const txtHtml = `<div>
        <h2 class="sf-h2">${esc(d['heading'] || '')}</h2>
        ${d['text'] ? `<p class="sf-sub">${esc(d['text'])}</p>` : ''}
        ${bullets.length ? `<ul style="padding-left:18px;margin:0 0 18px;color:var(--sf-muted)">${bullets.map((b: any) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
        ${d['cta_label'] ? `<a class="sf-btn sf-btn-primary" href="${esc(d['cta_href'] || '#')}">${esc(d['cta_label'])}</a>` : ''}
      </div>`;
      inner = `<section class="sf-sec"><div class="sf-wrap"><div class="sf-hero-split">${imgRight ? txtHtml + imgHtml : imgHtml + txtHtml}</div></div></section>`;
      break;
    }
    case 'testimonials': {
      const items = Array.isArray(d['items']) ? d['items'] : [];
      inner = `<section class="sf-sec sf-sec-alt"><div class="sf-wrap">
        <h2 class="sf-h2">${esc(d['heading'] || 'Testimonials')}</h2>
        <div class="sf-grid">${items
          .map(
            (it: any) => `<div class="sf-card"><div class="sf-card-bd">
              <div style="color:#f59e0b">${'★'.repeat(Math.max(1, Math.min(5, Number(it?.rating) || 5)))}</div>
              <p style="margin:0;font-size:14px">“${esc(it?.quote || '')}”</p>
              <div style="font-size:13px;color:var(--sf-muted);margin-top:auto"><strong>${esc(it?.name || '')}</strong>${it?.city ? ` · ${esc(it.city)}` : ''}</div>
            </div></div>`,
          )
          .join('')}</div>
      </div></section>`;
      break;
    }
    case 'faq': {
      const items = Array.isArray(d['items']) ? d['items'] : [];
      const ld = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: items.map((it: any) => ({
          '@type': 'Question',
          name: String(it?.q || ''),
          acceptedAnswer: { '@type': 'Answer', text: String(it?.a || '') },
        })),
      };
      inner = `<section class="sf-sec"><div class="sf-wrap sf-faq">
        <h2 class="sf-h2">${esc(d['heading'] || 'FAQ')}</h2>
        ${items.map((it: any) => `<details><summary>${esc(it?.q || '')}</summary><p>${esc(it?.a || '')}</p></details>`).join('')}
        ${items.length ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}
      </div></section>`;
      break;
    }
    case 'rich_html': {
      inner = `<section class="sf-sec"><div class="sf-wrap">
        ${d['heading'] ? `<h2 class="sf-h2">${esc(d['heading'])}</h2>` : ''}
        <div>${String(d['html'] || '')}</div>
      </div></section>`;
      break;
    }
  }

  if (opts.editorMode) {
    const sel = opts.selectedId === section.id ? ' pb-selected' : '';
    const dim = section.hidden ? ' pb-dimmed' : '';
    return `<div class="pb-editable${sel}${dim}" data-action="select-section" data-pb-section-id="${esc(section.id)}">${inner}</div>`;
  }
  return section.hidden ? '' : inner;
}

export function renderPageBody(
  site: SiteDocument,
  page: PageDocument,
  opts: { editorMode?: boolean; selectedId?: string } = {},
): string {
  const accent = /^#[0-9a-f]{3,8}$/i.test(site.brand.accent || '') ? site.brand.accent! : '#2563eb';
  const navLinks = (site.pages || [])
    .map((p) => `<a href="/${p.slug === 'home' ? '' : esc(p.slug)}">${esc(p.title)}</a>`)
    .join('');
  const waBtn =
    site.whatsapp_direct?.enable && site.whatsapp_direct?.floating_button
      ? `<a class="sf-float-wa" href="${esc(buildWhatsAppUrl(site.whatsapp_direct))}" target="_blank" rel="noopener">WhatsApp</a>`
      : '';
  const sectionsHtml = (page.sections || [])
    .filter((s) => opts.editorMode || !s.hidden)
    .map((s) => renderSectionHtml(s, site, opts))
    .join('\n');

  return `<div class="sf-root" style="--brand-accent:${esc(accent)}">
    <header class="sf-nav"><div class="sf-wrap sf-nav-in">
      <a class="sf-brand" href="/">${esc(site.brand.name)}</a>
      <nav class="sf-nav-links">${navLinks}</nav>
    </div></header>
    <main>${sectionsHtml}</main>
    <footer class="sf-footer"><div class="sf-wrap">
      <strong>${esc(site.brand.name)}</strong>${site.brand.city ? ` · ${esc(site.brand.city)}` : ''}${site.brand.phone ? ` · ${esc(site.brand.phone)}` : ''}
    </div></footer>
    ${waBtn}
  </div>`;
}

export function renderStandaloneHtml(site: SiteDocument, pageSlug = 'home'): string {
  const page = site.pages.find((p) => p.slug === pageSlug) ?? site.pages[0];
  const ga4 = site.marketing?.ga4_id
    ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(site.marketing.ga4_id)}"></script>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(page?.title || site.brand.name)}</title>
  ${page?.meta_description ? `<meta name="description" content="${esc(page.meta_description)}">` : ''}
  <style>${SITE_CSS}</style>
  ${ga4}
</head>
<body style="margin:0">
${page ? renderPageBody(site, page) : ''}
</body>
</html>`;
}
