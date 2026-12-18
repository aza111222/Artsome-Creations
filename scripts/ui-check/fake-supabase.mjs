// Stand-in Supabase for screenshot checks in the cloud (no Docker). NOT the real rules:
// it only answers enough of Auth, PostgREST and the quote functions for the pages to draw.
// Start: node scripts/ui-check/fake-supabase.mjs   (port 54329)
// Change the scene: POST /__scene/<name>  (see SCENES below)
import { createServer } from "node:http";

const PORT = Number(process.env.FAKE_PORT ?? 54329);
const USER = "11111111-1111-4111-8111-111111111111";
const CLIENT = "22222222-2222-4222-8222-222222222222";
export const LEAD = "33333333-3333-4333-8333-333333333333";

const RATES = { rigged_character: [4, 3], animated_emotes: [12, 10], stream_overlay: [40, 32], gif: [15, 12], reel_editing: [25, 20] };
const UNITS = { rigged_character: "second", animated_emotes: "each", stream_overlay: "each", gif: "each" };
const HOURS = { rigged_character: 2, animated_emotes: 6, stream_overlay: 10, gif: 4, reel_editing: 1.5 };
const NUMBERS = { rush_fee_pct: 30, quote_valid_days: 3, advance_pct: 50, max_discount_pct: 15, team_hours_per_day: 16, target_profit_pct: 35, lowest_profit_pct: 15, revision_buffer_pct: 10, difficulty_medium_x: 1.3, difficulty_hard_x: 1.7 };
const BUSY_UNTIL = "2027-01-06";
// The Tasks library (hours are per second / per piece / once per order) and the steps each service picked from it.
let TASKS = [
  { id: "t1", name: "Rough animation", name_ur: null, part: "character", basis: "second", hours: 0.8, sort: 1 },
  { id: "t2", name: "Inking", name_ur: null, part: "character", basis: "second", hours: 0.6, sort: 2 },
  { id: "t3", name: "Coloring", name_ur: null, part: "character", basis: "second", hours: 0.4, sort: 3 },
  { id: "t4", name: "Background painting", name_ur: null, part: "background", basis: "second", hours: 0.5, sort: 4 },
  { id: "t5", name: "Editing", name_ur: null, part: "overall", basis: "second", hours: 0.2, sort: 5 },
  { id: "t6", name: "Character drawing", name_ur: null, part: "character", basis: "item", hours: 2, sort: 6 },
  { id: "t7", name: "Frame animation", name_ur: null, part: "character", basis: "item", hours: 3, sort: 7 },
  { id: "t8", name: "Cleanup", name_ur: null, part: "overall", basis: "item", hours: 1, sort: 8 },
  { id: "t9", name: "Loop and export", name_ur: null, part: "overall", basis: "item", hours: 2, sort: 9 },
  { id: "t10", name: "Rigging", name_ur: null, part: "character", basis: "order", hours: 8, sort: 10 },
  { id: "t11", name: "Storyboard", name_ur: null, part: "overall", basis: "order", hours: 4, sort: 11 },
];
const STEPS = {
  rigged_character: [["t1", "unit"], ["t2", "unit"], ["t3", "unit"], ["t5", "unit"], ["t10", "order"]],
  animated_emotes: [["t6", "unit"], ["t7", "unit"], ["t8", "unit"]],
  stream_overlay: [["t6", "unit"], ["t7", "unit"], ["t8", "unit"], ["t4", "unit"]],
  gif: [["t6", "unit"], ["t9", "unit"]],
};
// Services the Owner added on the Rates page, and package steps.
let extraServices = [
  { key: "reel_editing", label: "Reel editing", name_ur: null, hint_en: "Short videos for social", hint_ur: null, unit: "each", outputs: ["MP4 video"], is_active: true, deleted_at: null },
  { key: "printed_stickers", label: "Printed stickers", name_ur: null, hint_en: "Vinyl stickers, posted", hint_ur: null, unit: "each", outputs: [], is_active: false, deleted_at: null },
];
let packageSteps = [
  { service_key: "animated_emotes", min_qty: 5, pct: 10 },
  { service_key: "animated_emotes", min_qty: 10, pct: 15 },
  { service_key: "reel_editing", min_qty: 10, pct: 10 },
  { service_key: "reel_editing", min_qty: 30, pct: 20 },
];
const serviceOutputs = { rigged_character: ["MP4 video", "GIF", "WebM with transparency"], animated_emotes: ["GIF at 112, 56 and 28 px", "APNG", "WebP"] };
let studioCosts = { cost_per_hour_pkr: 500, usd_rate: 280, abroad_markup_pct: 20 };
const pkgPct = (svc, qty) => packageSteps.filter((s) => s.service_key === svc && s.min_qty <= qty).reduce((m, s) => Math.max(m, s.pct), 0);

const brief = (status, extra = {}) => ({
  lead_id: LEAD,
  project_name: "Wolf stream package",
  overview: "A wolf mascot that waves and howls, and three emotes.",
  services: ["rigged_character", "animated_emotes"],
  length_seconds: 12,
  scenes: 3,
  characters: 1,
  wanted_by: "2027-01-10",
  links: [],
  output_formats: ["MP4 video", "Prores 422"],
  budget_usd: 70,
  estimate_low: 84,
  estimate_high: 135,
  status,
  change_note: null,
  ...extra,
});

