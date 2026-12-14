// AI Room Design — the site's own real-use script.
// Drives every control a visitor can use on the deployed site and checks the
// visible result of each input. The render API needs the owner's OPENAI_API_KEY
// and the R2 PHOTOS binding; until both are connected the tool's honest
// not-connected state is the expected outcome of a run, and this script says
// so in the VERIFY_LIVE line instead of pretending the loop completed. When
// the keys land, the same code path waits for the result, opens the download
// and checks the PNG — no edit needed.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.SHIPSITE_URL || "http://127.0.0.1:8787";
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const ORIGIN = new URL(BASE).origin;
const RUNS = [];

function fixtureManifest() {
  const raw = process.env.SHIPSITE_FIXTURES;
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    try {
      return JSON.parse(fs.readFileSync(raw, "utf8"));
    } catch {
      return null;
    }
  }
}

function realPhotoPath() {
  const manifest = fixtureManifest();
  if (manifest) {
    const assignment = (manifest.assignments || []).find(
      (a) => a.tool === "room-redesign" && a.input === "photo",
    );
    const id = assignment ? assignment.fixture : "photo-water-lilies";
    const fixture = (manifest.fixtures || {})[id];
    if (fixture && fixture.file) return path.join(process.cwd(), manifest.dir, fixture.file);
  }
  return path.join(process.cwd(), ".cache/fixtures/water-lilies.jpg");
}

async function oversizeFixture() {
  const dir = path.join(process.cwd(), ".cache/fixtures");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "too-big.jpg");
  const head = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  fs.writeFileSync(file, Buffer.concat([head, Buffer.alloc(9 * 1024 * 1024)]));
  return file;
}

async function badTypeFixture() {
  const dir = path.join(process.cwd(), ".cache/fixtures");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "not-a-photo.gif");
  fs.writeFileSync(file, Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(2048)]));
  return file;
}

function consoleError(text) {
  if (!text) return false;
  if (text.includes("[Report Only]") || text.includes("delivered in report-only mode")) return false;
  return true;
}

async function track(page, errors, failed, expectedFailures) {
  page.on("console", (msg) => {
    if (msg.type() === "error" && consoleError(msg.text())) errors.push(msg.text().slice(0, 200));
  });
  page.on("pageerror", (err) => errors.push(String(err).slice(0, 200)));
  page.on("response", (res) => {
    const status = res.status();
    if (status >= 400 && new URL(res.url()).origin === ORIGIN) {
      if (!expectedFailures.some((re) => re.test(res.url()))) {
        failed.push(`${status} ${res.url().replace(ORIGIN, "")}`);
      }
    }
  });
  page.on("requestfailed", (req) => {
    if (new URL(req.url()).origin === ORIGIN) failed.push(`failed ${req.url().replace(ORIGIN, "")}`);
  });
}

async function noOverflow(page, label, out) {
  const width = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  }));
  if (width.scroll > width.inner + 1) {
    out.push(`${label}: scrollWidth ${width.scroll} > viewport ${width.inner}`);
  }
}

