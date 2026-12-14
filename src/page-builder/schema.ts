/**
 * Canonical schema for <the-page-builder> and the_storefront (SPA + PHP).
 * Zero runtime dependencies; shared across Angular, SolidJS, and standalone SPAs.
 */

export type SectionType =
  | 'hero'
  | 'product_grid'
  | 'rental_grid'
  | 'pricing_plans'
  | 'whatsapp_banner'
  | 'features'
  | 'steps'
  | 'split'
  | 'testimonials'
  | 'faq'
  | 'rich_html';

export interface PageSection {
  id: string;
  type: SectionType;
  hidden?: boolean;
  data: Record<string, any>;
}

export interface PageDocument {
  id: string;
  slug: string;
  title: string;
  meta_description?: string;
  sections: PageSection[];
}

export interface CatalogProduct {
  id: string;
  slug: string;
  name: string;
  category?: string;
  image?: string;
  mrp?: number;
  price: number;
  in_stock?: boolean;
  description?: string;
  whatsapp_enable?: boolean;
}

export interface RentalPlanPrice {
  slug: string;
  label: string;
  months: number;
  amount: number;
  deposit?: number;
}

export interface RentalPlan {
  slug: string;
  name: string;
  prices: RentalPlanPrice[];
}

export interface RentalService {
  id: string;
  slug: string;
  name: string;
  category?: string;
  image?: string;
  description?: string;
  monthly_from?: number;
  plans: RentalPlan[];
}

export interface WhatsAppDirectConfig {
  enable: boolean;
  number: string;
  message_template?: string;
  floating_button?: boolean;
  button_label?: string;
}

export interface MarketingConfig {
  meta_pixel_id?: string;
  meta_capi_enable?: boolean;
  ga4_id?: string;
  gtm_id?: string;
  google_ads_id?: string;
  google_ads_labels?: {
    purchase?: string;
    lead?: string;
    whatsapp?: string;
  };
}

export interface PaymentConfig {
  razorpay_key_id?: string;
  paytm_mid?: string;
  cod_enable?: boolean;
}

export interface BrandConfig {
  name: string;
  tagline?: string;
  domain?: string;
  accent?: string;
  logo?: string;
  phone?: string;
  email?: string;
  city?: string;
}

export interface SiteDocument {
  version: 1;
  brand: BrandConfig;
  whatsapp_direct: WhatsAppDirectConfig;
  marketing?: MarketingConfig;
  payment?: PaymentConfig;
  products: CatalogProduct[];
  rentals: RentalService[];
  pages: PageDocument[];
}

export interface SectionMeta {
  type: SectionType;
  label: string;
  description: string;
  defaults: () => Record<string, any>;
}

let seq = 1;
export function uid(prefix = 'sec'): string {
  return `${prefix}_${Date.now().toString(36)}_${(seq++).toString(36)}`;
}

