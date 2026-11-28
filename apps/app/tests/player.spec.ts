import { expect, test, type Page, type Request } from "@playwright/test";

// Short slots keep the suite fast; the default (10 s) is covered by the domain unit tests.
const START_URL = "/?slotSeconds=3";

async function readPlays(page: Page): Promise<any[]> {
  return page.evaluate(
    () =>
      new Promise<any[]>((resolve, reject) => {
        const req = indexedDB.open("oap");
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("plays")) return resolve([]);
          const all = db.transaction("plays").objectStore("plays").getAll();
          all.onsuccess = () => resolve((all.result as any[]).sort((a, b) => a.sequence - b.sequence));
          all.onerror = () => reject(all.error);
        };
        req.onerror = () => reject(req.error);
      }),
  );
}

async function startPlaying(page: Page, url = START_URL) {
  await page.goto(url);
  await page.getByTestId("start").click();
  await page.getByTestId("explain-continue").click(); // first run only
  await expect(page.getByTestId("ad")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("toggle-diagnostics").click(); // show the diagnostics panel
}

async function hidePage(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

test("1. Start plays ads in landscape and saves one record per completed slot", async ({ page }) => {
  await startPlaying(page);
  const first = await page.getByTestId("ad").getAttribute("data-ad-id");
  await expect.poll(async () => (await readPlays(page)).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(3);
  const plays = await readPlays(page);
  for (const p of plays) {
    expect(p.schema_version).toBe(1);
    expect(p.completed).toBe(true);
    expect(p.orientation).toBe("landscape");
    expect(p.elapsed_ms).toBeGreaterThanOrEqual(2900);
    expect(p.people_counted).toBeNull(); // counting arrives on Day 2
    expect(p.camera_status).toBe("live");
    expect(p.camera_fresh_frame_ratio).toBeGreaterThan(0.5);
  }
  // unique ids, increasing sequence, no ad twice in a row
  expect(new Set(plays.map((p) => p.event_id)).size).toBe(plays.length);
  plays.forEach((p, i) => i > 0 && expect(p.sequence).toBe(plays[i - 1].sequence + 1));
  plays.forEach((p, i) => i > 0 && expect(p.ad_id).not.toBe(plays[i - 1].ad_id));
  expect(plays[0].ad_id).toBe(first);
});

test("2. Portrait pauses with a rotate prompt; landscape resumes; interrupted play saved as incomplete", async ({ page }) => {
  await startPlaying(page);
  await page.setViewportSize({ width: 720, height: 1280 });
  await expect(page.getByTestId("rotate-prompt")).toBeVisible({ timeout: 1000 });
  await expect(page.getByTestId("ad")).toHaveCount(0);
  await expect.poll(async () => (await readPlays(page)).at(-1)?.incomplete_reason).toBe("rotation");
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.getByTestId("ad")).toBeVisible({ timeout: 1000 });
});

test("3. Hiding the app ends the play as incomplete and releases the camera", async ({ page }) => {
  await startPlaying(page);
  await expect(page.getByTestId("diag-camera")).toHaveText("live");
  await hidePage(page);
  await expect(page.getByTestId("diag-camera-released")).toHaveText("yes", { timeout: 2000 });
  await expect(page.getByTestId("diag-location-watching")).toHaveText("no");
  const last = (await readPlays(page)).at(-1);
  expect(last.completed).toBe(false);
  expect(last.incomplete_reason).toBe("hidden");
  expect(last.foreground_valid).toBe(false);
});

test("4. Stop releases camera and location", async ({ page }) => {
  await startPlaying(page);
  await page.getByTestId("stop").click();
  await expect(page.getByTestId("diag-camera-released")).toHaveText("yes", { timeout: 2000 });
  await expect(page.getByTestId("diag-location-watching")).toHaveText("no");
  await expect(page.getByTestId("diag-wakelock")).toHaveText("no");
  expect((await readPlays(page)).at(-1).incomplete_reason).toBe("stop");
  // Second start skips the explanation screen.
  await page.getByTestId("start").click();
  await expect(page.getByTestId("ad")).toBeVisible({ timeout: 15_000 });
});

test("5. Offline after first load: ads keep playing and records keep saving", async ({ page, context }) => {
  await startPlaying(page);
  await context.setOffline(true);
  const before = (await readPlays(page)).length;
  await expect.poll(async () => (await readPlays(page)).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(before + 2);
  const offline = (await readPlays(page)).filter((p) => p.connectivity === "offline" && p.completed);
  expect(offline.length).toBeGreaterThanOrEqual(1);
  await expect(page.getByTestId("diag-online")).toHaveText("offline");
  // Restart while offline: ads come from the on-device cache.
  await page.getByTestId("stop").click();
  await page.getByTestId("start").click();
  await expect(page.getByTestId("ad")).toBeVisible({ timeout: 15_000 });
});

test("6. When location stops updating, plays use the last known fix with its age", async ({ page }) => {
  // Fix is "fresh" for 2 s, then must be reported as last_known with a growing age.
  await startPlaying(page, `${START_URL}&locationFreshMs=2000`);
  await expect.poll(async () => (await readPlays(page)).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(3);
  const plays = await readPlays(page);
  expect(plays[0].location_start.source).toBe("fresh");
  const last = plays.at(-1);
  expect(last.location_end.source).toBe("last_known");
  expect(last.location_end.age_ms).toBeGreaterThan(plays[0].location_start.age_ms);
  expect(last.location_end.lat).toBeCloseTo(48.8566, 3);
});

test("8. A camera that stops delivering frames is reported as unavailable, not zero", async ({ page }) => {
  // Replace the camera with a canvas stream that delivers one frame and then freezes.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 64; c.height = 48;
      const stream = c.captureStream();
      const ctx = c.getContext("2d")!;
      ctx.fillRect(0, 0, 64, 48);
      return stream;
    };
  });
  await startPlaying(page);
  await expect(page.getByTestId("diag-camera")).toHaveText("unavailable", { timeout: 5000 });
  await expect.poll(async () => (await readPlays(page)).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  expect((await readPlays(page))[0].camera_status).toBe("unavailable");
});

test("7. No image or video data leaves the device", async ({ page }) => {
  const requests: Request[] = [];
  page.on("request", (r) => requests.push(r));
  await startPlaying(page);
  await expect.poll(async () => (await readPlays(page)).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await page.getByTestId("stop").click();

  const allowed = [/^\/$/, /^\/\?/, /^\/assets\//, /^\/ads\/test-0\d\.(jpg|mp4)$/, /^\/test-manifest\.json$/, /^\/sw\.js$/, /^\/manifest\.webmanifest$/, /^\/favicon\.ico$/];
  for (const r of requests) {
    const u = new URL(r.url());
    if (u.protocol === "blob:" || u.protocol === "data:") continue; // local-only, never leaves the device
    expect(u.origin, `unexpected host: ${r.url()}`).toBe("http://localhost:4173");
    expect(r.method(), `unexpected upload: ${r.method()} ${r.url()}`).toBe("GET");
    expect(r.postData(), `request carries a body: ${r.url()}`).toBeNull();
    const path = u.pathname + (u.pathname === "/" ? u.search : "");
    expect(allowed.some((re) => re.test(path)), `unexpected request: ${path}`).toBe(true);
  }
});