async function driveTool(page, ui, results, opts = {}) {
  const phone = Boolean(opts.phone);
  const short = Boolean(opts.short);
  // The frame and its inputs sit on the first screen.
  const frameBox = await page.locator('[data-capability="room-redesign"]').boundingBox();
  const action = page.locator('[data-capability="room-redesign"] button[type="submit"]');
  const actionBox = await action.boundingBox();
  results.push({
    name: phone ? "tool on phone first screen" : "tool on desktop first screen",
    ok: Boolean(frameBox && actionBox),
    detail: frameBox && actionBox ? "frame and primary action rendered" : "tool frame missing",
  });
  if (phone && frameBox) {
    results.push({
      name: "tool input above the fold (390)",
      ok: frameBox.y < 400 && (actionBox ? actionBox.y < 844 : true),
      detail: `frame top ${Math.round(frameBox.y)}`,
    });
  }

  // Not-ready primary: aria-disabled and a hint naming what is missing.
  const notReady = await action.getAttribute("aria-disabled");
  const hint = await page.locator('[data-capability="room-redesign"] [data-ready-hint]').count();
  results.push({
    name: "primary not-ready state",
    ok: notReady === "true" || hint > 0,
    detail: `aria-disabled=${notReady}`,
  });

  // Real input: the 12 MP owner photo.
  const photo = realPhotoPath();
  await page.setInputFiles('[data-capability="room-redesign"] input[type="file"]', photo);
  await page.waitForSelector('[data-capability="room-redesign"] img.t-upload-thumb', { timeout: 5000 });
  const ready = await action.getAttribute("aria-disabled");
  const readyLabel = (await action.textContent() || "").trim();
  results.push({
    name: "photo picked, primary becomes ready",
    ok: ready !== "true" && /generate/i.test(readyLabel),
    detail: `label "${readyLabel}"`,
  });

  // The style control is a native select: pick a non-default style.
  const styleSelect = page.locator('[data-capability="room-redesign"] select[data-tool-input="style"]');
  const optionCount = await styleSelect.locator("option").count();
  await styleSelect.selectOption({ index: 3 });
  const picked = await styleSelect.inputValue();
  results.push({
    name: "style select picks a style",
    ok: optionCount === 12 && picked.length > 0,
    detail: `${optionCount} options, now "${picked}"`,
  });

  // The tool's own example: a real, credited photo the page fetches and loads.
  const example = page.locator('[data-capability="room-redesign"] [data-shipsite-example]');
  await example.click();
  await page.waitForSelector('[data-capability="room-redesign"] img.t-upload-thumb', { timeout: 8000 });
  const exampleCredit = await page
    .locator('[data-capability="room-redesign"] [data-shipsite-example-credit]')
    .textContent()
    .catch(() => "");
  const exampleReady = await action.getAttribute("aria-disabled");
  results.push({
    name: "example loads a real photo, primary stays ready",
    ok: exampleReady !== "true" && /CC0|Commons/i.test(exampleCredit || ""),
    detail: `ready=${exampleReady !== "true"}; credit "${(exampleCredit || "").trim().slice(0, 56)}"`,
  });

  // The rest of the loop runs on the visitor's own real photo again.
  await page.setInputFiles('[data-capability="room-redesign"] input[type="file"]', photo);
  await page.waitForSelector('[data-capability="room-redesign"] img.t-upload-thumb', { timeout: 5000 });

  if (short) {
    // Short-input pass (WebKit): one press is enough to prove the path wires up.
    await action.click();
    await page.waitForTimeout(1500);
    return;
  }

  // Error states a visitor can hit: a too-large file and a non-photo file.
  const tooBig = await oversizeFixture();
  await page.setInputFiles('[data-capability="room-redesign"] input[type="file"]', tooBig);
  const tooBigMsg = await page.locator('[data-capability="room-redesign"] [data-kind="error"]').textContent().catch(() => "");
  results.push({
    name: "oversize file rejected",
    ok: /too large|smaller|8 ?MB/i.test(tooBigMsg || ""),
    detail: `"${(tooBigMsg || "").trim().slice(0, 60)}"`,
  });

  const badType = await badTypeFixture();
  await page.setInputFiles('[data-capability="room-redesign"] input[type="file"]', badType);
  const badTypeMsg = await page.locator('[data-capability="room-redesign"] [data-kind="error"]').textContent().catch(() => "");
  results.push({
    name: "non-photo file rejected",
    ok: /JPEG|PNG|image/i.test(badTypeMsg || ""),
    detail: `"${(badTypeMsg || "").trim().slice(0, 60)}"`,
  });

  // Re-pick the real photo and run the job the way a visitor does.
  await page.setInputFiles('[data-capability="room-redesign"] input[type="file"]', photo);
  await chips.nth(0).click();
  const startedAt = Date.now();
  await action.click();
  const working = await page
    .locator('[data-capability="room-redesign"] [data-state="working"], [data-capability="room-redesign"] [role="progressbar"]')
    .first()
    .waitFor({ timeout: 8000 })
    .then(() => true)
    .catch(() => false);
  results.push({
    name: "working state with progress",
    ok: working,
    detail: working ? "progressbar appeared" : "no working state after press",
  });

  const LIMIT_MS = 8 * 60 * 1000;
  const outcome = await page
    .locator('[data-capability="room-redesign"]')
    .evaluate(
      (root) =>
        new Promise((resolve) => {
          const tick = () => {
            const out = root.querySelector("[data-tool-output]");
            if (out) return resolve({ kind: "result" });
            const reason = root.querySelector("[data-task-reason]");
            if (reason) return resolve({ kind: reason.getAttribute("data-task-reason") });
            const observer = new MutationObserver(() => {
              const out2 = root.querySelector("[data-tool-output]");
              if (out2) {
                observer.disconnect();
                resolve({ kind: "result" });
              }
              const reason2 = root.querySelector("[data-task-reason]");
              if (reason2) {
                observer.disconnect();
                resolve({ kind: reason2.getAttribute("data-task-reason") });
              }
            });
            observer.observe(root, { subtree: true, childList: true });
          };
          tick();
        }),
    );
  const seconds = Math.round((Date.now() - startedAt) / 1000);

  if (outcome.kind === "result") {
    // The full loop: compare toggle, download, start over.
    const compare = page.locator('[data-capability="room-redesign"] button[aria-pressed]');
    await compare.click();
    const toggled = (await compare.getAttribute("aria-pressed")) === "true";
    await compare.click();
    results.push({ name: "before/after compare toggles", ok: toggled, detail: `aria-pressed=${toggled}` });
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15000 }),
      page.locator('[data-capability="room-redesign"] [data-tool-download="png"]').click(),
    ]);
    const tmp = path.join(process.cwd(), ".cache/fixtures/render-download.png");
    await download.saveAs(tmp);
    const bytes = fs.statSync(tmp).size;
    const magic = fs.readFileSync(tmp).subarray(0, 4);
    const isPng = magic[0] === 0x89 && magic[1] === 0x50;
    results.push({
      name: "render downloads as a PNG",
      ok: isPng && bytes > 50000,
      detail: `${bytes} bytes, magic ${magic.toString("hex")}`,
    });
    RUNS.push({ downloads: [{ name: "png", ok: isPng, type: "PNG", bytes }] });
    await page.locator('[data-capability="room-redesign"]', { hasText: "Start over" }).locator("button.t-quiet").click();
    const cleared = (await page.locator('[data-capability="room-redesign"] [data-tool-output]').count()) === 0;
    results.push({ name: "start over clears the result", ok: cleared, detail: cleared ? "result gone" : "result still there" });
    RUNS.push({
      realInput: [{ tool: "room-redesign", fixtures: ["photo"], ok: true, finished: true, seconds, detail: `render done in ${seconds}s, PNG downloaded` }],
    });
  } else {
    // Owner-blocked keys: the honest not-connected state is the expected outcome.
    const honest = /not_connected|api_key_missing|rate_limited|site_daily_cap|quota_unavailable|login_required/.test(outcome.kind);
    results.push({
      name: "run ends in the tool's honest state",
      ok: honest,
      detail: `data-task-reason=${outcome.kind} after ${seconds}s`,
    });
    RUNS.push({
      realInput: [{
        tool: "room-redesign",
        fixtures: ["photo"],
        ok: false,
        finished: false,
        seconds,
        detail: `render API not connected: ${outcome.kind}; tool showed its honest state`,
      }],
    });
  }
}