export const SECTION_CATALOG: SectionMeta[] = [
  {
    type: 'hero',
    label: 'Hero Banner',
    description: 'Headline, subtext, image, and primary / WhatsApp CTAs',
    defaults: () => ({
      badge: 'Same-day delivery & installation',
      headline: 'Rent or Buy Appliances at Transparent Prices',
      subtext: 'Zero hidden charges, free maintenance during rental, and instant WhatsApp support.',
      layout: 'split',
      image: 'https://images.unsplash.com/photo-1585338107529-13afc5f02586?auto=format&fit=crop&w=900&q=80',
      buttons: [
        { label: 'Explore Rentals', href: '#rentals', style: 'primary', action: 'link' },
        { label: 'Order on WhatsApp', href: '', style: 'whatsapp', action: 'whatsapp' },
      ],
    }),
  },
  {
    type: 'product_grid',
    label: 'Direct-Sell Products',
    description: 'Buy-now product cards with MRP, sale price, and WhatsApp order toggle',
    defaults: () => ({
      heading: 'Buy Direct — Best Deals',
      subheading: 'Brand-new & certified appliances ready for immediate dispatch.',
      columns: 3,
      show_whatsapp: true,
    }),
  },
  {
    type: 'rental_grid',
    label: 'Rental Services Grid',
    description: 'Live rental catalog with lowest monthly rate & variant pills',
    defaults: () => ({
      heading: 'Available on Rent',
      subheading: 'Flexible monthly & seasonal plans with free servicing.',
      columns: 3,
      show_whatsapp: true,
    }),
  },
  {
    type: 'pricing_plans',
    label: 'Pricing / Duration Plans',
    description: 'Compare 1, 3, 6, and 12-month rental or service tiers',
    defaults: () => ({
      heading: 'Simple Duration Pricing',
      subheading: 'Longer plans save up to 35% per month. Refundable security deposit.',
      plans: [
        { name: 'Monthly Flex', price: '₹1,499', period: '/month', deposit: '₹2,000 refundable deposit', badge: '', cta: 'Choose Monthly', href: '#rentals', highlight: false },
        { name: 'Season Saver (6 Mo)', price: '₹6,999', period: 'total', deposit: '₹2,000 refundable deposit', badge: 'Most Popular', cta: 'Book 6 Months', href: '#rentals', highlight: true },
        { name: 'Annual Plan (12 Mo)', price: '₹11,999', period: 'total', deposit: '₹2,000 refundable deposit', badge: 'Best Value', cta: 'Book Annual', href: '#rentals', highlight: false },
      ],
    }),
  },
  {
    type: 'whatsapp_banner',
    label: 'WhatsApp Direct Strip',
    description: 'High-contrast banner for instant WhatsApp ordering',
    defaults: () => ({
      heading: 'Need help choosing or want to order in 30 seconds?',
      subtext: 'Chat directly with our team on WhatsApp for instant availability & quotes.',
      button_label: 'Chat on WhatsApp',
      message: 'Hi! I would like to enquire about renting or buying from your store.',
      force_show: false,
    }),
  },
  {
    type: 'features',
    label: 'Why Choose Us',
    description: '3 or 4-column benefit cards',
    defaults: () => ({
      heading: 'Why Customers Trust Us',
      items: [
        { icon: '⚡', title: '24-Hour Delivery', text: 'Fast doorstep delivery and professional installation.' },
        { icon: '🛠️', title: 'Free Maintenance', text: 'Zero repair bills during your entire rental period.' },
        { icon: '💳', title: 'Flexible Payments', text: 'Pay via UPI, Razorpay, Paytm, or Cash on Delivery.' },
        { icon: '🔄', title: 'Easy Upgrade / Return', text: 'Switch models or schedule pickup anytime.' },
      ],
    }),
  },
  {
    type: 'steps',
    label: 'How It Works',
    description: 'Numbered 4-step customer journey',
    defaults: () => ({
      heading: 'How Renting & Buying Works',
      items: [
        { step: '1', title: 'Pick Your Model', text: 'Choose rent duration or direct purchase.' },
        { step: '2', title: 'Quick Confirmation', text: 'Book online or send your cart on WhatsApp.' },
        { step: '3', title: 'Doorstep Setup', text: 'Our technician delivers and installs within 24 hours.' },
        { step: '4', title: 'Worry-Free Support', text: 'Free service support throughout your plan.' },
      ],
    }),
  },
  {
    type: 'split',
    label: 'Image + Text Split',
    description: 'Two-column feature highlight with bullets and CTA',
    defaults: () => ({
      heading: 'Quality Checked Before Every Dispatch',
      text: 'Every appliance undergoes a 21-point performance, cooling, and safety inspection.',
      image: 'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=800&q=80',
      image_side: 'left',
      bullets: ['Sanitized & serviced before delivery', 'GST invoice available for businesses', 'Dedicated support line'],
      cta_label: 'Book Inspection Visit',
      cta_href: '#contact',
    }),
  },
  {
    type: 'testimonials',
    label: 'Testimonials',
    description: 'Customer reviews with ratings and city',
    defaults: () => ({
      heading: 'Loved by Homes & Offices',
      items: [
        { name: 'Rahul Verma', city: 'Gurugram', rating: 5, quote: 'Installed our 1.5 Ton Split AC the same evening. Clean unit and prompt service.' },
        { name: 'Priya Nair', city: 'Noida', rating: 5, quote: 'Ordered via WhatsApp in 2 minutes. Transparent deposit refund when we moved.' },
        { name: 'Amit Kulkarni', city: 'Pune', rating: 5, quote: 'Bought a direct-sell stabilizer + rented two ACs for our startup office.' },
      ],
    }),
  },
  {
    type: 'faq',
    label: 'FAQ Accordion',
    description: 'Expandable Q&A with automatic FAQPage JSON-LD for SEO',
    defaults: () => ({
      heading: 'Frequently Asked Questions',
      items: [
        { q: 'Is installation included in the rental?', a: 'Standard installation is handled by our technician at delivery; any extra copper piping is billed at actuals.' },
        { q: 'When is the security deposit refunded?', a: 'Deposits are refunded within 48 hours of unit pickup after a quick condition check.' },
        { q: 'Can I order directly on WhatsApp?', a: 'Yes! Tap any WhatsApp button to send your selected product or rental plan directly to our team.' },
      ],
    }),
  },
  {
    type: 'rich_html',
    label: 'Rich Text / Custom HTML',
    description: 'Custom HTML or legal policy content',
    defaults: () => ({
      heading: 'Custom Content',
      html: '<p>Add custom terms, policy text, or embedded widgets here.</p>',
    }),
  },
];

