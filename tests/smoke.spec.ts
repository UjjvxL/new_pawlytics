import { expect, test } from "@playwright/test";

test("citizen map renders its primary controls without overflow", async ({
  page,
}) => {
  await page.goto("/app");

  await expect(page.getByLabel("Pawlytics")).toBeVisible();
  await expect(page.getByRole("button", { name: "Where to?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "My location" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Navigate safely" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Report" })).toBeVisible();
  await expect(page.getByText("Manual route testing")).toHaveCount(0);

  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(
    dimensions.clientWidth + 1,
  );
});

test("map preparation has a themed loading state and clears after dog layers render", async ({ page }) => {
  await page.route(/maps\.googleapis\.com\/maps\/api\/js/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.goto("/demo", { waitUntil: "domcontentloaded" });
  const loader = page.getByRole("status", { name: "Preparing dog safety map" });
  await expect(loader).toBeVisible();
  await expect(loader.getByText("Fetching the neighborhood pack…")).toBeVisible();
  await expect(loader).toHaveCount(0, { timeout: 20_000 });
  await expect(page.locator(".map .gm-style")).toBeVisible();
});

test("fullscreen map control is stacked above recenter and can be exited", async ({
  page,
}, testInfo) => {
  await page.goto("/test");
  const shellFitsViewport = await page.locator(".app-shell").evaluate((shell) => {
    const bounds = shell.getBoundingClientRect();
    return Math.abs(bounds.bottom - window.innerHeight) <= 1;
  });
  expect(shellFitsViewport).toBeTruthy();
  const fullscreen = page.getByRole("button", { name: "Enter fullscreen" });
  const recenter = page.getByRole("button", { name: "My location" });
  const fullscreenBounds = await fullscreen.boundingBox();
  const recenterBounds = await recenter.boundingBox();
  if (!fullscreenBounds || !recenterBounds) throw new Error("Map action bounds unavailable");
  expect(fullscreenBounds.y + fullscreenBounds.height).toBeLessThan(recenterBounds.y);
  await fullscreen.click();
  if (testInfo.project.name === "ios-sized-chrome") {
    await expect(page.getByRole("heading", { name: "Use Pawlytics full screen" })).toBeVisible();
    await expect(page.getByText("Add to Home Screen", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Got it" }).click();
    await expect(page.getByRole("heading", { name: "Use Pawlytics full screen" })).toHaveCount(0);
    return;
  }
  await expect(page.getByRole("button", { name: "Exit fullscreen" })).toBeVisible();
  await page.getByRole("button", { name: "Exit fullscreen" }).click();
  await expect(page.getByRole("button", { name: "Enter fullscreen" })).toBeVisible();
});

test("test URL is isolated and exposes manual dog placement and safe-route toggle", async ({
  page,
}) => {
  await page.goto("/test");

  await expect(page.getByText("Manual route testing")).toBeVisible();
  await expect(page.getByText("Route tester")).toBeVisible();
  await expect(page.getByRole("button", { name: "Place dog" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Set start" })).toBeVisible();
  await expect(page.getByText("Safe route", { exact: true })).toBeVisible();
});

test("status feedback is themed, dismissible, and does not block map controls", async ({
  page,
}) => {
  await page.goto("/test");
  await page.locator(".demo-controls input[type=checkbox]").uncheck();
  const notice = page.locator(".status-notice.warning");
  await expect(notice).toBeVisible();
  const appearance = await notice.evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    color: getComputedStyle(element).color,
  }));
  expect(appearance.background).not.toBe("rgb(23, 34, 31)");
  expect(appearance.color).not.toBe("rgb(255, 255, 255)");
  await notice.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(notice).toHaveCount(0);
});

test("NCR scale demo is isolated and exposes judge route presets", async ({
  page,
  request,
}) => {
  await page.goto("/demo");

  const demoControl = page.getByRole("button", {
    name: "NCR scale demo controls",
  });
  await expect(demoControl).toBeVisible();
  const controlSize = await demoControl.boundingBox();
  expect(controlSize?.width).toBeLessThanOrEqual(40);
  expect(controlSize?.height).toBeLessThanOrEqual(40);
  await demoControl.click();
  await expect(page.getByText("LIVE NCR SCALE DEMO")).toBeVisible();
  await expect(page.getByText(/480.*dogs reported/)).toBeVisible();
  await expect(page.getByText("Safe path", { exact: true })).toBeVisible();
  await expect(page.getByText("Manual route testing")).toHaveCount(0);
  await page.getByRole("button", { name: "Where to?" }).click();
  await expect(
    page.getByRole("button", { name: "Pari Chowk" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Knowledge Park II Metro" }),
  ).toBeVisible();
  for (let image = 1; image <= 5; image += 1) {
    const response = await request.get(`/demo/dogs/street-dog-${image}.webp`);
    expect(response.ok()).toBeTruthy();
    expect(response.headers()["content-type"]).toContain("image/webp");
  }
});

test("demo CCTV concept is clearly simulated and opens above fullscreen", async ({ page }) => {
  await page.goto("/demo");
  const cctv = page.getByRole("button", { name: "Open CCTV dog detection demo" });
  const fullscreen = page.getByRole("button", { name: "Enter fullscreen" });
  const [cctvBounds, fullscreenBounds] = await Promise.all([
    cctv.boundingBox(),
    fullscreen.boundingBox(),
  ]);
  if (!cctvBounds || !fullscreenBounds) throw new Error("Demo map actions unavailable");
  expect(cctvBounds.y + cctvBounds.height).toBeLessThan(fullscreenBounds.y);

  await cctv.click();
  const dialog = page.getByRole("dialog", { name: "CCTV dog detection concept demo" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("CONCEPT DEMO")).toBeVisible();
  await expect(dialog.getByText("PRERECORDED FOOTAGE")).toBeVisible();
  await expect(dialog.locator("video")).toHaveAttribute("src", "/demo/cctv-dog-detection.mp4");
  await dialog.getByRole("button", { name: "Close CCTV demo" }).click();
  await expect(dialog).toHaveCount(0);

  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Open CCTV dog detection demo" })).toHaveCount(0);
});

test("NCR demo exposes live animal-care categories and place details", async ({
  page,
  context,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "one live Places API check is sufficient",
  );
  await context.setGeolocation({ latitude: 28.4589, longitude: 77.4947 });
  await page.goto("/demo");

  const filters = page.locator(".care-filters > :is(button, a)");
  await expect(filters).toHaveCount(5);
  const searchBounds = await page.getByRole("button", { name: "Where to?" }).boundingBox();
  const filterBounds = await page.locator(".care-filters").boundingBox();
  const ncrBounds = await page.getByRole("button", { name: "NCR scale demo controls" }).boundingBox();
  if (!searchBounds || !filterBounds || !ncrBounds) throw new Error("Demo header bounds unavailable");
  expect(filterBounds.y - (searchBounds.y + searchBounds.height)).toBeLessThanOrEqual(8);
  expect(Math.abs(filterBounds.y - ncrBounds.y)).toBeLessThanOrEqual(1);
  await expect(page.locator(".care-filters").getByText("Emergency vets", { exact: true })).toBeVisible();
  await expect(page.locator(".care-filters").getByText("Pet hospitals", { exact: true })).toBeVisible();
  await expect(page.locator(".care-filters").getByText("Vet clinics", { exact: true })).toBeVisible();
  await expect(page.locator(".care-filters").getByText("Rescue NGOs", { exact: true })).toBeVisible();
  await expect(page.locator(".care-filters").getByText("Rabies care", { exact: true })).toBeVisible();
  await expect
    .poll(async () =>
      filters.locator("b").evaluateAll((counts) =>
        counts.reduce((sum, count) => sum + (Number(count.textContent) || 0), 0),
      ), { timeout: 30_000 })
    .toBeGreaterThan(0);

  const map = await page.locator(".map").boundingBox();
  if (!map) throw new Error("Map bounds unavailable");
  await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
  for (let step = 0; step < 4; step += 1) {
    await page.mouse.wheel(0, 800);
    await page.waitForTimeout(150);
  }
  await expect(page.locator(".care-marker").first()).toBeVisible({ timeout: 20_000 });
  await page.locator(".care-marker").first().click({ force: true });
  const card = page.locator(".care-place-card");
  await expect(card).toBeVisible();
  await expect(card.getByRole("heading")).not.toBeEmpty();
  await expect(card.getByRole("button", { name: "Route safely" })).toBeVisible();
  await expect(card.getByRole("link", { name: "Google Maps", exact: true }))
    .toHaveAttribute("href", /(maps\.google\.com|google\.com\/maps)/);

  let callableProviderFound = false;
  const careMarkerCount = await page.locator(".care-marker").count();
  for (let index = 0; index < careMarkerCount; index += 1) {
    await page.locator(".care-marker").nth(index).click({ force: true });
    const callLink = page.locator('.care-place-card a[href^="tel:"]');
    if (await callLink.count()) {
      await expect(callLink).toHaveAttribute("href", /^tel:\+?\d+/);
      callableProviderFound = true;
      break;
    }
  }
  expect(callableProviderFound).toBeTruthy();

  const emergency = page.getByRole("button", { name: /Emergency vets/ });
  if (await emergency.count()) {
    await emergency.click();
    await expect(emergency).toHaveAttribute("aria-pressed", "false");
  } else {
    await expect(page.getByRole("link", { name: "Search Emergency vets in Google Maps" })).toHaveAttribute("href", /google.com\/maps\/search/);
  }
});

test("NCR judge route demonstrably avoids the seeded danger corridor", async ({
  page,
  context,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "one Directions API comparison is sufficient",
  );
  await context.setGeolocation({ latitude: 28.4589, longitude: 77.4947 });
  await page.goto("/demo");
  await expect(page.locator(".map .gm-style")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Where to?" }).click();
  await page.getByRole("button", { name: "Pari Chowk" }).click();
  await expect(page.getByText(/Shield avoided \d+(?:\.\d+)? danger-risk points/)).toBeVisible({
    timeout: 30_000,
  });
  await expect(
    page.getByRole("link", { name: "Start this route in Google Maps" }),
  ).toHaveAttribute("href", /google\.com\/maps\/dir\/\?.*waypoints=/);
});

test("NCR demo hides detailed dog markers when zoomed out", async ({
  page,
  context,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "wheel zoom assertion uses the desktop map gesture",
  );
  await context.setGeolocation({ latitude: 28.4589, longitude: 77.4947 });
  await page.goto("/demo");
  await expect(page.locator(".dog-marker").first()).toBeVisible({
    timeout: 20_000,
  });
  const marker = await page.locator(".dog-marker").first().boundingBox();
  expect(marker?.width).toBeLessThanOrEqual(30);
  expect(marker?.height).toBeLessThanOrEqual(30);
  await page.locator(".dog-marker").first().click({ force: true });
  await expect(page.locator(".hotspot-card img")).toHaveAttribute(
    "src",
    /\/demo\/dogs\/street-dog-[1-5]\.webp/,
  );
  await page.locator(".hotspot-card .card-close").click();
  const map = await page.locator(".map").boundingBox();
  if (!map) throw new Error("Map bounds unavailable");
  await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
  for (let step = 0; step < 8; step += 1) {
    await page.mouse.wheel(0, 1_000);
    await page.waitForTimeout(120);
  }
  await expect(page.locator(".dog-marker")).toHaveCount(0);
  await page
    .getByRole("button", { name: "NCR scale demo controls" })
    .click();
  await expect(page.getByText("Density when zoomed out")).toBeVisible();
});

test("Google map tiles and destination suggestions are operational", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chrome",
    "one live API check is sufficient",
  );
  await page.goto("/app");
  const secureContext = await page.evaluate(() => window.isSecureContext);
  if (!secureContext) {
    await page.goto("/test");
    await expect(page.locator(".map .gm-style")).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: "Set start" }).click();
    const map = await page.locator(".map").boundingBox();
    if (!map) throw new Error("Map bounds unavailable");
    await page.mouse.click(map.x + map.width / 2, map.y + map.height / 2);
    await expect(page.getByRole("button", { name: "Set start" })).toBeVisible();
  }
  await expect(page.locator(".map .gm-style")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Where to?" }).click();
  await page
    .getByPlaceholder("Search for a destination")
    .fill("Concordia University Montreal");
  const suggestion = page.locator(".suggestions button").first();
  await expect(suggestion).toBeVisible({
    timeout: 20_000,
  });
  if (!secureContext) return;
  await suggestion.click();
  const handoff = page.getByRole("link", {
    name: "Start this route in Google Maps",
  });
  await expect(handoff).toBeVisible({ timeout: 30_000 });
  await expect(handoff).toHaveAttribute(
    "href",
    /google\.com\/maps\/dir\/\?.*origin=.*waypoints=/,
  );
});

test("authority URL renders its own authentication surface", async ({
  page,
}) => {
  await page.goto("/authority/live");

  await expect(
    page.getByRole("heading", { name: "Pawlytics Authority" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in with invited account" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Return to citizen map" }),
  ).toHaveAttribute("href", "/app");
});

test("NCR authority demo connects command, district, incident, ABC and care operations", async ({ page }, testInfo) => {
  await page.goto("/demo/authority");
  await expect(page.getByText("NCR Unified Command")).toBeVisible();
  await expect(page.getByText("Simulated data")).toBeVisible();
  await expect(page.getByText("225,000")).toBeVisible();
  if (testInfo.project.name === "desktop-chrome") {
    const admin = page.locator(".da-sidebar footer select");
    await expect(admin.locator("option")).toHaveCount(2);
    await admin.selectOption({ label: "district.admin@example.org" });
    await expect(admin).toHaveValue("district.admin@example.org");
  }

  await page.getByRole("button", { name: /Bites & incidents/ }).click();
  await expect(page.getByText("Unified incident register")).toBeVisible();
  await page.getByRole("button", { name: /INC-2841/ }).click();
  await expect(page.getByText("AI evidence fusion · 96%")).toBeVisible();
  await page.getByRole("button", { name: "Simulate dispatch" }).click();
  await expect(page.getByText(/No team was contacted/)).toBeVisible();

  await page.getByRole("button", { name: "ABC & rabies" }).click();
  await expect(page.getByText("ABC traceability pipeline")).toBeVisible();
  await expect(page.getByText("ARV stock intelligence")).toBeVisible();
  await page.getByRole("button", { name: "Care network" }).click();
  await expect(page.getByText("Nearest-care orchestration")).toBeVisible();
  await expect(page.getByText("Sharda Hospital ARV Centre")).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
});

test("watch demo fits watch size and calculates and clears a walking route", async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "one watch-sized interaction pass is sufficient");
  await page.setViewportSize({ width: 198, height: 242 });
  await context.setGeolocation({ latitude: 28.4589, longitude: 77.4947 });
  await page.goto("/demo/watch/map");
  const watch = page.locator(".watch-case");
  await expect(watch).toBeVisible();
  const bounds = await watch.boundingBox();
  expect(bounds?.width).toBe(198);
  expect(bounds?.height).toBe(242);
  await expect(page.locator(".watch-map .gm-style")).toBeVisible();
  await page.getByRole("button", { name: "Navigate safely" }).click();
  const search = page.getByRole("textbox", { name: "Search destination" });
  await expect(search).toBeFocused();
  await search.fill("Knowledge Park II Metro, Greater Noida");
  await search.press("Enter");
  await expect(page.getByRole("link", { name: "Start route" })).toHaveAttribute("href", /google\.com\/maps\/dir/);
  await expect(page.locator(".watch-map-route small")).toContainText(/km|m/);
  await page.getByRole("button", { name: "Clear destination" }).click();
  await expect(search).toHaveValue("");
  await expect(page.getByRole("link", { name: "Start route" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Navigate safely" })).toBeVisible();
});

test("legacy service workers are removed and repeated reloads remain usable", async ({
  page,
}) => {
  await page.goto("/app");
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await page.reload();
    await expect(page.getByRole("button", { name: "Where to?" })).toBeVisible();
  }

  const serviceWorker = await page.evaluate(async () => ({
    controlled: Boolean(navigator.serviceWorker?.controller),
    registrations: navigator.serviceWorker
      ? (await navigator.serviceWorker.getRegistrations()).length
      : 0,
  }));
  expect(serviceWorker).toEqual({ controlled: false, registrations: 0 });
});

test("map header and bottom controls stay aligned at phone widths", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name === "desktop-chrome",
    "phone-layout assertion",
  );
  await page.goto("/app");
  // The map app loads as its own chunk after the page shell, so wait for it to render.
  await expect(page.locator(".topbar .search-bar")).toBeVisible();
  await expect(page.locator(".bottom-actions")).toBeVisible();

  const layout = await page.evaluate(() => {
    const rect = (selector: string) => {
      const value = document.querySelector(selector)?.getBoundingClientRect();
      if (!value) throw new Error(`Missing ${selector}`);
      return {
        top: value.top,
        bottom: value.bottom,
        left: value.left,
        right: value.right,
        height: value.height,
      };
    };
    return {
      header: rect(".topbar"),
      brand: rect(".topbar .brand"),
      search: rect(".topbar .search-bar"),
      login: rect(".topbar .login-button"),
      recenter: rect(".map-actions"),
      risk: rect(".risk-chip"),
      bottom: rect(".bottom-actions"),
      viewportWidth: window.innerWidth,
    };
  });

  const center = (item: { top: number; height: number }) =>
    item.top + item.height / 2;
  expect(Math.abs(center(layout.brand) - center(layout.search))).toBeLessThan(
    8,
  );
  expect(Math.abs(center(layout.search) - center(layout.login))).toBeLessThan(
    8,
  );
  expect(layout.recenter.bottom).toBeLessThanOrEqual(layout.bottom.top + 1);
  expect(layout.risk.bottom).toBeLessThanOrEqual(layout.bottom.top + 1);
  expect(layout.header.left).toBeGreaterThanOrEqual(0);
  expect(layout.header.right).toBeLessThanOrEqual(layout.viewportWidth);
});

test("an unexpected app error shows a reload screen instead of a blank page", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser is enough for the safety net.");
  await page.addInitScript(() => {
    // Simulate an unexpected failure inside one of the map app's effects.
    Object.defineProperty(navigator.geolocation, "watchPosition", {
      value: () => {
        throw new Error("Simulated failure inside the map app");
      },
    });
  });
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Reload page" })).toBeVisible();
});
