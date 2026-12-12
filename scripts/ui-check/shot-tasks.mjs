// Tasks library screens: the Tasks tab, a task sheet, the service panel steps and its picker (and a swipe on a phone).
// Same setup as shot.mjs. SHOT_W/SHOT_H/SHOT_TAG/SHOT_LANG/SHOT_CHROMIUM work the same.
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
await fetch(`${FAKE}/__scene/owner`, { method: "POST" }).catch(() => {});

await page.goto(BASE + "/settings/services", { waitUntil: "domcontentloaded" });
const firstService = page.getByRole("button", { name: "Rigged character animation", exact: true });
await firstService.waitFor({ timeout: 25000 }).catch(() => {});
await page.waitForTimeout(1800);
const phone = WIDTH < 768;

// Tasks tab.
await page.getByRole("button", { name: /^(Tasks)$/ }).first().click();
await page.waitForTimeout(500);
await page.screenshot({ path: shot("/tasks-tab") });

// A task in its sheet.
await page.getByRole("button", { name: "Inking", exact: true }).first().click();
const sheet = page.locator("dialog[open]").first();
await sheet.waitFor({ timeout: 10000 });
await page.waitForTimeout(350);
await sheet.screenshot({ path: shot("/task-sheet") });
await sheet.getByRole("button", { name: /^(Close|Band karein)$/i }).first().click();
await page.waitForTimeout(400);

// Service panel: steps from the library, and the picker.
await page.getByRole("button", { name: /^(Services)$/ }).first().click();
await page.waitForTimeout(400);
await firstService.first().click();
const panel = page.locator("dialog[open]").first();
await panel.waitFor({ timeout: 10000 });
await page.waitForTimeout(350);
await panel.screenshot({ path: shot("/panel-steps") });
await panel.getByRole("button", { name: /^(Add step from Tasks|Tasks se step add karein)$/i }).click();
await page.waitForTimeout(350);
await panel.getByText(/^(Pick a step|Step chunein)$/).scrollIntoViewIfNeeded();
await panel.screenshot({ path: shot("/panel-picker") });

// A phone swipe on the first step: the red block shows with its gap.
if (phone) {
  const row = panel.locator("ul li").first();
  const box = await row.boundingBox();
  if (box) {
    await page.evaluate(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      const fire = (type, cx) => el?.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: "touch", clientX: cx, clientY: y, isPrimary: true }));
      fire("pointerdown", x);
      for (let i = 1; i <= 12; i++) fire("pointermove", x - i * 10);
      fire("pointerup", x - 120);
    }, [box.x + box.width - 30, box.y + box.height / 2]);
    await page.waitForTimeout(450);
    await panel.screenshot({ path: shot("/panel-swipe") });
  }
}
console.log("console errors:", errors.length ? errors : "none");
await browser.close();