let quotes = [];
let lines = [];
let state = { brief: brief("confirmed") };
let role = "salesperson";
let order = null;
let toCheck = [];
let received = [];
let needPm = [];
const PROOF_PNG = (await import("node:fs")).readFileSync(new URL("./proof.png", import.meta.url));
const ORDER = "66666666-6666-4666-8666-666666666666";
const METHODS0 = () => [
  { id: "m1", kind: "bank", provider: "Meezan Bank", account_title: "Artsome Creations", account_number: "PK36MEZN0000001123456702", currency: "PKR", auto_confirm: true, qr_path: null, enabled: true },
  { id: "m2", kind: "bank", provider: "Allied Bank", account_title: "Artsome Creations", account_number: "PK12ABPA0010000123450091", currency: "PKR", auto_confirm: true, qr_path: null, enabled: true },
  { id: "m3", kind: "wallet", provider: "JazzCash", account_title: "Azadar Hussain", account_number: "03001234567", currency: "PKR", auto_confirm: false, qr_path: "qr/jazz.png", enabled: true },
  { id: "m4", kind: "wallet", provider: "Easypaisa", account_title: "Azadar Hussain", account_number: "03451234210", currency: "PKR", auto_confirm: false, qr_path: null, enabled: false },
  { id: "m5", kind: "payoneer", provider: "Payoneer", account_title: "Artsome Creations", account_number: "pay@artsome.studio", currency: "USD", auto_confirm: false, qr_path: null, enabled: true },
];
let methods = METHODS0();
// Studio shifts (owner, 8 Dec): the office time comes from these.
let shifts = [
  { id: "s1", name: "Din", start_hour: 9, hours: 9, break_hours: 1, days: 63, sort: 0 },
  { id: "s2", name: "Raat", start_hour: 21, hours: 9, break_hours: 1, days: 31, sort: 1 },
];
// Kharcha (Owner): monthly costs and team. Same arithmetic as studio_hour_cost in the database.
const EXPENSES0 = () => [
  { id: "e1", name: "Office rent", kind: "rent", amount: 60000, currency: "PKR", every: "month", created_at: "1" },
  { id: "e2", name: "Electricity", kind: "bills", amount: 25000, currency: "PKR", every: "month", created_at: "2" },
  { id: "e3", name: "Internet", kind: "bills", amount: 5000, currency: "PKR", every: "month", created_at: "3" },
  { id: "e4", name: "Adobe After Effects", kind: "software", amount: 23, currency: "USD", every: "month", created_at: "4" },
  { id: "e5", name: "Moho Pro", kind: "software", amount: 120, currency: "USD", every: "year", created_at: "5" },
];
const TEAM0 = () => [
  { id: "m1", profile_id: null, name: "Ali Raza", job: "Artist", pay_type: "fixed", salary_pkr: 60000, is_artist: true, shift_hours: null, days_per_week: null, contract_until: null, created_at: "1" },
  { id: "m2", profile_id: null, name: "Sara Khan", job: "Artist", pay_type: "contract", salary_pkr: 55000, is_artist: true, shift_hours: null, days_per_week: null, contract_until: "2027-06-30", created_at: "2" },
  { id: "m3", profile_id: null, name: "Usman Tariq", job: "PM", pay_type: "fixed", salary_pkr: 70000, is_artist: false, shift_hours: null, days_per_week: null, contract_until: null, created_at: "3" },
  { id: "m4", profile_id: null, name: "Hina Malik", job: "Salesperson", pay_type: "fixed", salary_pkr: 40000, is_artist: false, shift_hours: null, days_per_week: null, contract_until: null, created_at: "4" },
  { id: "m5", profile_id: null, name: "Bilal Ahmed", job: "Artist", pay_type: "freelancer", salary_pkr: null, is_artist: true, shift_hours: null, days_per_week: null, contract_until: null, created_at: "5" },
];
let expenses = EXPENSES0();
let team = TEAM0();
let nextId = 100;
let delayMs = 0;
let delayMs2 = 0;
function officeDaysWeek() {
  let mask = 0;
  for (const s of shifts) mask |= s.days;
  return [0, 1, 2, 3, 4, 5, 6].filter((d) => mask & (1 << d)).length;
}
function officeMinutesWeek() {
  const covered = new Set();
  for (let d = 0; d < 7; d++) {
    for (const s of shifts) {
      if (!((s.days >> d) & 1)) continue;
      const from = Math.round(s.start_hour * 60);
      const to = from + Math.round(s.hours * 60);
      for (let m = from; m < Math.min(to, 1440); m++) covered.add(d * 1440 + m);
      for (let m = 0; m < to - 1440; m++) covered.add(((d + 1) % 7) * 1440 + m);
    }
  }
  return covered.size;
}
const shiftOf = (m) => shifts.find((s) => s.id === m.shift_id) ?? null;
const shiftDays = (s) => [0, 1, 2, 3, 4, 5, 6].filter((d) => (s.days >> d) & 1).length;
// Non-productive hours a month (Owner types them; the timer fills them later).
let nonprod = { leave: 70, equipment: 20, idle: 26.8, meeting: 0 };
function hourCost() {
  const rate = studioCosts.usd_rate ?? null;
  const days = officeDaysWeek();
  const officeHours = Math.round((officeMinutesWeek() / 60) * 52 / 12 * 10) / 10;
  const perMonth = (e) => (e.every === "day" ? days * 52 / 12 : e.every === "week" ? 52 / 12 : e.every === "year" ? 1 / 12 : 1);
  const costs = expenses.filter((e) => e.currency === "PKR" || rate).reduce((s, e) => s + (e.currency === "USD" ? e.amount * rate : e.amount) * perMonth(e), 0);
  const today = new Date().toISOString().slice(0, 10);
  const live = team.filter((m) => m.pay_type !== "freelancer" && (!m.contract_until || m.contract_until >= today));
  const artistPay = live.filter((m) => m.is_artist).reduce((s, m) => s + m.salary_pkr, 0);
  const otherPay = live.filter((m) => !m.is_artist).reduce((s, m) => s + m.salary_pkr, 0);
  const scheduled = Math.round(live.filter((m) => m.is_artist).reduce((s, m) => {
    const sh = shiftOf(m);
    const h = m.work_hours ?? sh?.hours ?? 8;
    const b = m.work_break ?? sh?.break_hours ?? 0;
    const d = sh ? shiftDays(sh) : (m.days_per_week ?? 5);
    return s + Math.max(h - b, 0) * d * 52 / 12;
  }, 0) * 10) / 10;
  const non = Math.round((nonprod.leave + nonprod.equipment + nonprod.idle + nonprod.meeting) * 10) / 10;
  const hrs = Math.max(Math.round((scheduled - non) * 10) / 10, 0);
  const total = costs + artistPay + otherPay;
  const salaries = artistPay + otherPay;
  return {
    costs: Math.round(costs), artist_pay: artistPay, other_pay: otherPay, salaries, total: Math.round(total),
    hours: hrs, hours_scheduled: scheduled, nonproductive_hours: non, nonproductive: { ...nonprod },
    utilization_pct: scheduled > 0 ? Math.round(hrs * 1000 / scheduled) / 10 : null,
    artists: live.filter((m) => m.is_artist).length, days, shifts: shifts.length, usd_rate: rate,
    windows: shifts.map((s) => ({ name: s.name, start: s.start_hour, end: s.start_hour + s.hours, hours: s.hours, days: s.days })),
    office_hours: officeHours,
    missing_rate: expenses.some((e) => e.currency === "USD" && !rate),
    per_hour: hrs > 0 ? Math.round(total / hrs) : null,
    artist_part: hrs > 0 ? Math.round(artistPay / hrs) : null,
    studio_part: hrs > 0 ? Math.round((costs + otherPay) / hrs) : null,
    per_office_hour: officeHours > 0 ? Math.round(total / officeHours) : null,
  };
}
// Price list of the lead on screen. PKR rates: [default, minimum].
let region = { currency: "USD", region_signals: { country: "US", network: "Comcast", tz: "America/New_York", lang: "en-US" }, region_check: false };
const PKR_RATES = { rigged_character: [900, 700], animated_emotes: [1500, 1200], stream_overlay: [6000, 5000], reel_editing: [2500, 2000] };
const PK_SIGNALS = { country: "PK", network: "PTCL", tz: "Asia/Karachi", lang: "en-PK" };

const savedQuote = (status, extra = {}) => {
  quotes = [
    {
      id: "44444444-4444-4444-8444-444444444444", lead_id: LEAD, version: 1, status, target_total: null, client_total: 84,
      rush: false, deadline: "2027-01-11", free_revisions: 2, note_to_client: null, discount_reason: null,
      decision_note: null, valid_until: "2026-12-06T12:00:00Z", ...extra,
    },
  ];
  lines = [
    { quote_id: quotes[0].id, sort: 1, service_key: "rigged_character", qty: 12, unit_price: 4, default_price: 4 },
    { quote_id: quotes[0].id, sort: 2, service_key: "animated_emotes", qty: 3, unit_price: 12, default_price: 12 },
  ];
};

