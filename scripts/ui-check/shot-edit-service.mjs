// Edit service full page (14 Dec). Setup and env as shot-fixes.mjs; shots go to SHOT_OUT (default /tmp/edit-shots).
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const BASE = process.env.SHOT_BASE ?? "http://localhost:3000";
const FAKE = process.env.SHOT_FAKE ?? "http://127.0.0.1:54329";
const OUT = process.env.SHOT_OUT ?? "/tmp/edit-shots";
const WIDTH = Number(process.env.SHOT_W ?? 1440);
const HEIGHT = Number(process.env.SHOT_H ?? 1000);
const TAG = process.env.SHOT_TAG ?? "";
const LANG = process.env.SHOT_LANG ?? "en";
const DARK = process.env.SHOT_DARK === "1";
const SERVICE = process.env.SHOT_SERVICE ?? "Rigged character animation";
const USER = "11111111-1111-4111-8111-111111111111";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.sig`;
const session = { access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user: { id: USER, aud: "authenticated", role: "authenticated", email: "sara@example.com" } };
const shot = (name) => `${OUT}/${name}${TAG}.png`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.SHOT_CHROMIUM || undefined });
const ctx = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, colorScheme: DARK ? "dark" : "light" });
await ctx.addInitScript(([lang, dark]) => {
  try {
    if (lang === "ur") window.localStorage.setItem("artsome.language", "ur-Latn");
    if (dark) window.localStorage.setItem("artsome.theme", "dark");
  } catch {}
}, [LANG, DARK]);
await ctx.addCookies([{ name: "sb-127-auth-token", value: `base64-${b64(session)}`, domain: "localhost", path: "/" }]);
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await fetch(`${FAKE}/__scene/owner`, { method: "POST" }).catch(() => {});
await page.goto(BASE + "/settings/services", { waitUntil: "domcontentloaded" });
const btn = page.getByRole("button", { name: SERVICE, exact: true });
await btn.waitFor({ timeout: 30000 });
await page.waitForTimeout(1500);
await btn.click();
await page.waitForTimeout(1200);
await page.screenshot({ path: shot("edit-top") });
await page.screenshot({ path: shot("edit-fullpage"), fullPage: true });
const scrollTo = async (sel) => { await page.locator(sel).last().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(400); };
await scrollTo("form section:nth-of-type(3)");
await page.screenshot({ path: shot("edit-price") });
// Quick fill, open the folded rows, then a full shot again.
const fill = page.getByRole("button", { name: /Fill prices|Price bharein/ });
if (await fill.isEnabled().catch(() => false)) await fill.click();
await page.getByRole("button", { name: /^Package discount/ }).first().click().catch(() => {});
await page.waitForTimeout(500);
await scrollTo("form section:nth-of-type(3)");
await page.screenshot({ path: shot("edit-filled") });
await scrollTo("text=Show to new clients");
await page.screenshot({ path: shot("edit-bottom") });
// Add steps: right side panel, pick two.
await scrollTo("form section:nth-of-type(2)");
await page.getByRole("button", { name: /^(Add step|Step add karein)$/ }).first().click().catch(() => {});
await page.waitForTimeout(700);
const boxes = page.locator("dialog[open] input[type=checkbox]:not([disabled])");
for (const i of [0, 1]) await boxes.nth(i).check({ force: true }).catch(() => {});
await page.waitForTimeout(300);
await page.screenshot({ path: shot("edit-addsteps") });
await page.keyboard.press("Escape");
await page.waitForTimeout(600);
// Difficulty examples: right side panel.
await page.getByRole("button", { name: /^Difficulty/ }).first().click().catch(() => {});
await page.waitForTimeout(700);
await page.screenshot({ path: shot("edit-difficulty") });
console.log(errors.length ? errors.join("\n") : "no page errors");
await browser.close();
