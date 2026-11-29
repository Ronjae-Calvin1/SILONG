// Dev check for the two paths that are hard to try by hand: idle sign-out after 30 minutes, and the
// sign-in 429 countdown. It drives a real browser with Playwright, moves the page's clock with
// `page.clock`, and answers every backend call itself with `page.route`, so the backend does not
// need to run. Nothing in the app is changed for this test.
//
// How to run (from the admin folder, with `npm run dev` running in another terminal):
//   npm install --no-save playwright      (once; --no-save keeps package.json unchanged)
//   npx playwright install chromium       (once)
//   node scripts/dev-check.mjs
// Optional: ADMIN_URL (default http://localhost:5174), API_URL (default http://127.0.0.1:8000/api).

import { chromium } from "playwright";

const ADMIN_URL = process.env.ADMIN_URL ?? "http://localhost:5174";
const API_URL = process.env.API_URL ?? "http://127.0.0.1:8000/api";

const now = () => new Date().toISOString();
const USER = { id: 1, name: "Check Admin", role: "admin", idle_timeout_minutes: 30 };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

let failures = 0;
function check(ok, text) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${text}`);
  if (!ok) failures += 1;
}

// Fake backend answers. `signIn` decides what POST /auth/sign-in answers.
async function fakeBackend(page, signIn, calls) {
  await page.route((url) => url.href.startsWith(API_URL), async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(new URL(API_URL).pathname, "");
    calls.push(`${req.method()} ${path}`);
    const json = (status, body) => route.fulfill({ status, headers: CORS, contentType: "application/json", body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (path === "/auth/sign-in") return signIn(json);
    if (path === "/auth/sign-out") return json(200, { message: "You are signed out." });
    if (path === "/me") return json(200, USER);
    if (path === "/admin/summary")
      return json(200, { new_reports: 0, being_handled: 0, mine: 0, pending_places: 2, removed_centers: 0, server_time: now() });
    if (path === "/admin/reports")
      return json(200, { server_time: now(), refresh_seconds: 10, new_help_count: 0, has_new_help: false, latest_report_id: null, since: null, items: [] });
    if (path === "/facilities") return json(200, []);
    return json(404, { detail: "Not in the dev check." });
  });
}

async function signInForm(page) {
  await page.goto(ADMIN_URL);
  await page.getByLabel("Name").fill("Check Admin");
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "Sign in" }).click();
}

// The countdown sets its next one-second timer after each redraw, so the fake clock moves one second at a time
// and gives the page a moment to redraw in between.
async function seconds(page, n) {
  for (let i = 0; i < n; i += 1) {
    await page.clock.runFor(1000);
    await page.waitForTimeout(5);
  }
}

async function check429(browser) {
  console.log("\n429 countdown (sign-in rate limit)");
  const page = await browser.newPage();
  await page.clock.install();
  const detail = "Too many sign-in tries from your connection. Please try again in about 2 minute(s).";
  await fakeBackend(page, (json) => json(429, { detail }), []);
  await signInForm(page);
  const button = page.locator("button.signin-submit");
  await page.getByText(detail).waitFor();
  check(true, "the server's 429 text is shown as written");
  check((await button.textContent()) === "Wait 2 min" && (await button.isDisabled()), `button says "Wait 2 min" and is disabled (it says "${await button.textContent()}")`);
  await seconds(page, 61);
  check((await button.textContent()) === "Wait 1 min", `after 61 s it says "Wait 1 min" (it says "${await button.textContent()}")`);
  await seconds(page, 60);
  check((await button.textContent()) === "Sign in" && !(await button.isDisabled()), `after 2 min it says "Sign in" again and can be clicked (it says "${await button.textContent()}")`);
  await page.close();
}

async function checkIdle(browser) {
  console.log("\nIdle sign-out (30 minutes without a click or key press)");
  const page = await browser.newPage();
  await page.clock.install();
  const calls = [];
  await fakeBackend(page, (json) => json(200, { token: "dev-check-token", token_type: "bearer", user: USER }), calls);
  await signInForm(page);
  await page.getByText("Check Admin").first().waitFor();
  check(await page.locator(".topbar, .phone-head").isVisible(), "signed in: the console is showing");

  await page.clock.fastForward("29:00");
  check(!(await page.getByRole("heading", { name: "You were signed out" }).isVisible()), "after 29 minutes without use: still signed in (polling does not count as use)");

  await page.mouse.click(5, 300); // the person's own click moves the idle timer
  await page.clock.fastForward("02:00");
  check(!(await page.getByRole("heading", { name: "You were signed out" }).isVisible()), "a click at 29 min, then 2 more minutes: still signed in");

  const before = calls.length;
  await page.clock.fastForward("29:00");
  await page.clock.fastForward("00:20");
  await page.getByRole("heading", { name: "You were signed out" }).waitFor({ timeout: 5000 }).catch(() => undefined);
  check(await page.getByRole("heading", { name: "You were signed out" }).isVisible(), 'after 30 minutes without use: "You were signed out" is showing');
  check(calls.slice(before).includes("POST /auth/sign-out"), "the console told the server (POST /auth/sign-out)");

  const after = calls.length;
  await page.clock.fastForward("01:00");
  const polls = calls.slice(after).filter((c) => c.includes("/admin/"));
  check(polls.length === 0, `no more admin calls after signing out (saw ${polls.length})`);
  await page.close();
}

const browser = await chromium.launch();
try {
  await check429(browser);
  await checkIdle(browser);
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
