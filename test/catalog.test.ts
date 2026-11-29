// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import "../src/catalog/the-chips-input";
import "../src/catalog/the-category-form";
import "../src/catalog/the-product-form";
import "../src/catalog/the-brand-form";
import "../src/catalog/the-unit-form";
import "../src/catalog/the-account-form";

type Route = (url: URL, method: string, body: any) => any;
let calls: { url: string; method: string; body: any }[] = [];

function backend(route: Route) {
  calls = [];
  globalThis.fetch = vi.fn(async (u: any, init: any = {}) => {
    const url = new URL(String(u));
    const body = init.body ? JSON.parse(init.body) : undefined;
    const method = (init.method ?? "GET").toUpperCase();
    calls.push({ url: url.pathname + url.search, method, body });
    const out = route(url, method, body);
    if (out === null || out === undefined) {
      return new Response(JSON.stringify({ success: false, message: "no route" }), { status: 404 });
    }
    return new Response(JSON.stringify(out), { status: 200 });
  }) as any;
}

const tick = async (n = 6) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};

async function mount(tag: string, attrs = "") {
  document.body.innerHTML = `<${tag} api="https://app.test" ${attrs}></${tag}>`;
  const el = document.querySelector(tag)! as HTMLElement;
  await tick();
  return el;
}

const q = <T extends HTMLElement>(el: Element, s: string) => el.shadowRoot!.querySelector<T>(s)!;
const qa = <T extends HTMLElement>(el: Element, s: string) => [...el.shadowRoot!.querySelectorAll<T>(s)];

function setModel(el: Element, model: string, value: string, ev = "input") {
  const f = q<HTMLInputElement>(el, `[data-model="${model}"]`);
  f.value = value;
  f.dispatchEvent(new Event(ev, { bubbles: true }));
}

describe("<the-chips-input>", () => {
  it("renders initial chips, adds via Enter/comma, removes via button, and emits the-chips-change", async () => {
    const events: any[] = [];
    document.addEventListener("the-chips-change", (e) => events.push((e as CustomEvent).detail));

    const el = (await mount("the-chips-input", 'label="Specs" name="specs" value=\'["RAM"]\'')) as any;
    expect(el.items).toEqual(["RAM"]);

    const input = q<HTMLInputElement>(el, 'input[data-model="draft"]');
    input.value = "Storage, GPU";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await tick(2);

    expect(el.items).toEqual(["RAM", "Storage", "GPU"]);
    expect(events.at(-1)).toEqual({ name: "specs", items: ["RAM", "Storage", "GPU"] });

    qa<HTMLButtonElement>(el, '[data-action="removeChip"]')[1].click();
    await tick(2);
    expect(el.items).toEqual(["RAM", "GPU"]);
  });
});