const asking = { target_total: 70, client_total: 70, default_total: 84, final_total: 70, discount_amount: 14, discount_pct: 16.67, discount_reason: "client_budget", earliest_date: "2027-01-11", needs_owner: false };
const makeOrder = (status, payment = null, currency = "USD") => {
  quotes[0].status = "accepted";
  const total = currency === "PKR" ? 21800 : quotes[0].client_total;
  order = { id: ORDER, code: "AC-1042", currency, invoice_no: status === "started" ? "INV-2026-0042" : null, status, total, advance_pct: 50, advance_amount: Math.round(total * 50) / 100, started_at: status === "started" ? "2026-12-04T09:00:00Z" : null, pm_name: status === "started" ? "Usman" : null, payment };
};
const proof = (status, note = null, extra = {}) => ({ id: "77777777-7777-4777-8777-777777777777", status, note, proof_path: `${ORDER}/1764800000-proof.png`, tid: "48213977561", method: "JazzCash", auto: false, submitted_at: "2026-12-04T05:20:00Z", checked_at: null, ...extra });
const SCENES = {
  unconfirmed: () => ((state.brief = brief("sent")), (quotes = []), (lines = [])),
  fresh: () => ((state.brief = brief("confirmed")), (quotes = []), (lines = [])),
  draft: () => ((state.brief = brief("confirmed")), savedQuote("draft")),
  ontime: () => ((state.brief = brief("confirmed", { wanted_by: "2027-01-20", budget_usd: 100 })), savedQuote("draft", { deadline: "2027-01-20" })),
  waiting: () => ((state.brief = brief("confirmed")), savedQuote("needs_approval", { target_total: 70, client_total: 70, discount_reason: "client_budget" })),
  approval: () => ((role = "sales_lead"), (state.brief = brief("confirmed")), savedQuote("needs_approval", asking)),
  approval_early: () => ((role = "sales_lead"), (state.brief = brief("confirmed")), savedQuote("needs_approval", { ...asking, target_total: null, client_total: 84, default_total: 84, final_total: 84, discount_amount: 0, discount_pct: 0, discount_reason: null, deadline: "2027-01-05" })),
  approval_owner: () => ((role = "sales_lead"), (state.brief = brief("confirmed")), savedQuote("needs_approval", { ...asking, target_total: 50, client_total: 50, final_total: 50, discount_amount: 34, discount_pct: 40.48, needs_owner: true })),
  client_sent: () => ((role = "client"), (state.brief = brief("confirmed")), savedQuote("sent", { client_total: 78, final_total: 78, deadline: "2027-01-10", note_to_client: "Good news, we can make 10 January. Here is your quote." })),
  client_plain: () => ((role = "client"), (state.brief = brief("confirmed")), savedQuote("sent", { rush: true, rush_amount: 25.2, final_total: 84, client_total: 109.2, deadline: "2027-01-05" })),
  client_v2: () => {
    role = "client";
    state.brief = brief("confirmed");
    savedQuote("sent", { id: "44444444-4444-4444-8444-444444444442", version: 2, client_total: 72, final_total: 72, deadline: "2027-01-10" });
    quotes.push({ ...quotes[0], id: "44444444-4444-4444-8444-444444444441", version: 1, status: "superseded" });
  },
  owner: () => ((role = "owner"), (expenses = EXPENSES0()), (team = TEAM0()), (shifts = [{ id: "s1", name: "Din", start_hour: 9, hours: 9, break_hours: 1, days: 63, sort: 0 }, { id: "s2", name: "Raat", start_hour: 21, hours: 9, break_hours: 1, days: 31, sort: 1 }], (shifts = shifts))),
  owner_no_artists: () => ((role = "owner"), (expenses = EXPENSES0()), (team = TEAM0().filter((m) => !m.is_artist || m.pay_type === "freelancer"))),
  owner_no_costs: () => ((role = "owner"), (expenses = []), (team = [])),
  brief_draft: () => ((role = "salesperson"), (state.brief = brief("draft")), (quotes = []), (lines = [])),
  // 10 emotes: the Owner's 10+ step lowers the rate without approval.
  pkg_sales: () => ((role = "salesperson"), (state.brief = brief("confirmed", { scenes: 10, budget_usd: 200 })), (quotes = []), (lines = [])),
  pkg_client: () => {
    SCENES.client_sent();
    Object.assign(quotes[0], { client_total: 150, final_total: 150 });
    lines = [
      { quote_id: quotes[0].id, sort: 1, service_key: "rigged_character", qty: 12, unit_price: 4, default_price: 4, list_price: 4 },
      { quote_id: quotes[0].id, sort: 2, service_key: "animated_emotes", qty: 10, unit_price: 10.2, default_price: 10.2, list_price: 12 },
    ];
  },
  owner_empty: () => ((role = "owner"), (bank = { account_title: "", bank_name: "", iban: "" })),
  client_pay_pkr: () => (SCENES.client_sent(), makeOrder("awaiting_advance", null, "PKR")),
  client_checking_auto: () => (SCENES.client_sent(), makeOrder("checking", proof("submitted", null, { method: "Meezan Bank", auto: true, proof_path: null }), "PKR")),
  client_started_pkr: () => (SCENES.client_sent(), makeOrder("started", proof("received", null, { method: "Meezan Bank" }), "PKR")),
  staff_order_pkr: () => ((role = "salesperson"), (state.brief = brief("confirmed")), savedQuote("sent", { client_total: 78, final_total: 78 }), makeOrder("checking", proof("submitted"), "PKR")),
  owner_lead: () => ((role = "owner"), (state.brief = brief("confirmed")), savedQuote("sent", { client_total: 78, final_total: 78 }), makeOrder("started", proof("received"), "PKR")),
  owner_nolead: () => (SCENES.owner_lead(), (order.pm_name = null)),
  client_pay: () => (SCENES.client_sent(), makeOrder("awaiting_advance")),
  client_checking: () => (SCENES.client_sent(), makeOrder("checking", proof("submitted"))),
  client_rejected: () => (SCENES.client_sent(), makeOrder("advance_rejected", proof("rejected", "Only USD 30 arrived. Please send the rest."))),
  client_started: () => (SCENES.client_sent(), makeOrder("started", proof("received"))),
  pm_chat: () => (SCENES.client_started(), (role = "pm")),
  lead_started: () => (SCENES.client_started(), (role = "sales_lead")),
  lead_checking: () => (SCENES.client_checking(), (role = "sales_lead")),
  sales_won: () => (SCENES.client_started(), (role = "salesperson")),
  accountant: () => {
    role = "accountant";
    toCheck = [
      { id: "77777777-7777-4777-8777-777777777777", order_id: ORDER, code: "AC-1042", amount: 10900, currency: "PKR", advance_pct: 50, tid: "48213977561", proof_path: `${ORDER}/1764800000-proof.png`, submitted_at: new Date(Date.now() - 40 * 60000).toISOString(), method: "JazzCash", method_number: "03001234567", client: "Maya Khan", project: "Wolf stream package" },
      { id: "77777777-7777-4777-8777-777777777778", order_id: "66666666-6666-4666-8666-666666666667", code: "AC-1043", amount: 8400, currency: "PKR", advance_pct: 50, tid: "77201844", proof_path: null, submitted_at: new Date(Date.now() - 5 * 3600000).toISOString(), method: "Easypaisa", method_number: "03451234210", client: "Bilal Ahmed", project: "Fox logo GIF" },
      { id: "77777777-7777-4777-8777-777777777779", order_id: "66666666-6666-4666-8666-666666666668", code: "AC-1044", amount: 60, currency: "USD", advance_pct: 50, tid: "PY-55120", proof_path: "66666666-6666-4666-8666-666666666668/1764810000-receipt.pdf", submitted_at: new Date(Date.now() - 2 * 3600000).toISOString(), method: "Payoneer", method_number: "pay@artsome.studio", client: "Kyle R.", project: "Dragon starting soon" },
    ];
  },
  accountant_history: () => {
    SCENES.accountant();
    const day = 86400000;
    const done = (n, id, code, client, amount, method, tid, ago, note) => ({ id, order_id: ORDER, code, amount, currency: "PKR", advance_pct: 50, tid, proof_path: null, submitted_at: new Date(Date.now() - ago * day - 3600000).toISOString(), checked_at: new Date(Date.now() - ago * day).toISOString(), note: note ?? null, method, method_number: "", client, project: "Project " + n });
    received = [
      done(1, "88888888-8888-4888-8888-888888888881", "AC-1038", "Sana Iqbal", 12500, "Meezan Bank", "RAAST-9921", 0.2),
      done(2, "88888888-8888-4888-8888-888888888882", "AC-1035", "Omar Farooq", 6000, "JazzCash", "48100022", 3),
      done(3, "88888888-8888-4888-8888-888888888883", "AC-1021", "Hina Raza", 20000, "Allied Bank", "RAAST-7710", 20),
    ];
  },
  owner_pm: () => {
    role = "owner";
    needPm = [
      { order_id: ORDER, lead_id: LEAD, code: "AC-1042", client: "Maya Khan", project: "Wolf stream package", deadline: "2027-01-10", started_at: "2026-12-04T09:00:00Z" },
      { order_id: "66666666-6666-4666-8666-666666666667", lead_id: LEAD, code: "AC-1043", client: "Bilal Ahmed", project: "Fox logo GIF", deadline: "2026-12-20", started_at: "2026-12-04T10:00:00Z" },
    ];
  },
  accountant_empty: () => (role = "accountant"),
  // Two price lists
  pkr_sales: () => ((role = "salesperson"), (region = { currency: "PKR", region_signals: PK_SIGNALS, region_check: false }), (state.brief = brief("confirmed", { budget_usd: 18000, estimate_low: 16800, estimate_high: 32400 }))),
  pkr_check: () => ((role = "salesperson"), (region = { currency: "USD", region_signals: { country: "PK", network: "PTCL", tz: "Europe/London", lang: "en-GB" }, region_check: true }), (state.brief = brief("confirmed"))),
  pkr_lead: () => (SCENES.pkr_check(), (role = "sales_lead")),
  pkr_asked: () => (SCENES.pkr_check(), (role = "sales_lead"), Object.assign(region, { region_request: "PKR", region_request_note: "Pakistani client in Dubai, insists on local rates. Repeat client." })),
  client_brief_pk: () => ((role = "client"), (region = { currency: "PKR", region_signals: PK_SIGNALS, region_check: false })),
  accountant_pkr: () => (SCENES.accountant(), (toCheck = toCheck.map((x) => ({ ...x, from_abroad: x.code === "AC-1043", net_country: x.code === "AC-1042" ? "AE" : "PK" })))),
  sent: () => ((state.brief = brief("confirmed")), savedQuote("sent")),
  rejected: () => ((state.brief = brief("confirmed")), savedQuote("rejected", { decision_note: "Too much off. Try fewer emotes instead." })),
};