export function createSection(type: SectionType, overrides?: Record<string, any>): PageSection {
  const meta = SECTION_CATALOG.find((s) => s.type === type) ?? SECTION_CATALOG[0];
  return {
    id: uid(type),
    type: meta.type,
    hidden: false,
    data: { ...structuredClone(meta.defaults()), ...(overrides ?? {}) },
  };
}

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  build: () => PageSection[];
}

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'rental_and_sell',
    name: 'Rental + Direct-Sell Home',
    description: 'Full storefront with Hero, Direct-Sell Products, Rental Grid, Pricing, FAQ & WhatsApp',
    build: () => [
      createSection('hero'),
      createSection('product_grid'),
      createSection('rental_grid'),
      createSection('pricing_plans'),
      createSection('features'),
      createSection('steps'),
      createSection('testimonials'),
      createSection('faq'),
      createSection('whatsapp_banner'),
    ],
  },
  {
    id: 'direct_sell_shop',
    name: 'Direct-Sell Shop Landing',
    description: 'Product catalog focused on instant checkout & WhatsApp ordering',
    build: () => [
      createSection('hero', {
        headline: 'Shop Verified Appliances at Factory-Direct Prices',
        subtext: 'Pay online via Razorpay/Paytm or order in one tap on WhatsApp.',
      }),
      createSection('product_grid'),
      createSection('features'),
      createSection('testimonials'),
      createSection('whatsapp_banner'),
    ],
  },
  {
    id: 'city_seo',
    name: 'City SEO Landing Page',
    description: 'Local city page with Pricing, How It Works, FAQ JSON-LD & WhatsApp CTA',
    build: () => [
      createSection('hero', {
        headline: 'AC & Appliance Rental in Gurugram — Same-Day Setup',
        subtext: 'Doorstep delivery across DLF, Sohna Road, Golf Course Road, and Cyber City.',
      }),
      createSection('rental_grid'),
      createSection('pricing_plans'),
      createSection('steps'),
      createSection('faq'),
      createSection('whatsapp_banner'),
    ],
  },
  {
    id: 'about_legal',
    name: 'About / Legal Page',
    description: 'Clean split highlight + rich text + WhatsApp contact',
    build: () => [
      createSection('split'),
      createSection('rich_html', {
        heading: 'About Our Company',
        html: '<p>We provide reliable home and office appliances on rent and direct sale with transparent pricing and GST billing.</p>',
      }),
      createSection('whatsapp_banner'),
    ],
  },
];