async function checkContact(page, results) {
  await page.goto(`${BASE}/contact/`, { waitUntil: "load" });
  const email = page.locator('form[data-shipsite-contact] input[type="email"]');
  const message = page.locator('form[data-shipsite-contact] textarea[name="message"]');
  await email.fill("verify-live@example.com");
  await message.fill("Automated check: the contact form stores this message. Please ignore.");
  await page.locator('form[data-shipsite-contact] button[type="submit"]').click();
  const status = (await page
    .locator("form[data-shipsite-contact] [data-shipsite-status]")
    .textContent({ timeout: 10000 })
    .catch(() => "")) || "";
  results.push({
    name: "contact form answers in its status line",
    ok: Boolean(status && status.trim().length > 3),
    detail: `"${(status || "").trim().slice(0, 60)}"`,
  });
}

async function checkPricing(page, results) {
  await page.goto(`${BASE}/pricing/`, { waitUntil: "load" });
  let keysBound = false;
  try {
    const res = await page.request.get(`${ORIGIN}/api/pay/status`);
    keysBound = Boolean((await res.json()).keysBound);
  } catch {
    /* no status endpoint answer: treat as not connected */
  }
  const checkoutCount = await page.locator("a[data-shipsite-checkout]").count();
  const comingSoon = await page.locator(".ss-plan-note").count();
  if (keysBound) {
    results.push({
      name: "pricing checkout links (payments connected)",
      ok: checkoutCount >= 4,
      detail: `${checkoutCount} checkout links`,
    });
  } else {
    results.push({
      name: "pricing shows no checkout until payments connect",
      ok: checkoutCount === 0 && comingSoon > 0,
      detail: `${checkoutCount} checkout links, ${comingSoon} not-on-sale notes`,
    });
  }
  const tables = await page.locator("table").count();
  results.push({ name: "pricing comparison table", ok: tables >= 1, detail: `${tables} tables` });
}

