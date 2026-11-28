// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import "../src/mail/the-mail-log";

it("<the-mail-log> Retry failed posts to /v1/sends/retry and says what happened", async () => {
  const calls: { url: string; method: string }[] = [];
  globalThis.fetch = vi.fn(async (u: any, init: any = {}) => {
    const url = new URL(String(u), "http://x");
    calls.push({ url: url.pathname, method: init.method ?? "GET" });
    const body = url.pathname.endsWith("/v1/sends/retry")
      ? { requeued: 3, skipped: 1, next_day: 0 }
      : { sends: [], events: [], suppressions: [] };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as any;
  const el = document.createElement("the-mail-log");
  el.setAttribute("endpoint", "/api/isuper/mail/campaign");
  document.body.appendChild(el);
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  el.shadowRoot!.querySelector<HTMLElement>('[data-action="retry"]')!.click();
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
  expect(calls.some((c) => c.method === "POST" && c.url === "/api/isuper/mail/campaign/v1/sends/retry")).toBe(true);
  expect(el.shadowRoot!.textContent).toContain("3 failed mails back in today's queue; 1 not retried");
});