export function buildWhatsAppUrl(cfg: WhatsAppDirectConfig, message?: string): string {
  const digits = String(cfg.number || '').replace(/[^\d]/g, '');
  if (!digits) return '#';
  const text = (message || cfg.message_template || 'Hi, I want to enquire about your store.').trim();
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function createSampleSite(): SiteDocument {
  return {
    version: 1,
    brand: {
      name: 'CoolRent & Mart',
      tagline: 'Rent or Buy Home Appliances',
      domain: 'coolrent.example.com',
      accent: '#2563eb',
      phone: '919876543210',
      email: 'hello@coolrent.example.com',
      city: 'Gurugram',
    },
    whatsapp_direct: {
      enable: true,
      number: '919876543210',
      message_template: 'Hi! I would like to order {{item}} ({{price}}).',
      floating_button: true,
      button_label: 'Order on WhatsApp',
    },
    marketing: {
      meta_pixel_id: '',
      meta_capi_enable: false,
      ga4_id: '',
      gtm_id: '',
      google_ads_id: '',
      google_ads_labels: { purchase: '', lead: '', whatsapp: '' },
    },
    payment: {
      razorpay_key_id: '',
      paytm_mid: '',
      cod_enable: true,
    },
    products: [
      {
        id: 'p1',
        slug: 'inverter-split-ac-1-5t',
        name: '1.5 Ton 5-Star Inverter Split AC',
        category: 'Air Conditioners',
        image: 'https://images.unsplash.com/photo-1631545806609-35d4ae440431?auto=format&fit=crop&w=700&q=80',
        mrp: 42990,
        price: 34990,
        in_stock: true,
        description: 'Copper condenser, convertible 5-in-1 cooling, 1-year comprehensive warranty.',
        whatsapp_enable: true,
      },
      {
        id: 'p2',
        slug: 'voltage-stabilizer-4kva',
        name: '4 kVA Digital AC Voltage Stabilizer',
        category: 'Accessories',
        image: 'https://images.unsplash.com/photo-1558002038-1055907df827?auto=format&fit=crop&w=700&q=80',
        mrp: 4500,
        price: 2990,
        in_stock: true,
        description: 'Wall-mountable digital display stabilizer with high/low voltage cut-off.',
        whatsapp_enable: true,
      },
      {
        id: 'p3',
        slug: 'air-purifier-hepa',
        name: 'True HEPA H13 Room Air Purifier',
        category: 'Air Care',
        image: 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=700&q=80',
        mrp: 14990,
        price: 10490,
        in_stock: true,
        description: 'Covers up to 450 sq ft with real-time PM2.5 display and whisper sleep mode.',
        whatsapp_enable: true,
      },
    ],
    rentals: [
      {
        id: 'r1',
        slug: 'split-ac-on-rent',
        name: 'Split AC on Rent',
        category: 'Air Conditioners',
        image: 'https://images.unsplash.com/photo-1631545806609-35d4ae440431?auto=format&fit=crop&w=700&q=80',
        description: 'High-efficiency Split AC with free servicing & gas top-up.',
        monthly_from: 1199,
        plans: [
          {
            slug: '1-5-ton',
            name: '1.5 Ton',
            prices: [
              { slug: '1-month', label: '1 Month', months: 1, amount: 1899, deposit: 2000 },
              { slug: '6-months', label: '6 Months', months: 6, amount: 7499, deposit: 2000 },
              { slug: '12-months', label: '12 Months', months: 12, amount: 14388, deposit: 2000 },
            ],
          },
          {
            slug: '2-ton',
            name: '2.0 Ton',
            prices: [
              { slug: '1-month', label: '1 Month', months: 1, amount: 2299, deposit: 2500 },
              { slug: '6-months', label: '6 Months', months: 6, amount: 9499, deposit: 2500 },
            ],
          },
        ],
      },
      {
        id: 'r2',
        slug: 'window-ac-on-rent',
        name: 'Window AC on Rent',
        category: 'Air Conditioners',
        image: 'https://images.unsplash.com/photo-1585338107529-13afc5f02586?auto=format&fit=crop&w=700&q=80',
        description: 'Compact Window AC ideal for bedrooms and studio apartments.',
        monthly_from: 999,
        plans: [
          {
            slug: '1-5-ton',
            name: '1.5 Ton',
            prices: [
              { slug: '1-month', label: '1 Month', months: 1, amount: 1499, deposit: 2000 },
              { slug: '6-months', label: '6 Months', months: 6, amount: 5994, deposit: 2000 },
            ],
          },
        ],
      },
    ],
    pages: [
      {
        id: 'page_home',
        slug: 'home',
        title: 'Home — Rent or Buy Appliances',
        meta_description: 'Rent ACs or buy verified home appliances online with instant WhatsApp support.',
        sections: STARTER_TEMPLATES[0].build(),
      },
      {
        id: 'page_about',
        slug: 'about-us',
        title: 'About Us',
        meta_description: 'Learn about our quality checks, GST billing, and doorstep support.',
        sections: STARTER_TEMPLATES[3].build(),
      },
    ],
  };
}

export function normalizeSite(raw: unknown): SiteDocument {
  const base = createSampleSite();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Record<string, any>;
  const pages = Array.isArray(src['pages']) && src['pages'].length
    ? src['pages'].map((p: any, idx: number) => ({
        id: String(p?.id || `page_${idx + 1}`),
        slug: String(p?.slug || (idx === 0 ? 'home' : `page-${idx + 1}`)).replace(/^\/+/, ''),
        title: String(p?.title || 'Untitled Page'),
        meta_description: p?.meta_description ? String(p.meta_description) : '',
        sections: Array.isArray(p?.sections)
          ? p.sections.map((s: any) => ({
              id: String(s?.id || uid(s?.type || 'sec')),
              type: (SECTION_CATALOG.some((m) => m.type === s?.type) ? s.type : 'rich_html') as SectionType,
              hidden: Boolean(s?.hidden),
              data: s?.data && typeof s.data === 'object' ? s.data : {},
            }))
          : [],
      }))
    : base.pages;

  return {
    version: 1,
    brand: { ...base.brand, ...(src['brand'] && typeof src['brand'] === 'object' ? src['brand'] : {}) },
    whatsapp_direct: {
      ...base.whatsapp_direct,
      ...(src['whatsapp_direct'] && typeof src['whatsapp_direct'] === 'object' ? src['whatsapp_direct'] : {}),
    },
    marketing: { ...base.marketing, ...(src['marketing'] && typeof src['marketing'] === 'object' ? src['marketing'] : {}) },
    payment: { ...base.payment, ...(src['payment'] && typeof src['payment'] === 'object' ? src['payment'] : {}) },
    products: Array.isArray(src['products']) ? src['products'] : base.products,
    rentals: Array.isArray(src['rentals']) ? src['rentals'] : base.rentals,
    pages,
  };
}