const r2 = (n) => Math.round(n * 100) / 100;
function addWorkDays(from, days) {
  const d = new Date(`${from}T00:00:00Z`);
  let left = Math.max(days, 0);
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) left--;
  }
  return d.toISOString().slice(0, 10);
}

/** Same steps as app_private.price_quote. */
// The studio's add-ons: a name, the steps (Tasks) it covers and ONE price. The minimum never leaves the Owner screens.
let STUDIO_ADDONS = [
  { id: "a1", name: "Extra character", name_ur: null, steps: ["t1", "t2", "t3"], price: 22, min_price: 16, price_pkr: 6000, min_price_pkr: 4500, sort: 1 },
  { id: "a2", name: "Extra scene", name_ur: null, steps: ["t4", "t5"], price: 29, min_price: 22, price_pkr: 8000, min_price_pkr: 6000, sort: 2 },
  { id: "a3", name: "Extra emote", name_ur: null, steps: ["t6", "t7"], price: 10, min_price: 8, price_pkr: 2800, min_price_pkr: 2200, sort: 3 },
];

function priceQuote(pLines, target, rush, deadline) {
  if (!Array.isArray(pLines) || pLines.length < 1 || pLines.length > 20) throw new Error("invalid_lines");
  let def = 0, tot = 0, hours = 0;
  const out = pLines.map((l, i) => {
    const [list, min] = (region.currency === "PKR" ? PKR_RATES : RATES)[l.service] ?? (() => { throw new Error("service_not_found"); })();
    const pkg = pkgPct(l.service, l.qty);
    const d = pkg ? Math.max(r2((list * (100 - pkg)) / 100), min) : list;
    if (!(l.qty > 0) || (l.price ?? 0) < 0) throw new Error("invalid_lines");
    const pkr = region.currency === "PKR";
    const extras = (l.extras ?? []).filter((e) => e.addon_id).map((e) => {
      const a = STUDIO_ADDONS.find((x) => x.id === e.addon_id);
      if (!a) throw new Error("invalid_lines");
      const n = e.qty ?? 1;
      if (!(n >= 1 && n <= 50)) throw new Error("invalid_lines");
      const hrs = a.steps.reduce((m, id) => m + (TASKS.find((t) => t.id === id)?.hours ?? 0), 0);
      return { addon_id: a.id, name: a.name, qty: n, price: r2(n * (pkr ? a.price_pkr : a.price)), min: r2(n * (pkr ? a.min_price_pkr : a.min_price)), hours: n * hrs };
    });
    const exTot = extras.reduce((m, e) => m + e.price, 0);
    const exMin = extras.reduce((m, e) => m + e.min, 0);
    const dd = r2(d + exTot / l.qty), mm = r2(min + exMin / l.qty), ll = r2(list + exTot / l.qty);
    const pr = l.price ?? dd;
    def += r2(l.qty * dd);
    tot += r2(l.qty * pr);
    hours += l.qty * HOURS[l.service] + extras.reduce((m, e) => m + e.hours, 0);
    return { sort: i + 1, service: l.service, qty: l.qty, price: pr, default: dd, min: mm, list: ll, package_pct: pkg, extras: extras.map(({ min: _m, hours: _h, ...e }) => e) };
  });
  if (target != null && target <= 0) throw new Error("invalid_total");
  const final = target ?? tot;
  const factor = tot > 0 ? final / tot : 1;
  const below = [...new Set(out.filter((l) => r2(l.price * factor) < l.min).map((l) => l.service))];
  const discount = Math.max(r2(def - final), 0);
  const pct = def > 0 ? r2((discount * 100) / def) : 0;
  const rushPct = rush ? NUMBERS.rush_fee_pct : 0;
  const rushAmount = r2((final * rushPct) / 100);
  const today = new Date().toISOString().slice(0, 10);
  const earliest = addWorkDays(BUSY_UNTIL > today ? BUSY_UNTIL : today, Math.ceil(hours / NUMBERS.team_hours_per_day));
  return {
    lines: out.map((l) => ({ sort: l.sort, service: l.service, qty: l.qty, price: l.price, default: l.default, final: r2(l.price * factor), list: l.list, package_pct: l.package_pct, extras: l.extras })),
    default_total: r2(def), lines_total: r2(tot), final_total: final, discount, discount_pct: pct,
    max_discount_pct: NUMBERS.max_discount_pct, over_max: pct > NUMBERS.max_discount_pct, below_min: below,
    rush_pct: rushPct, rush_amount: rushAmount, client_total: r2(final + rushAmount), work_hours: hours,
    earliest, early: Boolean(deadline && deadline < earliest && !rush),
  };
}

