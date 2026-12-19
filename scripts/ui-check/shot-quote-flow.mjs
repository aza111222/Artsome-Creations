// Clicks through the quote flow preview (/leads/quote-design) and takes shots: EN, UR, dark, phone.
// Same setup as shot.mjs (fake Supabase + next dev). Shots land in docs/ui-shots/quote-flow/.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const BASE = process.env.SHOT_BASE ?? "http://localhost:3000";
const FAKE = process.env.SHOT_FAKE ?? "http://127.0.0.1:54329";
const OUT = "docs/ui-shots/quote-flow";
const USER = "11111111-1111-4111-8111-111111111111";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.sig`;
const session = { access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user: { id: USER, aud: "authenticated", role: "authenticated", email: "sara@example.com" } };
mkdirSync(OUT, { recursive: true });
await fetch(`${FAKE}/__scene/owner`, { method: "POST" }).catch(() => {});

const browser = await chromium.launch({ executablePath: process.env.SHOT_CHROMIUM || undefined });
async function open({ w, h, ur, dark }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? "dark" : "light" });
  await ctx.addInitScript(([ur, dark]) => {
    if (ur) localStorage.setItem("artsome.language", "ur-Latn");
    if (dark) localStorage.setItem("artsome.theme", "dark");
  }, [ur, dark]);
  await ctx.addCookies([{ name: "sb-127-auth-token", value: `base64-${b64(session)}`, domain: "localhost", path: "/" }]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}/leads/quote-design`, { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: /Quote/ }).waitFor({ timeout: 30000 });
  // The page renders in English first and switches after it loads: wait for the chosen language.
  if (ur) await page.waitForFunction(() => document.documentElement.lang === "ur-Latn");
  await page.waitForTimeout(600);
  return { ctx, page, errors };
}
const rs = (n) => `Rs ${n.toLocaleString("en-US")}`;

// 1) Behaviour, in English.
{
  const { ctx, page, errors } = await open({ w: 1000, h: 1200 });
  const total = () => page.locator("b[aria-live=polite]").innerText();
  const start = await total();
  // Remove a chip: it returns to the dropdown.
  await page.getByRole("button", { name: "Remove Wink emote" }).click();
  const addBtn = page.getByRole("button", { name: "+ Add", exact: true }).first();
  await addBtn.click();
  await page.getByRole("button", { name: "+ Wink emote" }).waitFor();
  assert.notEqual(await total(), start, "total changed after removing a chip");
  // Brief details: closed at first; "i" opens that emote inside the toggle; one at a time; the toggle closes it.
  assert.equal(await page.getByRole("note").count(), 0, "closed by default");
  await page.getByRole("button", { name: "Details of Smile emote" }).click();
  await page.getByRole("note").getByText("Happy face, eyes close, small bounce.", { exact: false }).waitFor();
  await page.getByRole("button", { name: "Details of Angry emote" }).click();
  assert.equal(await page.getByRole("note").count(), 1, "one brief at a time");
  await page.getByRole("note").getByText("Red face", { exact: false }).waitFor();
  await page.screenshot({ path: `${OUT}/en-chip-details.png` });
  await page.getByRole("button", { name: "Brief details" }).first().click();
  assert.equal(await page.getByRole("note").count(), 0, "toggle closes it");
  await page.getByRole("button", { name: "Brief details" }).first().click();
  assert.equal(await page.getByRole("note").count(), 1, "toggle opens the first item");
  await page.getByRole("button", { name: "Brief details" }).first().click();
  // Put it back through the dropdown.
  await page.getByRole("button", { name: "+ Wink emote" }).click();
  assert.equal(await total(), start, "total back after re-adding");
  // Untick a task lowers the total.
  await page.getByRole("checkbox", { name: /Rough Sketch/ }).first().click();
  assert.notEqual(await total(), start);
  await page.getByRole("checkbox", { name: /Rough Sketch/ }).first().click();
  // Extra task: add one the service does not have (Bone Rigging), it counts; unticking it takes it out.
  const beforeExtra = await total();
  await page.getByRole("button", { name: "+ Add task" }).first().click();
  const panel = page.getByRole("dialog");
  await panel.getByPlaceholder(/Search/i).fill("rig");
  await panel.getByText("Bone Rigging").click();
  await page.screenshot({ path: `${OUT}/en-task-panel.png` });
  await panel.getByRole("button", { name: /Add/ }).last().click();
  await page.getByRole("checkbox", { name: /Bone Rigging/ }).first().waitFor();
  assert.notEqual(await total(), beforeExtra, "extra task changes the total");
  await page.screenshot({ path: `${OUT}/en-extra-task.png` });
  await page.getByRole("checkbox", { name: /Bone Rigging/ }).first().click();
  assert.equal(await total(), beforeExtra, "removing the extra task restores the total");
  // Remove every chip in the second line: warning shows, Send disabled.
  await page.getByRole("button", { name: "Remove Crying emote" }).click();
  await page.getByRole("button", { name: "Remove Sleepy emote" }).click();
  await page.getByRole("button", { name: "Remove Forest" }).click();
  await page.getByText("Pick at least one item from the Brief.").first().waitFor();
  // Now both lines: emote has 4 items + 1 free (Crying), add all.
  await page.getByRole("button", { name: /Add all remaining/ }).first().click();
  await page.getByRole("button", { name: "Remove Crying emote" }).waitFor();
  await page.getByRole("button", { name: "Remove Sleepy emote" }).waitFor();
  // Seconds box exists and works.
  await page.getByRole("button", { name: "+", exact: true }).first().click();
  // Empty background line blocks Send.
  const send = page.getByRole("button", { name: "Send to client" });
  assert(await send.isDisabled(), "Send disabled while a line is empty");
  await page.screenshot({ path: `${OUT}/en-empty-line.png` });
  await page.getByRole("button", { name: "+ Add", exact: true }).last().click();
  await page.getByRole("button", { name: "+ Forest" }).click();
  assert(await send.isEnabled(), "Send enabled when all lines are filled");
  // Untick everything in the forest line: total of that line zero, but overall > 0 still sends. Untick all emote tasks too -> zero.
  await send.click();
  await page.getByRole("button", { name: "Sent to client" }).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
}

// 2) Zero total disables Send.
{
  const { ctx, page } = await open({ w: 1000, h: 1200 });
  for (const name of ["Smile emote", "Wink emote", "Angry emote", "Sleepy emote", "Crying emote", "Forest"]) await page.getByRole("button", { name: `Remove ${name}` }).click();
  assert(await page.getByRole("button", { name: "Send to client" }).isDisabled());
  await ctx.close();
}

// 3) Shots.
for (const [tag, o] of [["en", { w: 1000, h: 1500 }], ["ur", { w: 1000, h: 1500, ur: true }], ["dark", { w: 1000, h: 1500, dark: true }], ["phone", { w: 390, h: 1900 }]]) {
  const { ctx, page } = await open(o);
  await page.screenshot({ path: `${OUT}/${tag}-quote.png` });
  await page.getByRole("tab", { name: /Brief/ }).click();
  await page.screenshot({ path: `${OUT}/${tag}-brief.png` });
  await ctx.close();
}
await browser.close();
console.log("quote flow ok");
