// Payments page toolbar (16 Dec). Same setup as shot-lists.mjs.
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
await fetch(`${FAKE}/__scene/${process.env.SHOT_SCENE ?? "accountant"}`, { method: "POST" }).catch(() => {});
await page.goto(BASE + "/payments", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
const box = async () => JSON.stringify(await page.evaluate(() => { const g = document.querySelector('[role="group"]'); const m = document.querySelector("main"); const tl = document.querySelector('[role="tablist"]'); return { tabScrollbar: tl.scrollHeight > tl.clientHeight, tablistTop: Math.round(tl.getBoundingClientRect().top), toggleTop: g && Math.round(g.getBoundingClientRect().top), scroll: m.scrollTop }; }));
await page.screenshot({ path: `${OUT}/payments${process.env.SHOT_TAG ?? ""}.png` });
console.log("to check", await box());
await page.getByRole("tab").nth(1).click();
await page.waitForTimeout(1500);
console.log("received", await box());
await page.screenshot({ path: `${OUT}/payments-received${process.env.SHOT_TAG ?? ""}.png` });
console.log(errors.length ? errors.join("\n") : "no page errors");
await browser.close();
