// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import "../src/catalog/the-chips-input";
import "../src/catalog/the-category-form";
import "../src/catalog/the-product-form";
import "../src/catalog/the-brand-form";
import "../src/catalog/the-unit-form";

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
