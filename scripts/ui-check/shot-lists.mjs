// Services and Tasks tabs (14 Dec): toolbar with search + filter chips, task icons. Setup and env as shot-fixes.mjs.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const BASE = process.env.SHOT_BASE ?? "http://localhost:3000";
const FAKE = process.env.SHOT_FAKE ?? "http://127.0.0.1:54329";
const OUT = process.env.SHOT_OUT ?? "/tmp/lists";
const WIDTH = Number(process.env.SHOT_W ?? 1440);
const HEIGHT = Number(process.env.SHOT_H ?? 1000);
const LANG = process.env.SHOT_LANG ?? "en";
const DARK = process.env.SHOT_DARK === "1";
const USER = "11111111-1111-4111-8111-111111111111";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.sig`;
const session = { access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user: { id: USER, aud: "authenticated", role: "authenticated", email: "sara@example.com" } };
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
await page.waitForTimeout(7000);
await page.locator("main, body").first().evaluate(() => {});
// The app scrolls inside its main area: scroll the toolbar into view.
const bar = page.locator("input[placeholder]").first();
await bar.scrollIntoViewIfNeeded().catch(() => {});
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/services.png` });
await bar.fill("emo");
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/services-search.png` });
await bar.fill("");
await page.getByRole("button", { name: /^(Tasks|Tasks)$/ }).first().click();
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/tasks.png` });
console.log(errors.length ? errors.join("\n") : "no page errors");
await browser.close();
