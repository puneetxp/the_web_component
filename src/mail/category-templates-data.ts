/**
 * One outreach template per lead category (the 16 categories the lead classifier assigns, see
 * intaxing23 php/App/Provider/LeadFilter.php CATEGORIES). Each one talks about the INTAX business
 * types that fit that trade, and only names features INTAX has today (deno/App/Business/types.ts).
 *
 * Saved to the_campaign as `cat-<slug>` with tag `category` by scripts/sync_templates_to_campaign.ts.
 */
import type { EmailTemplateFields, SiteBrandConfig } from './mail-templates-data';

/** Must match LeadFilter::CATEGORIES exactly: the_campaign filters on the exact string. */
export const LEAD_CATEGORIES = [
  'IT, Software & Digital',
  'Manufacturing & Industrial',
  'Construction & Real Estate',
  'Healthcare & Pharma',
  'E-Commerce & Online',
  'Logistics & Transport',
  'Engineering, Electrical & Auto',
  'Energy & Solar',
  'Food, FMCG & Hospitality',
  'Textiles & Apparel',
  'Finance, Media & Consultancy',
  'Education & Training',
  'Agriculture & Agro',
  'Social Work & NGO',
  'Trading, Wholesale & Retail',
  'General / Unclassified',
] as const;

export type LeadCategory = (typeof LEAD_CATEGORIES)[number];

export interface CategoryTemplate {
  /** The lead category this template is written for (use it as the schedule's filter.category). */
  category: LeadCategory;
  /** INTAX business types (types.ts slugs) the mail talks about. */
  businessTypes: string[];
  fields: EmailTemplateFields;
}

interface Copy {
  slug: string;
  category: LeadCategory;
  businessTypes: string[];
  /** Short name of the trade, used in the subject and greeting text. */
  trade: string;
  subject: string;
  preheader: string;
  /** First paragraph after the greeting. */
  intro: string;
  bullets: string[];
}

