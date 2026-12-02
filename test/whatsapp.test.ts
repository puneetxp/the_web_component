// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import "../src/whatsapp/the-whatsapp-settings";
import "../src/whatsapp/the-whatsapp-inbox";
import "../src/whatsapp/the-whatsapp-templates";
import "../src/whatsapp/the-whatsapp-log";

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() {
  for (let i = 0; i < 8; i++) await tick();
}

function mockBackend() {
  const calls: { url: string; method: string; body: any }[] = [];
  globalThis.fetch = vi.fn(async (u: any, init: any = {}) => {
    const url = new URL(String(u), "http://x");
    const method = init.method ?? "GET";
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ url: url.pathname, method, body });
    const ok = (data: any) => new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });

    if (url.pathname.endsWith("/settings")) {
      return ok({
        configured: true,
        readable: true,
        webhook_url: "https://intax.in/api/public/whatsapp/webhook/1",
        otp_template: "",
        calling_enabled: false,
        whatsapp: {
          updated_at: null,
          updated_by: null,
          fields: [
            { key: "access_token", label: "Access Token", secret: true, set: true, hint_value: "••••1234" },
            { key: "phone_number_id", label: "Phone ID", secret: false, set: true, hint_value: "111" },
          ],
        },
        telegram: { updated_at: null, updated_by: null, fields: [] },
      });
    }
    if (url.pathname.endsWith("/messages")) {
      return ok({
        configured: true,
        messages: [
          { id: 1, wa_id: "919876543210", received: 1, status: "received", read: 0, msg: "Hello", created_at: new Date().toISOString() },
        ],
        contacts: [{ wa_id: "919876543210", name: "Asha", unsubscribed: 0 }],
      });
    }
    if (url.pathname.endsWith("/templates")) {
      return ok({
        success: true,
        data: [{ id: "1", name: "hello_world", status: "APPROVED", category: "UTILITY", language: "en", components: [] }],
      });
    }
    if (url.pathname.endsWith("/calls")) return ok({ calls: [] });
    if (url.pathname.endsWith("/send")) {
      return ok({
        success: true,
        message: { id: 2, wa_id: body.to, received: 0, status: "sent", read: 0, msg: body.msg, created_at: new Date().toISOString() },
      });
    }
    return ok({ success: true });
  }) as any;
  return calls;
}

describe("WhatsApp web components", () => {
  it("mounts <the-whatsapp-settings> and renders webhook URL", async () => {
    document.body.innerHTML = "";
    mockBackend();
    const el = document.createElement("the-whatsapp-settings");
    el.setAttribute("endpoint", "/api/islogin/book/1/whatsapp");
    document.body.appendChild(el);
    await settle();
    expect(el.shadowRoot?.textContent).toContain("https://intax.in/api/public/whatsapp/webhook/1");
  });

  it("mounts <the-whatsapp-inbox> and opens a chat", async () => {
    document.body.innerHTML = "";
    const calls = mockBackend();
    const el = document.createElement("the-whatsapp-inbox") as any;
    el.setAttribute("endpoint", "/api/islogin/book/1/whatsapp");
    el.setAttribute("poll", "0");
    document.body.appendChild(el);
    await settle();
    expect(el.shadowRoot?.textContent).toContain("Asha");
    await el.openChat("919876543210");
    await settle();
    expect(calls.some((c) => c.url.endsWith("/read/919876543210"))).toBe(true);
  });

  it("mounts <the-whatsapp-templates> and <the-whatsapp-log>", async () => {
    document.body.innerHTML = "";
    mockBackend();
    const tpl = document.createElement("the-whatsapp-templates");
    tpl.setAttribute("endpoint", "/api/islogin/book/1/whatsapp");
    const log = document.createElement("the-whatsapp-log");
    log.setAttribute("endpoint", "/api/islogin/book/1/whatsapp");
    document.body.append(tpl, log);
    await settle();
    expect(tpl.shadowRoot?.textContent).toContain("hello_world");
    expect(log.shadowRoot?.textContent).toContain("Asha");
  });
});