const tables = () => ({
  profiles: [{ id: USER, display_name: "Sara", status: "active" }],
  user_roles: [{ user_id: USER, role_key: role }],
  session_roles: [{ user_id: USER, role_key: role }],
  leads: (role === "pm" ? (x) => x.slice(0, 1) : (x) => x)([
    {
      id: LEAD, client_id: CLIENT, contact_name: "Maya Khan", contact_email: "maya@example.com", contact_phone: null, source: "chat", stage: order?.status === "started" ? "won" : "interested",
      assigned_to: USER, stage_changed_at: "2026-12-03T09:00:00Z", lost_reason: null, next_step: null, next_step_at: null, respond_by: null,
      created_at: "2026-12-02T10:00:00Z", ...region, lead_briefs: { ...state.brief, project_name: "Wolf stream package" },
      quotes: quotes.map((q) => ({ status: q.status })),
    },
    {
      id: "55555555-5555-4555-8555-555555555555", client_id: null, contact_name: "Bilal Ahmed", contact_email: "bilal@example.com", contact_phone: null,
      source: "manual", lead_source: "linkedin", lead_note: "Saw our reel on LinkedIn, wants a logo GIF.", stage: "new", assigned_to: USER, stage_changed_at: "2026-12-03T08:00:00Z", lost_reason: null, next_step: null, next_step_at: null,
      respond_by: "2026-12-04T20:00:00Z", created_at: "2026-12-03T08:00:00Z",
      lead_briefs: { project_name: "Fox logo GIF", services: ["gif"], length_seconds: 5, wanted_by: null, budget_usd: 60, estimate_low: 50, estimate_high: 90 },
      quotes: [],
    },
  ]),
  lead_messages: ((all) => (role === "pm" ? all.filter((m) => m.id >= 10) : role === "salesperson" && order?.status === "started" ? [] : all))([
    { id: 1, lead_id: LEAD, sender_id: CLIENT, kind: "text", body: "Hi! I need a wolf mascot for my stream, with emotes and an overlay.", created_at: "2026-12-02T10:00:00Z" },
    { id: 2, lead_id: LEAD, sender_id: USER, kind: "text", body: "Lovely idea. I put a brief together for you to check.", created_at: "2026-12-02T10:05:00Z" },
    { id: 3, lead_id: LEAD, sender_id: USER, kind: "brief_sent", body: "Wolf stream package", created_at: "2026-12-02T10:06:00Z" },
    ...(state.brief.status === "confirmed" ? [{ id: 4, lead_id: LEAD, sender_id: CLIENT, kind: "brief_confirmed", body: "", created_at: "2026-12-03T09:00:00Z" }] : []),
    ...(quotes.some((q) => ["sent", "superseded", "accepted"].includes(q.status)) ? [{ id: 5, lead_id: LEAD, sender_id: USER, kind: "quote_sent", body: "Quote 1", created_at: "2026-12-03T11:00:00Z" }] : []),
    ...(order ? [{ id: 7, lead_id: LEAD, sender_id: CLIENT, kind: "quote_accepted", body: "Quote 1", created_at: "2026-12-04T05:00:00Z" }] : []),
    ...(order?.payment ? [{ id: 8, lead_id: LEAD, sender_id: CLIENT, kind: "advance_sent", body: "AC-1042", created_at: "2026-12-04T05:20:00Z" }] : []),
    ...(order?.status === "advance_rejected" ? [{ id: 9, lead_id: LEAD, sender_id: USER, kind: "advance_rejected", body: order.payment.note, created_at: "2026-12-04T06:00:00Z" }] : []),
    ...(order?.status === "started"
      ? [
          { id: 9, lead_id: LEAD, sender_id: USER, kind: "advance_received", body: "AC-1042", created_at: "2026-12-04T09:00:00Z" },
          { id: 10, lead_id: LEAD, sender_id: USER, kind: "project_started", body: "AC-1042", created_at: "2026-12-04T09:00:00Z" },
          { id: 11, lead_id: LEAD, sender_id: USER, kind: "pm_joined", body: "Usman", created_at: "2026-12-04T09:00:00Z" },
          { id: 12, lead_id: LEAD, sender_id: role === "pm" ? USER : "88888888-8888-4888-8888-888888888888", kind: "text", body: "Hi Maya, I am Usman, your project manager. First sketches by Monday.", created_at: "2026-12-04T09:05:00Z" },
        ]
      : []),
    ...(quotes.some((q) => q.version === 2 && q.status === "sent") ? [{ id: 6, lead_id: LEAD, sender_id: USER, kind: "quote_sent", body: "Quote 2", created_at: "2026-12-03T12:00:00Z" }] : []),
  ]),
  lead_briefs: [state.brief],
  lead_brief_items: [],
  quotes,
  quote_lines: lines,
  service_types: [
    ...Object.keys(UNITS).map((key, i) => ({ key, label: { rigged_character: "Rigged character animation", animated_emotes: "Animated emotes", stream_overlay: "Stream overlay", gif: "GIF" }[key], name_ur: null, hint_en: null, hint_ur: null, outputs: serviceOutputs[key] ?? [], unit: UNITS[key], sort: i, is_active: true, deleted_at: null })),
    ...extraServices.map((sv, i) => ({ ...sv, sort: 10 + i })),
  ],
  service_production_hours: Object.entries(HOURS).map(([k, v]) => ({
    service_key: k,
    hours_per_unit: v,
    fixed_order_hours: k === "rigged_character" ? 8 : 0,
    revision_buffer_pct: 10,
  })),
  studio_addons: STUDIO_ADDONS,
  service_addons: [
    { service_key: "rigged_character", sort: 1, name: "Extra character", hours: 3, anim_pct: 70, price: 6000, min_price: 4500, price_pkr: 6000, min_price_pkr: 4500 },
    { service_key: "rigged_character", sort: 2, name: "Extra scene", hours: 1.5, anim_pct: 0, price: 3000, min_price: 2200, price_pkr: 3000, min_price_pkr: 2200 },
    { service_key: "rigged_character", sort: 3, name: "Background", hours: 4, anim_pct: 0, price: 8000, min_price: 6000, price_pkr: 8000, min_price_pkr: 6000 },
  ],
  service_package_steps: packageSteps,
  service_tasks: [...TASKS],
  service_difficulty_examples: [
    { service_key: "rigged_character", part: "character", simple: "One character, flat colour", medium: null, hard: "3 or more characters, detailed outfits" },
    { service_key: "rigged_character", part: "background", simple: "Flat colours, few objects", medium: null, hard: "Full scene with shading" },
  ],
  service_work_steps: Object.entries(STEPS).flatMap(([key, list]) =>
    list.map(([id, per], i) => {
      const t = TASKS.find((x) => x.id === id);
      return { service_key: key, sort: i + 1, task_id: id, name: t.name, name_ur: null, hours: t.hours, per };
    }),
  ),
  studio_costs: Object.entries(studioCosts).map(([key, value]) => ({ key, value })),
  studio_numbers: Object.entries(NUMBERS).map(([key, value]) => ({ key, value })),
  studio_shifts: [...shifts],
  service_rates: [
    ...Object.keys(UNITS).map((k) => ({
      service_key: k,
      price_low: RATES[k][0],
      price_high: RATES[k][0],
      price_low_pkr: PKR_RATES[k]?.[0] ?? null,
      price_high_pkr: PKR_RATES[k]?.[0] ?? null,
      price_order: k === "rigged_character" ? 77 : null,
      price_order_pkr: k === "rigged_character" ? 14000 : null,
    })),
    { service_key: "reel_editing", price_low: 25, price_high: 25, price_low_pkr: 2500, price_high_pkr: 2500, price_order: null, price_order_pkr: null },
    { service_key: "printed_stickers", price_low: 4, price_high: 4, price_low_pkr: 400, price_high_pkr: 400, price_order: null, price_order_pkr: null },
  ],
  service_rate_floors: [
    ...Object.keys(UNITS).map((k) => ({
      service_key: k,
      price_min: RATES[k][1],
      price_min_pkr: PKR_RATES[k]?.[1] ?? null,
      price_min_order: k === "rigged_character" ? 55 : null,
      price_min_order_pkr: k === "rigged_character" ? 10000 : null,
    })),
    { service_key: "reel_editing", price_min: 20, price_min_pkr: 2000, price_min_order: null, price_min_order_pkr: null },
    { service_key: "printed_stickers", price_min: 3, price_min_pkr: 300, price_min_order: null, price_min_order_pkr: null },
  ],
  studio_expenses: expenses,
  team_costs: team,
  studio_settings: [{ key: "sales_lead_sees_min", enabled: true }, { key: "admin_sees_min", enabled: false }],
  payment_methods: methods,
  orders: order ? [{ id: order.id, lead_id: LEAD }] : [],
  studio_numbers_hours: [],
});