describe("<the-category-form>", () => {
  it("loads parent categories, validates name, submits specs + slug, and emits the-category-saved", async () => {
    backend((url, method, body) => {
      if (url.pathname === "/api/islogin/category" && method === "GET") {
        return [{ id: 1, name: "Electronics", category_id: null }];
      }
      if (url.pathname === "/api/islogin/category" && method === "POST") {
        return { id: 2, ...body };
      }
      return null;
    });

    const saved: any[] = [];
    document.addEventListener("the-category-saved", (e) => saved.push((e as CustomEvent).detail));

    const el = await mount("the-category-form");
    expect(qa(el, 'select[data-model="category_id"] option').map((o) => o.textContent)).toEqual([
      "None (top level)",
      "Electronics",
    ]);

    // Submitting empty name shows inline validation error
    q<HTMLButtonElement>(el, 'button[type="submit"]').click();
    await tick(2);
    expect(q(el, ".notice.error").textContent).toContain("Category name is required");

    setModel(el, "name", "Gaming Laptops");
    setModel(el, "category_id", "1", "change");
    setModel(el, "draftSpecs", "RAM, GPU");
    q<HTMLButtonElement>(el, '[data-action="addChip"][data-list="category_products"]').click();
    await tick(2);

    q<HTMLFormElement>(el, "form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await tick();

    const postCall = calls.find((c) => c.method === "POST");
    expect(postCall?.url).toBe("/api/islogin/category");
    expect(postCall?.body).toEqual({
      name: "Gaming Laptops",
      slug: "gaming-laptops",
      category_id: 1,
      category_assets: [],
      consumables: [],
      category_products: ["RAM", "GPU"],
    });
    expect(saved).toHaveLength(1);
    expect(saved[0].category.id).toBe(2);
  });
});

describe("<the-product-form>", () => {
  it("loads lookups, supports AI autofill, creates product + stock, and emits the-product-saved", async () => {
    backend((url, method, body) => {
      if (url.pathname === "/api/islogin/category") return [{ id: 1, name: "Peripherals", category_id: null }];
      if (url.pathname === "/api/islogin/brand") return [{ id: 2, name: "Logitech" }];
      if (url.pathname === "/api/islogin/unit") return [{ id: 3, name: "Pcs" }];
      if (url.pathname === "/api/islogin/book/1/account") return [{ id: 9, name: "Stock Inventory" }];
      if (url.pathname === "/api/islogin/ai/product-lookup" && method === "POST") {
        return {
          ok: true,
          source: "gemini",
          data: {
            name: "MX Master 3S",
            head: "Ergonomic wireless mouse",
            estimated_price: 8999,
            category_name: "Peripherals",
            brand_name: "Logitech",
            unit_name: "Pcs",
          },
        };
      }
      if (url.pathname === "/api/islogin/book/1/product" && method === "POST") {
        return { id: 55, ...body };
      }
      if (url.pathname === "/api/islogin/book/1/stock" && method === "POST") {
        return { id: 77, ...body };
      }
      return null;
    });

    const saved: any[] = [];
    document.addEventListener("the-product-saved", (e) => saved.push((e as CustomEvent).detail));

    const el = await mount(
      "the-product-form",
      'endpoint="/api/islogin/book/1/product" ai-endpoint="/api/islogin/ai/product-lookup" stock-endpoint="/api/islogin/book/1/stock" accounts-endpoint="/api/islogin/book/1/account"',
    );

    setModel(el, "aiQuery", "MX Master 3S");
    q<HTMLButtonElement>(el, '[data-action="runAi"]').click();
    await tick();

    expect(q<HTMLInputElement>(el, '[data-model="name"]').value).toBe("MX Master 3S");
    expect(q<HTMLSelectElement>(el, '[data-model="category_id"]').value).toBe("1");
    expect(q<HTMLSelectElement>(el, '[data-model="brand_id"]').value).toBe("2");

    q<HTMLButtonElement>(el, 'button[type="submit"]').click();
    await tick();

    const prodPost = calls.find((c) => c.url === "/api/islogin/book/1/product" && c.method === "POST");
    const stockPost = calls.find((c) => c.url === "/api/islogin/book/1/stock" && c.method === "POST");
    expect(prodPost?.body).toMatchObject({
      name: "MX Master 3S",
      unit_id: 3,
      category_id: 1,
      brand_id: 2,
      head: "Ergonomic wireless mouse",
    });
    expect(stockPost?.body).toMatchObject({
      product_id: 55,
      account_id: 9,
      unit_id: 3,
      opening_qty: 10,
      public_price: 8999,
      publish: 1,
    });
    expect(saved).toHaveLength(1);
    expect(saved[0].product.id).toBe(55);
  });
});

describe("<the-brand-form> and <the-unit-form>", () => {
  it("validates, submits, and emits events for brand and unit forms", async () => {
    backend((url, method, body) => {
      if (url.pathname === "/api/islogin/brand" && method === "POST") return { id: 4, ...body };
      if (url.pathname === "/api/islogin/unit" && method === "POST") return { id: 5, ...body };
      return null;
    });

    const brandEvents: any[] = [];
    const unitEvents: any[] = [];
    document.addEventListener("the-brand-saved", (e) => brandEvents.push((e as CustomEvent).detail));
    document.addEventListener("the-unit-saved", (e) => unitEvents.push((e as CustomEvent).detail));

    const brandEl = await mount("the-brand-form");
    setModel(brandEl, "name", "Acme");
    q<HTMLButtonElement>(brandEl, 'button[type="submit"]').click();
    await tick();
    expect(brandEvents[0]).toEqual({ brand: { id: 4, name: "Acme" }, payload: { name: "Acme" } });

    const unitEl = await mount("the-unit-form");
    setModel(unitEl, "name", "Dozen");
    q<HTMLButtonElement>(unitEl, 'button[type="submit"]').click();
    await tick();
    expect(unitEvents[0]).toEqual({ unit: { id: 5, name: "Dozen" }, payload: { name: "Dozen" } });
  });
});

describe("<the-product-form> inline prerequisite quick-add", () => {
  it("adds missing category and brand inline and selects them immediately", async () => {
    const cats: any[] = [];
    const brands: any[] = [];
    backend((url, method, body) => {
      if (url.pathname === "/api/islogin/category" && method === "GET") return cats;
      if (url.pathname === "/api/islogin/category" && method === "POST") {
        const row = { id: 10, ...body };
        cats.push(row);
        return row;
      }
      if (url.pathname === "/api/islogin/brand" && method === "GET") return brands;
      if (url.pathname === "/api/islogin/brand" && method === "POST") {
        const row = { id: 20, ...body };
        brands.push(row);
        return row;
      }
      if (url.pathname === "/api/islogin/unit") return [{ id: 1, name: "Pcs" }];
      return null;
    });

    const el = await mount("the-product-form");
    expect(el.shadowRoot!.textContent).toContain("None yet — add one first");

    q<HTMLButtonElement>(el, '[data-action="togglePanel"][data-panel="category"]').click();
    await tick(2);
    setModel(el, "newCategoryName", "Printers");
    q<HTMLButtonElement>(el, '[data-action="saveInlineCategory"]').click();
    await tick();
    expect(q<HTMLSelectElement>(el, '[data-model="category_id"]').value).toBe("10");

    q<HTMLButtonElement>(el, '[data-action="togglePanel"][data-panel="brand"]').click();
    await tick(2);
    setModel(el, "newBrandName", "Canon");
    q<HTMLButtonElement>(el, '[data-action="saveInlineBrand"]').click();
    await tick();
    expect(q<HTMLSelectElement>(el, '[data-model="brand_id"]').value).toBe("20");
  });
});

describe("<the-account-form>", () => {
  it("supports Supplier preset, inline prerequisite creation (group, GSTN, attribute), and saves account", async () => {
    const groups: any[] = [];
    const gstns: any[] = [];
    const attrs: any[] = [];
    backend((url, method, body) => {
      if (url.pathname === "/api/islogin/account_type") {
        return [{ id: 1, name: "trading" }, { id: 5, name: "bs" }];
      }
      if (url.pathname === "/api/islogin/account_type_company" && method === "GET") return groups;
      if (url.pathname === "/api/islogin/account_type_company" && method === "POST") {
        const row = { id: 31, name: body.name, account_type_company_id: body.account_type_company_id ?? null };
        groups.push(row);
        return row;
      }
      if (url.pathname === "/api/islogin/gstn" && method === "GET") return gstns;
      if (url.pathname === "/api/islogin/gstn" && method === "POST") {
        const row = { id: 41, ...body };
        gstns.push(row);
        return row;
      }
      if (url.pathname === "/api/islogin/account_attribute" && method === "GET") return attrs;
      if (url.pathname === "/api/islogin/account_attribute" && method === "POST") {
        const row = { id: 51, ...body };
        attrs.push(row);
        return row;
      }
      if (url.pathname === "/api/islogin/book/1/account" && method === "POST") {
        return { id: 99, ...body };
      }
      return null;
    });

    const saved: any[] = [];
    document.addEventListener("the-account-saved", (e) => saved.push((e as CustomEvent).detail));

    const el = await mount("the-account-form", 'endpoint="/api/islogin/book/1/account" preset="supplier"');

    // Supplier preset matches Balance Sheet ("bs", id 5) and warns that Sundry Creditors group is missing
    expect(q<HTMLSelectElement>(el, '[data-model="account_type_id"]').value).toBe("5");
    expect(el.shadowRoot!.textContent).toContain("No company groups yet");

    // Inline + Add Group pre-fills Sundry Creditors
    q<HTMLButtonElement>(el, '[data-action="openSuggestedGroup"]').click();
    await tick(2);
    expect(q<HTMLInputElement>(el, '[data-model="newGroupName"]').value).toBe("Sundry Creditors");
    q<HTMLButtonElement>(el, '[data-action="saveGroup"]').click();
    await tick();
    expect(q<HTMLSelectElement>(el, '[data-model="account_type_company_id"]').value).toBe("31");

    // Inline + Add GSTN
    q<HTMLButtonElement>(el, '[data-action="togglePanel"][data-panel="gstn"]').click();
    await tick(2);
    setModel(el, "newGstn", "27abcde1234f1z5");
    setModel(el, "newGstnTrade", "Apex Hardware");
    q<HTMLButtonElement>(el, '[data-action="saveGstn"]').click();
    await tick();
    expect(q<HTMLSelectElement>(el, '[data-model="gstn_id"]').value).toBe("41");

    // Inline + Add Attribute for Balance Sheet (account_type_id = 5)
    q<HTMLButtonElement>(el, '[data-action="togglePanel"][data-panel="attr"]').click();
    await tick(2);
    setModel(el, "newAttrName", "Payment Terms");
    q<HTMLButtonElement>(el, '[data-action="saveAttr"]').click();
    await tick();

    // Fill attribute value & supplier account name and save
    const attrInput = q<HTMLInputElement>(el, '[data-attr-id="51"]');
    attrInput.value = "Net 30";
    attrInput.dispatchEvent(new Event("input", { bubbles: true }));
    setModel(el, "name", "Apex Hardware Supplies");

    q<HTMLButtonElement>(el, 'button[type="submit"]').click();
    await tick();

    const postAcc = calls.find((c) => c.url === "/api/islogin/book/1/account" && c.method === "POST");
    expect(postAcc?.body).toEqual({
      name: "Apex Hardware Supplies",
      account_type_id: 5,
      account_type_company_id: 31,
      gstn_id: 41,
      attributes: [{ account_attribute_id: 51, name: "Net 30" }],
    });
    expect(saved).toHaveLength(1);
    expect(saved[0].account.id).toBe(99);
  });
});
