import { expect, test, type Page } from "@playwright/test";

const INQUIRY_ENDPOINT = /cloudfunctions\.net\/submitPartnerInquiry/;

async function fillValidRequest(page: Page) {
  const form = page.getByRole("form", { name: "Request a walkthrough" });
  await form.getByLabel("Your name", { exact: true }).fill("Asha Verma");
  await form.getByLabel("Work email", { exact: true }).fill("asha@example.org");
  await form.getByLabel("Organisation", { exact: true }).fill("Ward 12 Animal Care");
  await form.getByLabel("Type of organisation", { exact: true }).selectOption("municipal");
  await form.getByLabel("City or district", { exact: true }).fill("Greater Noida");
  return form;
}

/** The 3D stage settles as "ready" with WebGL, or "fallback" (2D map) without it. */
async function worldSettled(page: Page) {
  const stage = page.locator(".lp-stage");
  await expect(stage).toHaveAttribute("data-world", /^(ready|fallback)$/, { timeout: 20_000 });
  return stage.getAttribute("data-world");
}

test("landing page explains Pawlytics without loading the map app", async ({ page }) => {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Dog-safety reports your city can act on." }),
  ).toBeVisible();
  await expect(page.locator(".lp-hero").getByRole("link", { name: "Open the live map" })).toHaveAttribute("href", "/app");
  await expect(page.locator(".lp-hero").getByRole("link", { name: "Try the demo" })).toHaveAttribute("href", "/demo");

  const main = page.getByRole("main");
  for (const name of [
    "From one report to action in the ward",
    "Cities can't fix what they can't see.",
    "For residents, and for the teams who respond",
    "See it working",
    "How Pawlytics checks a report",
    "Why cities can trust Pawlytics",
    "Common questions",
    "Bring Pawlytics to your ward",
  ]) {
    await expect(main.getByRole("heading", { level: 2, name })).toBeAttached();
  }
  for (const step of ["A resident reports what they see", "Pawlytics checks the evidence", "Checked sightings become hotspots", "Animal-care teams act on it"]) {
    await expect(main.getByRole("heading", { level: 3, name: step })).toBeAttached();
  }

  await worldSettled(page);
  await page.waitForLoadState("networkidle");
  const appRequests = requests.filter((url) =>
    /maps\.googleapis|firestore\.googleapis|identitytoolkit|\/src\/App\.tsx|\/src\/firebase\.ts/.test(url),
  );
  expect(appRequests).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
  expect(errors).toEqual([]);
});

test("the story highlights each step as it scrolls into view", async ({ page }) => {
  await page.goto("/");
  await worldSettled(page);
  for (const id of ["step-report", "step-verify", "step-map", "step-act"]) {
    const chapter = page.locator(`#${id}`);
    await chapter.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect(chapter).toHaveAttribute("data-active", "");
  }
});

test("the step rail jumps between story steps when 3D is running", async ({ page }) => {
  await page.goto("/");
  test.skip((await worldSettled(page)) !== "ready", "WebGL unavailable in this browser; the 2D fallback has no rail");
  await page.locator("#step-report").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const rail = page.getByRole("navigation", { name: "Story steps" });
  await expect(rail).toHaveAttribute("data-visible", "true");
  await rail.getByRole("link", { name: "3" }).click();
  await expect(page.locator("#step-map")).toHaveAttribute("data-active", "");
  await expect(rail.getByRole("link", { name: "3" })).toHaveAttribute("aria-current", "");
});