function select(table, params) {
  let rows = [...(tables()[table] ?? [])];
  for (const [k, v] of params) {
    if (["select", "order", "limit", "offset"].includes(k)) continue;
    const [op, ...rest] = v.split(".");
    const val = rest.join(".");
    if (op === "eq") rows = rows.filter((r) => String(r[k]) === val);
    if (op === "neq") rows = rows.filter((r) => String(r[k]) !== val);
    if (op === "is") rows = rows.filter((r) => (val === "null" ? r[k] == null : String(r[k]) === val));
    if (op === "in") rows = rows.filter((r) => val.replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/"/g, "")).includes(String(r[k])));
  }
  const order = params.get("order");
  if (order) {
    const [col, dir] = order.split(".");
    rows.sort((a, b) => (a[col] > b[col] ? 1 : -1) * (dir === "desc" ? -1 : 1));
  }
  if (params.get("limit")) rows = rows.slice(0, Number(params.get("limit")));
  return rows;
}

function rpc(name, a) {
  if (name === "brief_setup") return { currency: region.currency, missing: region.currency === "PKR" ? ["gif"] : [] };
  if (name === "estimate_brief") {
    const table = a.p_currency === "PKR" ? { rigged_character: [900, 1800], animated_emotes: [1500, 3000], stream_overlay: [6000, 12000] } : { rigged_character: [4, 7], animated_emotes: [12, 25], stream_overlay: [40, 90], gif: [15, 30] };
    let lo = 0, hi = 0;
    for (const sv of a.p_services ?? []) {
      const [l, h] = table[sv] ?? [0, 0];
      const n = UNITS[sv] === "second" ? Math.max(a.p_length ?? 5, 1) * Math.max(a.p_characters ?? 1, 1) : Math.max(a.p_scenes ?? 1, 1);
      lo += l * n; hi += h * n;
    }
    return [{ low: lo, high: hi }];
  }
  if (name === "set_lead_currency") return (region = { ...region, currency: a.p_currency, region_request: null }), null;
  if (name === "request_lead_currency") return Object.assign(region, { region_request: a.p_currency, region_request_note: a.p_note }), null;
  if (name === "decide_region_request") return Object.assign(region, a.p_approve ? { currency: region.region_request, region_request: null } : { region_request: null, region_decision_note: a.p_note }), null;
  if (name === "mark_paid_abroad") return null;
  if (name === "save_order_fees") return null;
  if (name === "create_manual_lead") return "66666666-6666-4666-8666-666666666666";
  if (name === "save_service") {
    const key = a.p.key ?? a.p.name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const row = extraServices.find((x) => x.key === key);
    if (row) Object.assign(row, { label: a.p.name, unit: a.p.unit, is_active: a.p.active });
    else extraServices.push({ key, label: a.p.name, name_ur: a.p.name_ur, hint_en: a.p.hint, hint_ur: null, unit: a.p.unit, outputs: [], is_active: a.p.active, deleted_at: null });
    packageSteps = packageSteps.filter((x) => x.service_key !== key).concat(a.p.steps.map((x) => ({ service_key: key, min_qty: x.qty, pct: x.pct })));
    return key;
  }
  if (name === "service_usage") return a.p_key === "reel_editing" ? { leads: 2, projects: 1 } : { leads: 0, projects: 0 };
  if (name === "set_service_active") return (extraServices.find((x) => x.key === a.p_key) ?? {}).is_active = a.p_active, null;
  if (name === "delete_service") return (extraServices = extraServices.filter((x) => x.key !== a.p_key)), null;
  if (name === "add_service_output") return (serviceOutputs[a.p_key] = [...(serviceOutputs[a.p_key] ?? []), a.p_text]), null;
  if (name === "admin_list_users")
    return [
      { id: "00000000-0000-0000-0000-0000000000a1", display_name: "Sara", email: "sara@example.com", status: "active", last_sign_in_at: "2026-12-04T10:00:00Z", created_at: "2026-12-02T10:00:00Z", roles: ["owner"] },
      { id: "u2", display_name: "Bilal Ahmed", email: "bilal@example.com", status: "active", last_sign_in_at: "2026-12-04T10:00:00Z", created_at: "2026-12-03T10:00:00Z", roles: ["salesperson"] },
      { id: "u3", display_name: "Hina Khan", email: "hina@example.com", status: "active", created_at: "2026-12-03T11:00:00Z", roles: ["pm", "artist"] },
      { id: "u4", display_name: "Client One", email: "client@example.com", status: "disabled", created_at: "2026-12-04T10:00:00Z", roles: ["client"] },
    ];
  if (name === "save_studio_costs") return (studioCosts = { ...studioCosts, cost_per_hour_pkr: a.p_cost, usd_rate: a.p_rate }), null;
  if (name === "save_task") {
    const x = { ...a.p, id: a.p.id ?? `t${TASKS.length + 20}` };
    if (TASKS.some((t) => t.name.toLowerCase() === x.name.toLowerCase() && t.id !== x.id)) throw new Error("task_name_taken");
    const at = TASKS.findIndex((t) => t.id === x.id);
    if (at >= 0) TASKS[at] = { ...TASKS[at], ...x };
    else TASKS.push({ ...x, sort: TASKS.length + 1 });
    return x.id;
  }
  if (name === "save_difficulty_settings") return (NUMBERS.difficulty_medium_x = a.p.medium, NUMBERS.difficulty_hard_x = a.p.hard, null);
  if (name === "save_difficulty_examples") return null;
  if (name === "delete_task") return (TASKS = TASKS.filter((t) => t.id !== a.p_id)), null;
  if (name === "save_profit_settings") return (NUMBERS.target_profit_pct = a.p.target, NUMBERS.lowest_profit_pct = a.p.lowest, NUMBERS.revision_buffer_pct = a.p.revision, null);
  if (name === "save_abroad_markup") return (studioCosts = { ...studioCosts, abroad_markup_pct: a.p_pct }), null;
  if (name === "quote_addons") return STUDIO_ADDONS.map((x) => ({ id: x.id, name: x.name, name_ur: x.name_ur, price: x.price, price_pkr: x.price_pkr, steps: x.steps.map((id) => ({ name: TASKS.find((t) => t.id === id)?.name, name_ur: null })) }));
  if (name === "save_studio_addon") {
    const x = { id: a.p.id ?? `a${STUDIO_ADDONS.length + 10}`, name: a.p.name, name_ur: a.p.name_ur, steps: a.p.steps, price: a.p.price, min_price: a.p.min, price_pkr: a.p.price_pkr, min_price_pkr: a.p.min_pkr, sort: STUDIO_ADDONS.length + 1 };
    const at = STUDIO_ADDONS.findIndex((y) => y.id === x.id);
    if (at >= 0) STUDIO_ADDONS[at] = { ...STUDIO_ADDONS[at], ...x };
    else STUDIO_ADDONS.push(x);
    return x.id;
  }
  if (name === "delete_studio_addon") return (STUDIO_ADDONS = STUDIO_ADDONS.filter((y) => y.id !== a.p_id)), null;
  if (name === "preview_quote") return priceQuote(a.p_lines, a.p_target, a.p_rush, a.p_deadline);
  if (name === "save_quote") {
    const calc = priceQuote(a.p_lines, a.p_target, a.p_rush, a.p_deadline);
    if (calc.discount > 0 && !a.p_reason) throw new Error("discount_reason_needed");
    let q = quotes.find((x) => ["draft", "needs_approval", "rejected"].includes(x.status));
    if (q?.status === "needs_approval") throw new Error("quote_locked");
    if (!q) {
      const version = quotes.reduce((m, x) => Math.max(m, x.version), 0) + 1;
      q = { id: `44444444-4444-4444-8444-44444444444${version}`, lead_id: LEAD, version, valid_until: null, decision_note: null };
      quotes.unshift(q);
    }
    Object.assign(q, {
      status: "draft", currency: region.currency, target_total: a.p_target, client_total: calc.client_total, rush: a.p_rush, deadline: a.p_deadline,
      free_revisions: a.p_free_revisions, note_to_client: a.p_note, discount_reason: calc.discount > 0 ? a.p_reason : null,
    });
    lines = lines.filter((l) => l.quote_id !== q.id).concat(
      calc.lines.map((l) => ({ quote_id: q.id, sort: l.sort, service_key: l.service, qty: l.qty, unit_price: l.price, default_price: l.default, extras: (a.p_lines[l.sort - 1]?.extras ?? []) })),
    );
    return q.id;
  }
  if (name === "submit_quote") {
    const q = quotes.find((x) => x.id === a.p_quote);
    const ls = lines.filter((l) => l.quote_id === q.id).map((l) => ({ service: l.service_key, qty: l.qty, price: l.unit_price }));
    const calc = priceQuote(ls, q.target_total, q.rush, q.deadline);
    if (calc.below_min.length) throw new Error("below_minimum");
    if (calc.discount > 0 || calc.early) return (q.status = "needs_approval");
    quotes.filter((x) => x.status === "sent").forEach((x) => (x.status = "superseded"));
    q.status = "sent";
    q.valid_until = "2026-12-06T12:00:00Z";
    return "sent";
  }
  if (name === "save_payment_method") {
    const row = { id: a.p_id ?? `m${Date.now()}`, kind: a.p_kind, provider: a.p_provider, account_title: a.p_title, account_number: a.p_kind === "bank" ? a.p_number.replace(/\s/g, "").toUpperCase() : a.p_number, currency: a.p_currency, auto_confirm: a.p_auto, qr_path: a.p_qr, enabled: a.p_enabled };
    methods = a.p_id ? methods.map((m) => (m.id === a.p_id ? row : m)) : [...methods, row];
    return row.id;
  }
  if (name === "delete_payment_method") return (methods = methods.filter((m) => m.id !== a.p_id)), null;
  if (name === "save_shift_rule") {
    const p = a.p;
    const row = { start_hour: p.start, hours: p.hours, break_hours: p.break, days: p.days, name: p.name };
    if (p.id) shifts = shifts.map((s) => (s.id === p.id ? { ...s, ...row } : s));
    else shifts = [...shifts, { id: "s" + nextId++, sort: shifts.length, ...row }];
    return p.id ?? shifts[shifts.length - 1].id;
  }
  if (name === "delete_shift_rule") {
    if (team.some((m) => m.shift_id === a.p_id)) throw new Error("shift_in_use");
    shifts = shifts.filter((s) => s.id !== a.p_id);
    return null;
  }
  if (name === "studio_hour_cost") return hourCost();
  if (name === "save_productivity") {
    nonprod = { leave: Number(a.p.leave), equipment: Number(a.p.equipment), idle: Number(a.p.idle), meeting: Number(a.p.meeting) };
    return null;
  }
  if (name === "save_expense") {
    const row = { ...a.p, amount: Number(a.p.amount), id: a.p.id ?? `e${nextId++}`, created_at: String(nextId) };
    expenses = a.p.id ? expenses.map((e) => (e.id === a.p.id ? { ...e, ...row, created_at: e.created_at } : e)) : [...expenses, row];
    return row.id;
  }
  if (name === "delete_expense") return (expenses = expenses.filter((e) => e.id !== a.p_id)), null;
  if (name === "save_team_member") {
    const p = a.p;
    const row = { id: p.id ?? `m${nextId++}`, profile_id: p.profile_id, name: p.name, job: p.job, pay_type: p.pay_type,
      salary_pkr: p.pay_type === "freelancer" ? null : p.salary, is_artist: !!p.artist, shift_id: p.shift_id ?? null,
      work_hours: p.work_hours ?? null, work_break: p.work_break ?? null,
      days_per_week: p.days ?? null, contract_until: p.pay_type === "contract" ? p.until : null, created_at: String(nextId) };
    team = p.id ? team.map((m) => (m.id === p.id ? { ...row, created_at: m.created_at } : m)) : [...team, row];
    return row.id;
  }
  if (name === "delete_team_member") return (team = team.filter((m) => m.id !== a.p_id)), null;
  if (name === "attach_proof") return (order.payment.proof_path = a.p_path), null;
  if (name === "payments_list") return a.p_status === "submitted" ? toCheck : a.p_status === "received" ? received : [];
  if (name === "projects_needing_pm") return { me: "11111111-1111-4111-8111-111111111111", projects: needPm, pms: [{ id: "88888888-8888-4888-8888-888888888881", name: "Areeba", running: 1 }, { id: "88888888-8888-4888-8888-888888888882", name: "Usman", running: 3 }] };
  if (name === "assign_pm") {
    needPm = needPm.filter((x) => x.order_id !== a.p_order);
    if (order) order.pm_name = a.p_pm === "88888888-8888-4888-8888-888888888881" ? "Areeba" : a.p_pm === "88888888-8888-4888-8888-888888888882" ? "Usman" : "Sara (Owner)";
    return null;
  }
  if (name === "project_scope")
    return {
      order_id: ORDER, code: "AC-1042", started_at: "2026-12-04T09:00:00Z", pm_name: "Usman", project_name: "Wolf stream package",
      overview: "Work: stream package\nA wolf mascot that waves and howls, 3 emotes (hype, love, sleepy) and a purple overlay.\nNOTE: clean and HD.",
      links: ["https://example.com/wolf-reference.png", "https://example.com/font-style"], output_formats: ["MP4", "GIF", "PNG"],
      items: [{ service: "Rigged character animation", unit: "second", qty: 12 }, { service: "Animated emotes", unit: "each", qty: 3 }],
      deadline: "2027-01-10", free_revisions: 2,
    };
  if (name === "decide_advance") {
    if (!a.p_received && !a.p_note) throw new Error("note_needed");
    const hit = toCheck.find((x) => x.id === a.p_payment);
    toCheck = toCheck.filter((x) => x.id !== a.p_payment);
    if (hit && a.p_received) received = [{ ...hit, checked_at: new Date().toISOString() }, ...received];
    return null;
  }
  if (name === "accept_quote") {
    makeOrder("awaiting_advance");
    return ORDER;
  }
  if (name === "order_status") {
    if (!order) return null;
    const cur = order.currency;
    const lines = [{ service: "Rigged character animation", unit: "second", qty: 12, amount: cur === "PKR" ? 13200 : 48 }, { service: "Animated emotes", unit: "each", qty: 3, amount: cur === "PKR" ? 9900 : 36 }];
    return {
      ...order,
      methods: order.status === "started" ? null : methods.filter((m) => m.enabled && m.currency === cur).sort((x, y) => y.auto_confirm - x.auto_confirm).map((m) => ({ id: m.id, kind: m.kind, provider: m.provider, title: m.account_title, number: m.account_number, auto: m.auto_confirm, qr_path: m.qr_path })),
      hours: { windows: shifts.map((s) => ({ name: s.name, start: s.start_hour, end: s.start_hour + s.hours, hours: s.hours, days: s.days })), avg_minutes: 110 },
      invoice: order.status === "started" ? { no: "INV-2026-0042", date: "2026-12-04T09:00:00Z", lines, discount: cur === "PKR" ? 1300 : 6, rush: 0, paid: [{ amount: order.advance_amount, date: "2026-12-04T09:00:00Z", method: order.payment?.method ?? "Meezan Bank", tid: order.payment?.tid ?? "48213977561" }], balance: order.total - order.advance_amount } : null,
    };
  }
  if (name === "submit_advance") {
    const m = methods.find((x) => x.id === a.p_method);
    order.status = "checking";
    order.payment = { ...proof("submitted"), proof_path: a.p_path, tid: a.p_tid, method: m.provider, auto: m.auto_confirm, submitted_at: new Date().toISOString() };
    return order.payment.id;
  }
  if (name === "client_quote") {
    const q = quotes.find((x) => x.status === "sent" || x.status === "accepted");
    if (!q) return null;
    const LABELS = { rigged_character: "Rigged character animation", animated_emotes: "Animated emotes" };
    const ls = lines.filter((l) => l.quote_id === q.id);
    const listOf = (l) => l.list_price ?? l.default_price;
    const regular = ls.reduce((s, l) => s + l.qty * Math.max(l.unit_price, listOf(l)), 0);
    const pkgSaving = ls.reduce((s, l) => s + l.qty * Math.max(listOf(l) - l.default_price, 0), 0);
    const normal = ls.reduce((s, l) => s + l.qty * Math.max(l.unit_price, l.default_price), 0);
    return {
      id: q.id, version: q.version,
      lines: ls.map((l) => ({ service: LABELS[l.service_key] ?? l.service_key, unit: UNITS[l.service_key], qty: l.qty, amount: l.qty * Math.max(l.unit_price, listOf(l)) })),
      regular_total: regular, package_saving: r2(pkgSaving), discount: Math.max(r2(normal - (q.final_total ?? q.client_total)), 0), rush_amount: q.rush_amount ?? 0,
      status: q.status, total: q.client_total, deadline: q.deadline, free_revisions: q.free_revisions, note: q.note_to_client, valid_until: q.valid_until, advance_pct: 50,
    };
  }
  if (name === "decide_quote") {
    const q = quotes.find((x) => x.id === a.p_quote);
    const changed = (a.p_total != null && a.p_total !== q.target_total) || (a.p_deadline != null && a.p_deadline !== q.deadline);
    if ((!a.p_approve || changed) && !a.p_note) throw new Error("note_needed");
    if (!a.p_approve) Object.assign(q, { status: "rejected", decision_note: a.p_note });
    else Object.assign(q, { status: "sent", valid_until: "2026-12-06T12:00:00Z", decision_note: a.p_note, ...(a.p_total != null ? { client_total: a.p_total, target_total: a.p_total } : {}) });
    return null;
  }
  if (name === "withdraw_quote") {
    const q = quotes.find((x) => x.id === a.p_quote);
    q.status = "draft";
    return null;
  }
  return null;
}

const jwt = (() => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.sig`;
})();
export const SESSION = {
  access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800,
  user: { id: USER, aud: "authenticated", role: "authenticated", email: "sara@example.com" },
};

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const cors = {
    "access-control-allow-origin": req.headers.origin ?? "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "*",
    "access-control-allow-credentials": "true",
  };
  if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
  const body = await new Promise((ok) => {
    let s = "";
    req.on("data", (c) => (s += c));
    req.on("end", () => ok(s));
  });
  const send = (code, data) => res.writeHead(code, { ...cors, "content-type": "application/json" }).end(JSON.stringify(data));
  try {
    // Slow answers on purpose, to see loading placeholders: POST /__delay/<ms> (0 = off).
    if (url.pathname.startsWith("/__delay/")) return (delayMs = Number(url.pathname.slice(9))), send(200, { ok: true });
    if (delayMs && url.pathname.startsWith("/rest/")) await new Promise((ok) => setTimeout(ok, delayMs));
    if (url.pathname.startsWith("/__scene/")) {
      role = "salesperson";
      order = null;
      toCheck = [];
      received = [];
      methods = METHODS0();
      needPm = [];
      SCENES[url.pathname.slice(9)]();
      return send(200, { ok: true });
    }
    if (url.pathname.startsWith("/storage/v1/object/sign/")) {
      return send(200, { signedURL: `/object/public-file/proof.png?token=x` });
    }
    if (url.pathname.startsWith("/storage/v1/object/public-file/")) {
      return res.writeHead(200, { ...cors, "content-type": "image/png" }).end(PROOF_PNG);
    }
    if (url.pathname.startsWith("/storage/v1/object/")) {
      return send(200, { Key: url.pathname.slice(19), Id: "x" });
    }
    if (url.pathname === "/auth/v1/user") return send(200, SESSION.user);
    if (url.pathname.startsWith("/auth/v1/")) return send(200, {});
    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      return send(200, rpc(url.pathname.slice(13), body ? JSON.parse(body) : {}));
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      const rows = select(url.pathname.slice(9), url.searchParams);
      if ((req.headers.accept ?? "").includes("vnd.pgrst.object")) {
        return rows.length === 1 ? send(200, rows[0]) : send(406, { code: "PGRST116", message: "no rows", details: "", hint: null });
      }
      return send(200, rows);
    }
    send(404, {});
  } catch (e) {
    send(400, { code: "22023", message: e.message, details: null, hint: null });
  }
}).listen(PORT, () => console.log(`fake supabase on ${PORT}`));
