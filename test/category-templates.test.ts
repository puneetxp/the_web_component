import { describe, expect, it } from "vitest";
import { buildCategoryTemplates, LEAD_CATEGORIES } from "../src/mail/category-templates-data";
import { buildStandardTemplates, renderEmailTemplateHtml } from "../src/mail/mail-templates-data";

const site = { brandName: "INTAX Billing", siteUrl: "https://intax.in/", accentColor: "#dc2626", fromLabel: "" };

describe("category templates", () => {
  const all = buildCategoryTemplates(site);

  it("has exactly one template per lead category", () => {
    expect(all.map((t) => t.category).sort()).toEqual([...LEAD_CATEGORIES].sort());
  });

  it("uses unique cat- keys that do not clash with the standard templates", () => {
    const keys = all.map((t) => t.fields.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every((k) => /^cat-[a-z-]+$/.test(k))).toBe(true);
    const std = new Set(buildStandardTemplates(site).map((p) => p.fields.key));
    expect(keys.some((k) => std.has(k))).toBe(false);
  });

  it("renders with an unsubscribe link, merge tags and the demo link", () => {
    for (const t of all) {
      const html = renderEmailTemplateHtml(t.fields, { renderSample: false });
      expect(html).toContain("{{ unsubscribe_url }}");
      expect(html).toContain("{{ greeting }}");
      expect(html).toContain("https://intax.in/demo");
      expect(t.fields.subject).toContain("{{ lead.business_name");
      expect(t.fields.tag).toBe("category");
    }
  });
});