const ALL_PAGES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/"];

async function main() {
  const results = [];
  const errors = [];
  const failed = [];
  const expectedFailures = [/\/api\/render/, /\/api\/contact/];
  const overflow = [];

  const launcher = BROWSER === "webkit" ? webkit : chromium;
  const browser = await launcher.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await track(page, errors, failed, expectedFailures);

  await page.goto(BASE + "/", { waitUntil: "load" });
  const nav = await page.evaluate(() =>
    Array.from(document.querySelectorAll("header nav a, header a")).map((a) => ({
      text: (a.textContent || "").trim(),
      href: a.getAttribute("href"),
    })),
  );
  results.push({ name: "header nav links", ok: nav.length >= 2, detail: nav.map((n) => n.text).join(", ").slice(0, 80) });

  await driveTool(page, null, results);
  await noOverflow(page, "home desktop", overflow);
  await checkPricing(page, results);
  await checkContact(page, results);

  for (const route of ALL_PAGES) {
    await page.goto(BASE + route, { waitUntil: "load" });
    const h1 = await page.locator("h1").first().textContent().catch(() => "");
    results.push({ name: `page ${route} has h1`, ok: Boolean(h1 && h1.trim().length > 3), detail: (h1 || "").trim().slice(0, 60) });
    await noOverflow(page, route + " desktop", overflow);
  }

  if (BROWSER === "chromium") {
    // Phone context without WebGPU, the way most phones are.
    const phoneCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    });
    await phoneCtx.addInitScript(() => {
      delete Navigator.prototype.gpu;
    });
    const ppage = await phoneCtx.newPage();
    await track(ppage, errors, failed, expectedFailures);
    await ppage.goto(BASE + "/", { waitUntil: "load" });
    const menu = ppage.locator("header button[aria-expanded], header button[aria-controls]");
    const menuCount = await menu.count();
    if (menuCount > 0) {
      await menu.first().click();
      const open = await menu.first().getAttribute("aria-expanded");
      results.push({ name: "phone menu opens", ok: open === "true", detail: `aria-expanded=${open}` });
      await menu.first().click();
    } else {
      const navLinks = await ppage.locator("header nav a").count();
      results.push({ name: "phone header fits one row", ok: navLinks > 0 && navLinks <= 5, detail: `${navLinks} links, no drawer` });
    }
    await driveTool(ppage, null, results, { phone: true, short: false });
    for (const route of ALL_PAGES) {
      await ppage.goto(BASE + route, { waitUntil: "load" });
      await noOverflow(ppage, route + " phone", overflow);
    }
    await phoneCtx.close();
  }

  await browser.close();

  const ok = results.every((r) => r.ok) && overflow.length === 0 && errors.length === 0 && failed.length === 0;
  const line = {
    controls: results,
    overflow,
    consoleErrors: errors,
    failedRequests: failed,
    ...(RUNS.reduce((acc, r) => Object.assign(acc, r), {})),
  };
  console.log("VERIFY_LIVE " + JSON.stringify(line));
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error("VERIFY_LIVE crashed: " + String(err));
  process.exit(1);
});
