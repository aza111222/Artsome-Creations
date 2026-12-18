// Add-ons: Add-ons tab + sheet (MODE=edit) and the quote line editor (default). SHOT_LANG=ur, SHOT_DARK=1, SHOT_W/SHOT_H, SHOT_TAG. Needs fake-supabase + next dev (see shot.mjs).
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const BASE="http://localhost:3000", FAKE="http://127.0.0.1:54329";
const OUT=process.env.SHOT_OUT ?? "/tmp/addon-shots", TAG=process.env.SHOT_TAG ?? "";
const LANG=process.env.SHOT_LANG ?? "en", DARK=process.env.SHOT_DARK==="1";
const W=Number(process.env.SHOT_W ?? 1440), H=Number(process.env.SHOT_H ?? 1000);
const MODE=process.env.MODE ?? "quote";
const USER="11111111-1111-4111-8111-111111111111";
const b64=(o)=>Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt=`${b64({alg:"HS256",typ:"JWT"})}.${b64({sub:USER,role:"authenticated",exp:4102444800,aud:"authenticated"})}.sig`;
const session={access_token:jwt,refresh_token:"r",token_type:"bearer",expires_in:3600,expires_at:4102444800,user:{id:USER,aud:"authenticated",role:"authenticated",email:"sara@example.com"}};
mkdirSync(OUT,{recursive:true});
const browser=await chromium.launch({executablePath:"/usr/bin/google-chrome"});
const ctx=await browser.newContext({viewport:{width:W,height:H},colorScheme:DARK?"dark":"light"});
await ctx.addInitScript(([l,d])=>{try{if(l==="ur")localStorage.setItem("artsome.language","ur-Latn");if(d)localStorage.setItem("artsome.theme","dark")}catch{}},[LANG,DARK]);
await ctx.addCookies([{name:"sb-127-auth-token",value:`base64-${b64(session)}`,domain:"localhost",path:"/"}]);
const page=await ctx.newPage(); const errors=[]; page.on("pageerror",e=>errors.push(String(e)));
if (MODE==="edit") {
  await fetch(`${FAKE}/__scene/owner`,{method:"POST"});
  await page.goto(BASE+"/settings/services",{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:"Rigged character animation",exact:true}).waitFor({timeout:40000}); await page.waitForTimeout(1200);
  await page.getByRole("button",{name:/^Add-ons/}).first().click(); await page.waitForTimeout(1200);
  await page.screenshot({path:`${OUT}/addons-tab${TAG}.png`});
  await page.getByRole("button",{name:"Extra character",exact:true}).click(); await page.waitForTimeout(1500);
  await page.screenshot({path:`${OUT}/addon-sheet${TAG}.png`});
} else {
  await fetch(`${FAKE}/__scene/pkg_sales`,{method:"POST"});
  await page.goto(BASE+"/leads",{waitUntil:"domcontentloaded"});
  await page.waitForTimeout(6000);
  await page.getByRole("button",{name:/^(All|Sab) \d/}).nth(1).click(); await page.waitForTimeout(600);
  await page.getByText("Maya Khan").first().click(); await page.waitForTimeout(2500);
  await page.getByRole("link",{name:/Open chat|Chat kholein/}).or(page.getByRole("button",{name:/Open chat|Chat kholein/})).first().click(); await page.waitForTimeout(3000);
  await page.screenshot({path:`${OUT}/dbg-chat${TAG}.png`});
  if (W<700) { await page.getByRole("button",{name:/^(Brief|Quote)/}).first().click(); await page.waitForTimeout(1200); }
  const qt=page.getByRole("tab",{name:/^(Quote|Quote)/}).or(page.getByRole("button",{name:/^Quote/})).first();
  await qt.click().catch(()=>{}); await page.waitForTimeout(2500);
  await page.getByText(/Open to change|Badalne ke liye kholein/).first().click(); await page.waitForTimeout(1500);
  await page.getByRole("button",{name:/Rigged character/}).first().click(); await page.waitForTimeout(1200);
  const more=(n)=>page.getByRole("button",{name:new RegExp(`(Add one more|Aik aur) ${n}|${n} barhayein`)});
  await more("Extra character").click(); await more("Extra character").click(); await more("Extra scene").click(); await page.waitForTimeout(800);
  await page.screenshot({path:`${OUT}/quote-editor${TAG}.png`});
  await page.getByRole("button",{name:/^(Done|Ho gaya)/}).first().click().catch(()=>{}); await page.waitForTimeout(2500);
  await page.screenshot({path:`${OUT}/quote-after${TAG}.png`});
}
console.log(errors.join("\n")||"no page errors"); await browser.close();