const COPY: Copy[] = [
  {
    slug: 'it-software',
    category: 'IT, Software & Digital',
    businessTypes: ['it_agency'],
    trade: 'agency',
    subject: 'Bill clients by project and hour at {{ lead.business_name | default: "your agency" }}',
    preheader: 'Projects, hours and earning per hour, with GST invoices to clients.',
    intro: 'Agencies and software firms bill by project, milestone and retainer. INTAX keeps that simple:',
    bullets: [
      'Record each project or milestone with the hours spent',
      'See projects done and your real earning per hour',
      'Send GST invoices to clients and see who still owes you',
    ],
  },
  {
    slug: 'manufacturing',
    category: 'Manufacturing & Industrial',
    businessTypes: ['printing', 'bakery', 'furniture_shop'],
    trade: 'unit',
    subject: 'Know your cost per unit at {{ lead.business_name | default: "your unit" }}',
    preheader: 'Raw material, labour and output in one book, with GST invoices.',
    intro: 'For a making business the real question is what each unit costs you. INTAX shows it:',
    bullets: [
      'Record raw material, labour and what you made',
      'See units made and cost per unit, month by month',
      'GST invoices for buyers, and what each supplier and buyer owes',
      'Show your products to buyers on 0op.in from the same stock',
    ],
  },
  {
    slug: 'construction',
    category: 'Construction & Real Estate',
    businessTypes: ['building_material', 'hardware', 'electrician_plumber', 'broker'],
    trade: 'business',
    subject: 'Track contractor credit at {{ lead.business_name | default: "your business" }}',
    preheader: 'Material on credit, freight and dues, in one place.',
    intro: 'Construction work runs on credit: material goes out today, payment comes weeks later. INTAX keeps track:',
    bullets: [
      'Cement, steel, sand and fittings sold on credit, with freight',
      'Each contractor\'s balance, so nothing is forgotten',
      'Margin on what you sell and GST invoices in a minute',
      'Property agents: record deals and commission per deal',
    ],
  },
  {
    slug: 'healthcare',
    category: 'Healthcare & Pharma',
    businessTypes: ['pharmacy', 'clinic', 'dental', 'diagnostic_lab', 'optical'],
    trade: 'practice',
    subject: 'Simple billing for {{ lead.business_name | default: "your medical business" }}',
    preheader: 'Medicine sales, distributor purchases, patients and margin.',
    intro: 'Medical stores, clinics and labs each get their own ready-made book in INTAX:',
    bullets: [
      'Medical stores: medicine sales, distributor purchases, average bill and margin',
      'Clinics and dental: patients, average fee and repeat patients',
      'Labs: tests done and average bill',
      'GST invoices and supplier balances in the same place',
    ],
  },
  {
    slug: 'ecommerce',
    category: 'E-Commerce & Online',
    businessTypes: ['gift_toys', 'cosmetics', 'garments'],
    trade: 'store',
    subject: 'One stock list for {{ lead.business_name | default: "your store" }}: billing and 0op.in',
    preheader: 'Your billing stock also shows your products on 0op.in.',
    intro: 'Selling online means keeping stock, invoices and listings in step. INTAX does it from one list:',
    bullets: [
      'Add a product once: it is in your stock and can show on 0op.in',
      'GST invoices for every order, in under a minute',
      'Stock, margin and average sale at a glance',
    ],
  },
  {
    slug: 'logistics',
    category: 'Logistics & Transport',
    businessTypes: ['goods_transport', 'courier', 'travel_agency', 'auto_rickshaw'],
    trade: 'transport business',
    subject: 'Freight per km and diesel for {{ lead.business_name | default: "your fleet" }}',
    preheader: 'Loads, diesel, repairs and party credit in one book.',
    intro: 'Transport money leaks in diesel, repairs and unpaid freight. INTAX shows where it goes:',
    bullets: [
      'Record each load or trip, with diesel and repairs',
      'See freight per km and mileage for your vehicles',
      'Track freight owed by each party',
      'Couriers and travel agents: parcels or bookings and earning per job',
    ],
  },
  {
    slug: 'engineering-auto',
    category: 'Engineering, Electrical & Auto',
    businessTypes: ['auto_parts', 'electronics', 'repair', 'electrician_plumber'],
    trade: 'business',
    subject: 'Spares, repairs and dues at {{ lead.business_name | default: "your shop" }}',
    preheader: 'Stock, repair jobs and what garages owe you.',
    intro: 'Parts shops and repair businesses sell on credit and do many small jobs. INTAX keeps both clear:',
    bullets: [
      'Spares and appliances stock with margin',
      'Dues from garages and regular buyers',
      'Repair jobs with parts used and average job value',
      'GST invoices in under a minute',
    ],
  },
  {
    slug: 'energy-solar',
    category: 'Energy & Solar',
    businessTypes: ['gas_agency', 'electrician_plumber'],
    trade: 'business',
    subject: 'Installations and dues at {{ lead.business_name | default: "your business" }}',
    preheader: 'Jobs, material, GST invoices and customer balances.',
    intro: 'Energy businesses mix product sales with installation work. INTAX records both in one book:',
    bullets: [
      'Installation jobs with the material and hours used',
      'Gas agencies: cylinders sold and margin',
      'GST invoices and what each customer still owes',
    ],
  },
  {
    slug: 'food-hospitality',
    category: 'Food, FMCG & Hospitality',
    businessTypes: ['kirana', 'bakery', 'dairy', 'tiffin', 'street_food', 'hotel'],
    trade: 'business',
    subject: 'Daily sales and credit for {{ lead.business_name | default: "your business" }}',
    preheader: 'Daily sales, monthly credit, food cost and room bookings.',
    intro: 'Food and hospitality businesses run on daily cash and monthly credit. INTAX has a book for each:',
    bullets: [
      'Kirana and FMCG: daily sales, margin and who owes you',
      'Bakery, tiffin and food stalls: units or meals sold and cost per meal',
      'Dairy: litres and price per litre, on monthly credit',
      'Hotels and PGs: room nights and deposits held',
    ],
  },
  {
    slug: 'textiles',
    category: 'Textiles & Apparel',
    businessTypes: ['garments', 'footwear', 'tailor'],
    trade: 'shop',
    subject: 'Stock and margin for {{ lead.business_name | default: "your shop" }}',
    preheader: 'Garments and footwear stock, stitching orders and 0op.in listing.',
    intro: 'Clothes, fabric and footwear move fast and margins are thin. INTAX shows them clearly:',
    bullets: [
      'Stock, average sale and margin',
      'Tailors and boutiques: stitching orders and earning per order',
      'GST invoices and supplier balances',
      'Show your range to buyers on 0op.in',
    ],
  },
  {
    slug: 'finance-media',
    category: 'Finance, Media & Consultancy',
    businessTypes: ['photography', 'event_planner', 'manpower', 'broker'],
    trade: 'firm',
    subject: 'Client billing for {{ lead.business_name | default: "your firm" }}',
    preheader: 'Shoots, events, contracts or commissions, with GST invoices.',
    intro: 'Service firms earn by job, event, contract or commission. INTAX has a book for each:',
    bullets: [
      'Studios and event planners: shoots or events and average value',
      'Manpower and security agencies: monthly contracts and wages against income',
      'Agents and brokers: deals closed and commission per deal',
      'GST invoices and client balances',
    ],
  },
  {
    slug: 'education',
    category: 'Education & Training',
    businessTypes: ['school', 'gym'],
    trade: 'institute',
    subject: 'Student fees by month at {{ lead.business_name | default: "your institute" }}',
    preheader: 'Fees by student and month, fees due and teacher salaries.',
    intro: 'Schools, coaching classes and academies need to know who has paid this month. INTAX shows it:',
    bullets: [
      'Fees recorded against each student, month by month',
      'See students and fees still due',
      'Teacher and trainer salaries in the same book',
      'Gyms and yoga studios: members and fee per member',
    ],
  },
  {
    slug: 'agriculture',
    category: 'Agriculture & Agro',
    businessTypes: ['agri_inputs', 'farming', 'dairy'],
    trade: 'business',
    subject: 'Credit till harvest, tracked for {{ lead.business_name | default: "your business" }}',
    preheader: 'Farm inputs on credit, produce and cost per unit.',
    intro: 'Agri businesses give credit for months and get paid at harvest. INTAX keeps every account clear:',
    bullets: [
      'Seeds, fertiliser and pesticide sold on credit, farmer by farmer',
      'Margin and dues at a glance',
      'Farms and dairy farms: seed, feed and labour against produce sold',
    ],
  },
  {
    slug: 'ngo',
    category: 'Social Work & NGO',
    businessTypes: [],
    trade: 'organisation',
    subject: 'Clear money records for {{ lead.business_name | default: "your organisation" }}',
    preheader: 'Every rupee in and out, in one simple book.',
    intro: 'Trusts and societies need clean records for members and auditors. INTAX keeps them simple:',
    bullets: [
      'Every payment in and out, with who it was from or to',
      'Month-by-month totals you can share with your members',
      'GST invoices if you also sell products or services',
    ],
  },
  {
    slug: 'trading',
    category: 'Trading, Wholesale & Retail',
    businessTypes: ['kirana', 'hardware', 'electronics', 'stationery', 'jewellery', 'mobile_shop'],
    trade: 'business',
    subject: 'Stock and dues for {{ lead.business_name | default: "your business" }}',
    preheader: 'GST invoices, stock, margin and who owes you.',
    intro: 'Traders sell on cash and credit, to shops and to walk-in buyers. INTAX keeps it in one place:',
    bullets: [
      'GST invoices in under a minute',
      'Stock, margin and average sale',
      'Each buyer\'s and supplier\'s balance, so credit is never lost',
      'Show your products to buyers on 0op.in',
    ],
  },
  {
    slug: 'general',
    category: 'General / Unclassified',
    businessTypes: [],
    trade: 'business',
    subject: 'Simple billing for {{ lead.business_name | default: "your business" }}',
    preheader: 'Pick your business type and get a book made for it.',
    intro: 'INTAX has ready-made books for many kinds of business, from shops and clinics to transport and schools:',
    bullets: [
      'Pick your business type: the book uses the words of your trade',
      'GST invoices, stock and party balances',
      'The numbers that matter for your trade, on one screen',
    ],
  },
];