test("walkthrough request checks the fields, then sends them to the inquiry function", async ({ page }) => {
  let payload: { data?: Record<string, string> } | null = null;
  await page.route(INQUIRY_ENDPOINT, async (route) => {
    payload = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ result: { ok: true } }) });
  });
  await page.goto("/#contact");

  const form = page.getByRole("form", { name: "Request a walkthrough" });
  await form.getByRole("button", { name: "Send request" }).click();
  await expect(form.getByText("Enter your name.")).toBeVisible();
  await expect(form.getByText("Choose the type of organisation.")).toBeVisible();
  await expect(form.getByLabel("Your name", { exact: true })).toBeFocused();
  expect(payload).toBeNull();

  await fillValidRequest(page);
  await form.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Request sent" })).toBeFocused();
  await expect(page.getByText("Thanks, Asha. We'll reply to asha@example.org.")).toBeVisible();
  expect(payload!.data).toEqual({
    name: "Asha Verma",
    email: "asha@example.org",
    organization: "Ward 12 Animal Care",
    role: "municipal",
    city: "Greater Noida",
    message: "",
    website: "",
  });
});

test("a refused request says why and keeps the form filled in", async ({ page }) => {
  await page.route(INQUIRY_ENDPOINT, (route) =>
    route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({
        error: { status: "RESOURCE_EXHAUSTED", message: "Too many requests from this network. Try again in an hour." },
      }),
    }),
  );
  await page.goto("/#contact");
  const form = await fillValidRequest(page);
  await form.getByRole("button", { name: "Send request" }).click();
  await expect(form.getByRole("alert")).toContainText("Too many requests from this network. Try again in an hour.");
  await expect(form.getByLabel("Your name", { exact: true })).toHaveValue("Asha Verma");
  await expect(form.getByRole("button", { name: "Send request" })).toBeEnabled();
});

test("FAQ answers open in place", async ({ page }) => {
  await page.goto("/#faq");
  await page.getByText("Does Pawlytics harm dogs?", { exact: true }).click();
  await expect(page.getByText(/ABC records follow each dog from capture/)).toBeVisible();
});

test("phone menu opens, jumps to a section and closes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "desktop-chrome", "phone-layout assertion");
  await page.goto("/");
  const menuButton = page.getByRole("button", { name: "Menu" });
  await menuButton.click();
  await expect(menuButton).toHaveAttribute("aria-expanded", "true");
  await page.locator("#lp-menu").getByRole("link", { name: "FAQ", exact: true }).click();
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("heading", { level: 2, name: "Common questions" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
});

test("the custom cursor follows a mouse on desktop and stays off on touch screens", async ({ page }, testInfo) => {
  await page.goto("/");
  if (testInfo.project.name === "desktop-chrome") {
    await page.mouse.move(400, 300);
    await page.mouse.move(420, 320);
    await expect(page.locator("html")).toHaveClass(/lp-cursor-on/);
    await expect(page.locator(".lp-cursor")).toHaveAttribute("data-visible", "true");
  } else {
    await expect(page.locator("html")).not.toHaveClass(/lp-cursor-on/);
  }
});

test("visitors who prefer reduced motion get the finished page with no motion layer", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await worldSettled(page);
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/lp-motion/);
  await expect(html).not.toHaveClass(/lp-cursor-on/);
  expect(await page.locator(".lp-hero .lp-lead").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  expect(await page.locator(".lp-split__w > span").first().evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  expect(await page.locator(".hm-route").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
});

test("full-screen and app-window browsers still get the landing page", async ({ page }) => {
  // Desktop full screen and installed app windows match these display modes.
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query: string) =>
      /display-mode:\s*(standalone|fullscreen)/.test(query)
        ? ({ matches: true, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false } as MediaQueryList)
        : real(query);
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Dog-safety reports your city can act on." })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
});

test("an iPhone home-screen copy from before the move opens the map, but its links can reach the landing page", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "standalone", { configurable: true, get: () => true });
  });
  await page.goto("/");
  await expect(page).toHaveURL(/\/app$/);

  await page.evaluate(() => {
    window.location.href = "/";
  });
  await expect(page.getByRole("heading", { level: 1, name: "Dog-safety reports your city can act on." })).toBeVisible();
});

test("the camera concept link opens the CCTV demo directly", async ({ page }) => {
  await page.goto("/demo?cctv=1");
  await expect(page.getByRole("dialog", { name: "CCTV dog detection concept demo" })).toBeVisible();
});
