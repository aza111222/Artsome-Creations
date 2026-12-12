// Screenshots the app against the fake Supabase (no Docker, no real data).
// 1) node scripts/ui-check/fake-supabase.mjs                       (port 54329)
// 2) NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fake-key npx next dev -p 3000
// 3) node scripts/ui-check/shot.mjs [route]      (SHOT_W/SHOT_H/SHOT_TAG to vary size and file names)
// Shots land in docs/ui-shots/. A signed session cookie is set, so no login form is needed.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const BASE = process.env.SHOT_BASE ?? "http://localhost:3000";
const FAKE = process.env.SHOT_FAKE ?? "http://127.0.0.1:54329";
const OUT = process.env.SHOT_OUT ?? "docs/ui-shots";
const ROUTE = process.argv[2] ?? "/settings/services";
const WIDTH = Number(process.env.SHOT_W ?? 1440);
const HEIGHT = Number(process.env.SHOT_H ?? 1000);
const TAG = process.env.SHOT_TAG ?? "";
const LANG = process.env.SHOT_LANG ?? "en";
const DARK = process.env.SHOT_DARK === "1";
const USER = "11111111-1111-4111-8111-111111111111";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.sig`;
const session = {
  access_token: jwt,
  refresh_token: "r",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: 4102444800,
  user: { id: USER, aud: "authenticated", role: "authenticated", email: "sara@example.com" },
};
const shot = (name) => `${OUT}/${name}${TAG}.png`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.SHOT_CHROMIUM || undefined });
const ctx = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, colorScheme: DARK ? "dark" : "light" });
await ctx.addInitScript(
  ([lang, dark]) => {
    try {
      if (lang === "ur") window.localStorage.setItem("artsome.language", "ur-Latn");
      if (dark) window.localStorage.setItem("artsome.theme", "dark");
    } catch {
      // Storage blocked: the page just uses its defaults.
    }
  },
  [LANG, DARK],
);
await ctx.addCookies([{ name: "sb-127-auth-token", value: `base64-${b64(session)}`, domain: "localhost", path: "/" }]);

const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && !m.text().includes("hmr") && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));

// Studio settings only opens for the Owner, and the fake starts as a salesperson.
await fetch(`${FAKE}/__scene/owner`, { method: "POST" }).catch(() => {});

await page.goto(BASE + ROUTE, { waitUntil: "domcontentloaded" });
// Settings streams behind a suspense boundary: wait for real rows, not skeletons.
const firstService = page.getByRole("button", { name: "Rigged character animation", exact: true });
await firstService.waitFor({ timeout: 25000 }).catch(() => {});
// The prices count up when the page opens; wait for the numbers to land.
await page.waitForTimeout(1800);
console.log("url now:", page.url());
await page.screenshot({ path: shot("/page") });

if (await firstService.count()) {
  await firstService.first().click();
  const dialog = page.locator("dialog[open]").first();
  await dialog.waitFor({ timeout: 10000 });
  await page.waitForTimeout(300);
  await dialog.screenshot({ path: shot("/panel-service") });

  // Two more steps (one starts empty): one per order, two per second, so the example box shows a full sum.
  const add = dialog.getByRole("button", { name: /^(Add work step|Work step add karein)$/i });
  for (let n = 0; n < 2; n++) {
    await add.click();
    await page.waitForTimeout(150);
  }
  const steps = [
    { i: 1, name: "Rigging", hours: "4", per: "order" },
    { i: 2, name: "Rough animate", hours: "1.6", per: "unit" },
    { i: 3, name: "Inking", hours: "1.2", per: "unit" },
  ];
  for (const s of steps) {
    await dialog.getByLabel(new RegExp(`^Step ${s.i}$`, "i")).fill(s.name);
    await dialog.getByLabel(new RegExp(`^(Hours|Ghante) ${s.i}$`, "i")).fill(s.hours);
    await dialog.getByLabel(new RegExp(`^(Applies to|Kis par) ${s.i}$`, "i")).selectOption(s.per);
  }
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot("/panel-steps") });
  await dialog.screenshot({ path: shot("/panel-steps-only") });

  // Prices: per unit and once per order, with the cost of both.
  await dialog.evaluate((d) => {
    const form = d.querySelector("form");
    if (form) form.scrollTop = form.scrollHeight;
    d.scrollTop = d.scrollHeight;
  });
  await page.waitForTimeout(300);
  await dialog.screenshot({ path: shot("/panel-prices") });

  // Add-ons of this service.
  const addonsBtn = dialog.getByRole("button", { name: /(Add-ons for this service|Add-ons \(is service ke\)|Hide add-ons|Add-ons chhupayein)/i });
  if (await addonsBtn.count()) {
    await addonsBtn.first().click();
    await page.waitForTimeout(300);
    await dialog.evaluate((d) => {
      d.scrollTop = d.scrollHeight;
    });
    await page.waitForTimeout(200);
    await dialog.screenshot({ path: shot("/panel-addons") });
  }

  await dialog.getByRole("button", { name: /^(Close|Band karein)$/i }).first().click().catch(() => {});
  await page.waitForTimeout(400);

  // Test order: hours, cost and profit of one order.
  const testBtn = page.getByRole("button", { name: /^Test order$/i });
  if (await testBtn.count()) {
    await testBtn.first().click();
    const test = page.locator("dialog[open]").first();
    await test.waitFor({ timeout: 10000 });
    await page.waitForTimeout(300);
    await test.screenshot({ path: shot("/test-order") });
    const addOn = test.getByRole("button", { name: /^(Extra character|Extra scene|Background)$/i }).first();
    if (await addOn.count()) {
      await addOn.click();
      await page.waitForTimeout(250);
    }
    await test.evaluate((d) => {
      d.scrollTop = d.scrollHeight;
    });
    await page.waitForTimeout(200);
    await test.screenshot({ path: shot("/test-order-bottom") });
    await test.getByRole("button", { name: /^(Close|Band karein)$/i }).first().click().catch(() => {});
  }
}

// Costs: the rate from the artists' productive hours.
await page.goto(BASE + "/settings/costs", { waitUntil: "domcontentloaded" });
await page.getByText(/One productive hour costs|Ek productive ghante ka kharcha/i).first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(600);
await page.screenshot({ path: shot("/costs") });
console.log("console errors:", errors.length ? errors.slice(0, 4).join("\n") : "none");
await browser.close();