/** The 16 category templates for a host site's brand and URL. */
export function buildCategoryTemplates(site: SiteBrandConfig): CategoryTemplate[] {
  const b = site.brandName || 'INTAX Billing';
  const u = (site.siteUrl || 'https://intax.in').replace(/\/+$/, '');
  const accent = site.accentColor || '#dc2626'; // renderEmailTemplateHtml validates it
  return COPY.map((c) => ({
    category: c.category,
    businessTypes: c.businessTypes,
    fields: {
      key: `cat-${c.slug}`,
      name: `Category: ${c.category}`,
      tag: 'category',
      layout: 'minimal',
      accentColor: accent,
      brandName: b,
      brandTagline: 'Simple GST Billing & Business Workspace',
      subject: c.subject,
      preheader: c.preheader,
      heading: '{{ greeting }},',
      message:
        `I am writing from ${b}, a simple billing and accounts app for Indian businesses.\n\n` + c.intro,
      bullets: c.bullets.join('\n'),
      highlight: `Free while we are in beta. Try it with your own ${c.trade}'s name in 2 minutes, or reply to this email and we will set it up for you.`,
      buttonText: `Try ${b}`,
      buttonLink: `${u}/demo`,
      signoff: `Warm regards,\nTeam ${b}`,
      footerNote: `${b} • GST billing, stock and accounts for every kind of business.`,
    },
  }));
}
