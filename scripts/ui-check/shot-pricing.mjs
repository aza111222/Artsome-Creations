// Pricing settings card, its edit sheet, the list, the "?" help and the "Set all to target" preview.
// Same setup as shot-tasks.mjs. SHOT_W/SHOT_H/SHOT_TAG/SHOT_LANG/SHOT_CHROMIUM work the same.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const BASE = process.env.SHOT_BASE ?? "http://localhost:3000";
const FAKE = process.env.SHOT_FAKE ?? "http://127.0.0.1:54329";
const OUT = process.env.SHOT_OUT ?? "docs/ui-shots";
const WIDTH = Number(process.env.SHOT_W ?? 1440);
const HEIGHT = Number(process.env.SHOT_H ?? 1000);
const TAG = process.env.SHOT_TAG ?? "";
const LANG = process.env.SHOT_LANG ?? "en";
const USER = "11111111-1111-4111-8111-111111111111";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.sig`;
const session = { access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user: { id: USER, aud: "authenticated", role: "authenticated", email: "sara@example.com" } };
const shot = (name) => `${OUT}/${name}${TAG}.png`;
const ur = LANG === "ur";

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.SHOT_CHROMIUM || undefined });
const ctx = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await ctx.addInitScript((lang) => {
  try {
    if (lang === "ur") window.localStorage.setItem("artsome.language", "ur-Latn");
  } catch {}
}, LANG);
await ctx.addCookies([{ name: "sb-127-auth-token", value: `base64-${b64(session)}`, domain: "localhost", path: "/" }]);
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && !m.text().includes("hmr") && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await fetch(`${FAKE}/__scene/owner`, { method: "POST" }).catch(() => {});

await page.goto(BASE + "/settings/services", { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Rigged character animation", exact: true }).waitFor({ timeout: 60000 }).catch(() => {});
await page.waitForTimeout(2200);
await page.screenshot({ path: shot("/pricing-list"), fullPage: true });

// "?" help.
await page.getByRole("button", { name: ur ? /Prices kaise/ : /How prices work/ }).first().hover();
await page.waitForTimeout(300);
await page.screenshot({ path: shot("/pricing-help") });
await page.mouse.move(5, 5);

// Edit sheet.
await page.getByRole("button", { name: /^Edit$/ }).first().click();
const sheet = page.locator("dialog[open]").first();
await sheet.waitFor({ timeout: 10000 });
await page.waitForTimeout(400);
await sheet.screenshot({ path: shot("/pricing-sheet") });
// A wrong number shows its own hint.
await sheet.locator("#pricing-hard").fill("1.1");
await sheet.getByRole("button", { name: ur ? /^Save karein$/ : /^Save changes$/ }).click();
await page.waitForTimeout(500);
await sheet.screenshot({ path: shot("/pricing-sheet-error") });
// A value like 1.15 must save now.
await sheet.locator("#pricing-medium").fill("1.15");
await sheet.locator("#pricing-hard").fill("1.75");
await sheet.getByRole("button", { name: ur ? /^Save karein$/ : /^Save changes$/ }).click();
await page.waitForTimeout(900);
console.log("sheet closed after save:", (await page.locator("dialog[open]").count()) === 0);

// Set all to target.
await page.getByRole("button", { name: ur ? /^Sab target par karo$/ : /^Set all to target$/ }).click();
const dlg = page.locator("dialog[open]").first();
await dlg.waitFor({ timeout: 10000 });
await page.waitForTimeout(400);
await dlg.screenshot({ path: shot("/pricing-target") });
await dlg.getByRole("button", { name: /^(Apply to|\d+ services par lagao)/ }).click();
await page.waitForTimeout(600);
await page.screenshot({ path: shot("/pricing-after-apply"), fullPage: true });
await page.locator("ul").filter({ has: page.getByRole("button", { name: "Rigged character animation", exact: true }) }).first().screenshot({ path: shot("/pricing-rows") });

console.log(errors.length ? "console errors:\n" + errors.join("\n") : "no console errors");
await browser.close();
