import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("authority presentation is public, PDF is real, dispatch is explicitly local, private dashboard still requires login", async ({
  page,
}) => {
  await page.goto("/authority");
  await expect(page.getByText("Presentation mode · sample data")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Staff sign-in" }),
  ).toHaveAttribute("href", "/authority/live");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export PDF" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/presentation.*\.pdf$/);
  const path = await download.path();
  expect((await readFile(path!)).subarray(0, 5).toString()).toBe("%PDF-");
  await page.locator(".da-incident-list button").first().click();
  await page.getByRole("button", { name: "Simulate dispatch" }).click();
  await expect(page.getByText(/No team was contacted/)).toBeVisible();
  await page.getByRole("button", { name: "Ward risk", exact: true }).click();
  const firstScore = Number(
    await page.locator("tbody tr").first().locator("td").last().textContent(),
  );
  await page.getByLabel("Sample risk age").selectOption("6");
  expect(
    Number(
      await page.locator("tbody tr").first().locator("td").last().textContent(),
    ),
  ).toBeLessThan(firstScore);
  await page.getByRole("button", { name: "ABC & rabies" }).click();
  await expect(
    page.getByRole("heading", { name: "ABC traceability pipeline" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Care network", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Open directions" }).first(),
  ).toHaveAttribute("href", /google\.com\/maps\/search/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBeTruthy();
  await page.goto("/authority/live");
  await expect(
    page.getByRole("button", { name: "Sign in with invited account" }),
  ).toBeVisible();
});

test("anonymous citizen presentation can save a labelled local photo draft without calling submission APIs", async ({
  page,
}) => {
  let submissions = 0;
  await page.route(
    /cloudfunctions\.net\/(createReportSession|uploadReportEvidence|prepareReportVerification)/,
    (route) => {
      submissions++;
      return route.abort();
    },
  );
  await page.goto("/demo?report=1");
  await expect(
    page.getByText("Presentation draft · no server submission"),
  ).toBeVisible();
  await page.getByLabel("Report category").selectOption("welfare");
  await page
    .getByPlaceholder(
      "Example: Three street dogs are barking and chasing cyclists near the gate…",
    )
    .fill("A calm dog is resting by the gate.");
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await expect(page.locator(".photo-picker img")).toBeVisible();
  await page.getByRole("button", { name: "Save demo draft" }).click();
  await expect(
    page.getByText(/Demo draft saved in this tab only/),
  ).toBeVisible();
  const draft = await page.evaluate(() =>
    JSON.parse(
      sessionStorage.getItem("pawlytics:presentation-report") || "null",
    ),
  );
  expect(draft.category).toBe("welfare");
  expect(draft.mode).toBe("presentation-only");
  expect(submissions).toBe(0);
});

test("sample incident becomes one simulated case shared by the citizen receipt and the authority demo", async ({
  page,
}) => {
  let submissions = 0;
  await page.route(
    /cloudfunctions\.net\/(createReportSession|uploadReportEvidence|prepareReportVerification)/,
    (route) => {
      submissions++;
      return route.abort();
    },
  );
  const inspected = "Site inspected · sanitation follow-up assigned";
  await page.goto("/demo?report=1");
  const sheet = page.locator(".report-sheet");
  await sheet.getByRole("button", { name: "Try sample incident" }).click();
  await expect(sheet.locator(".sample-preview p")).toHaveText(
    "Two dogs chased pedestrians outside a school gate at dismissal. No bite reported.",
  );
  await expect(sheet.getByText("Sample school gate, Demo Sector 4 (fictional)")).toBeVisible();
  await expect(sheet.getByRole("img", { name: "Sample dog sighting" })).toBeVisible();
  await sheet.getByRole("button", { name: "Submit sample incident" }).click();

  const receipt = page.getByRole("dialog", { name: "Case receipt" });
  const id = (await receipt.locator(".demo-case-id").textContent()) ?? "";
  expect(id).toMatch(/^PAW-DEMO-\d{4}$/);
  await expect(receipt.getByTestId("demo-case-status")).toHaveText("Needs officer review");
  await expect(receipt.getByText("Chasing / aggression")).toBeVisible();
  await expect(receipt.getByText("Simulated case · no dispatch")).toBeVisible();
  const stored = await page.evaluate(() => sessionStorage.getItem("pawlytics:demo-case:v2") || "");
  expect(stored).toContain(id);
  expect(stored).not.toMatch(/data:|base64|blob:|Two dogs|school gate/);

  await receipt.getByRole("link", { name: "Open officer view" }).click();
  await expect(page).toHaveURL(/\/demo\/authority$/);
  const card = page.getByRole("region", { name: `Citizen case ${id}` });
  await expect(card.getByText("Simulated case · no dispatch")).toBeVisible();
  await expect(
    card.getByText(
      "Sample image shows dog presence. Chasing was reported by the citizen. Behaviour needs officer review.",
    ),
  ).toBeVisible();
  await expect(card.getByText(/\d%/)).toHaveCount(0);
  await card.getByLabel("Sample ward team").selectOption("Ward 14 rapid response team");
  await card.getByRole("button", { name: "Assign team" }).click();
  await expect(card.getByText("Assigned to Ward 14 rapid response team").first()).toBeVisible();
  await card.getByRole("button", { name: "Record site inspection" }).click();
  await expect(card.locator(".da-severity")).toHaveText(inspected);
  await expect(card.getByText(/^Sample ward officer · /)).toHaveCount(2);

  await card.getByRole("link", { name: /Resident view/ }).click();
  await expect(receipt.locator(".demo-case-id")).toHaveText(id);
  await expect(receipt.getByTestId("demo-case-status")).toHaveText(inspected);
  await page.reload();
  await expect(receipt.locator(".demo-case-id")).toHaveText(id);
  await expect(receipt.getByTestId("demo-case-status")).toHaveText(inspected);
  await expect(receipt.getByText("Ward 14 rapid response team", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(receipt).toHaveCount(0);
  await page.getByRole("button", { name: new RegExp(`^Case ${id} `) }).click();
  await expect(receipt.locator(".demo-case-id")).toHaveText(id);

  const draft = JSON.stringify({ mode: "presentation-only" });
  await page.evaluate((value) => sessionStorage.setItem("pawlytics:presentation-report", value), draft);
  await receipt.getByRole("button", { name: "Reset demo" }).click();
  await expect(receipt).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try sample incident" })).toBeVisible();
  expect(
    await page.evaluate(() => [
      sessionStorage.getItem("pawlytics:demo-case:v2"),
      sessionStorage.getItem("pawlytics:presentation-report"),
    ]),
  ).toEqual([null, draft]);
  await page.goto("/demo/authority");
  await expect(page.getByRole("heading", { name: "No citizen case in this tab yet" })).toBeVisible();
  expect(submissions).toBe(0);
});

test("a resident can answer an officer's evidence request before assignment", async ({ page }) => {
  await page.goto("/demo?report=sample");
  await page.getByRole("button", { name: "Submit sample incident" }).click();
  await page.getByRole("link", { name: "Open officer view" }).click();
  const card = page.getByRole("region", { name: /^Citizen case PAW/ });
  await card.getByRole("button", { name: "Request more evidence" }).click();
  await expect(card.getByRole("button", { name: "Assign team" })).toBeDisabled();
  await card.getByRole("link", { name: /Resident view/ }).click();
  await expect(page.getByTestId("demo-case-status")).toHaveText("Awaiting resident reply");
  await page.getByRole("button", { name: "Send sample reply" }).click();
  await page.reload();
  await expect(page.getByTestId("demo-case-status")).toHaveText("Needs officer review");
  await page.getByRole("link", { name: "Open officer view" }).click();
  await expect(card.getByText("East gate, beside the bus stop.")).toBeVisible();
  await expect(card.getByRole("button", { name: "Assign team" })).toBeEnabled();
});

test("a tampered demo-case record is ignored instead of displayed", async ({ page }) => {
  await page.addInitScript(() => {
    const at = new Date().toISOString();
    sessionStorage.setItem(
      "pawlytics:demo-case:v2",
      JSON.stringify({
        version: 2,
        id: "PAW-DEMO-0001",
        category: "aggression",
        observedAt: at,
        createdAt: at,
        status: "assigned",
        team: "<img src=x onerror=alert(1)>",
        officerRole: "Sample ward officer",
        history: [
          { type: "submitted", at },
          { type: "assigned", at },
        ],
      }),
    );
  });
  let dialogs = 0;
  page.on("dialog", (dialog) => {
    dialogs++;
    void dialog.dismiss();
  });
  await page.goto("/demo?receipt=1");
  await expect(page.locator(".demo-case-chip").first()).toHaveText("Try sample incident");
  await expect(page.getByRole("dialog", { name: "Case receipt" })).toHaveCount(0);
  await page.goto("/demo/authority");
  await expect(page.getByRole("heading", { name: "No citizen case in this tab yet" })).toBeVisible();
  await expect(page.getByText("PAW-DEMO-0001")).toHaveCount(0);
  expect(dialogs).toBe(0);
});

test("sample route comparison works with external maps unavailable", async ({ page }) => {
  await page.route(/googleapis\.com|openstreetmap\.org/, route => route.abort());
  await page.goto("/demo");
  const trigger = page.getByRole("button", { name: "Compare sample routes" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Knowledge Park II to Pari Chowk" });
  await expect(dialog.getByRole("radio", { name: "Direct path" })).toBeChecked();
  await dialog.getByRole("radio", { name: /Alternative/ }).check();
  await expect(dialog.getByRole("status")).toContainText("2 minutes");
  await expect(dialog).toHaveAttribute("data-route", "alternative");
  await dialog.getByRole("button", { name: "Close route comparison" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.getByRole("button", { name: "Navigate safely" }).click();
  await page.locator(".route-sheet").getByRole("button", { name: "Compare sample routes" }).click();
  await expect(dialog.getByRole("radio", { name: "Direct path" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("after a bite, the demo shows the nearest vaccine centre and downloads dose reminders", async ({ page }) => {
  await page.goto("/demo?bite=1");
  const plan = page.locator(".bite-plan");
  await expect(plan.getByText("Sample centres and vaccine stock for the demo.")).toBeVisible();
  const nearest = plan.locator(".vaccine-centres li").first();
  await expect(nearest).toContainText("Nearest open centre with vaccine");
  await expect(nearest).toContainText("Sharda Hospital ARV Centre");
  await expect(nearest).toContainText("14 doses in stock");
  await expect(
    nearest.getByRole("link", { name: "Directions to Sharda Hospital ARV Centre in Google Maps" }),
  ).toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=Sharda%20Hospital%20ARV%20Centre%2C%20Greater%20Noida");

  await plan.getByLabel("First dose").fill("2026-11-29");
  await plan.getByRole("radio", { name: /Injection in the skin/ }).check();
  await expect(plan.locator(".dose-dates li")).toHaveCount(4);
  const download = page.waitForEvent("download");
  await plan.getByRole("button", { name: "Add dose reminders to calendar" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("rabies-vaccine-reminders.ics");
  const ics = await readFile((await file.path())!, "utf8");
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(4);
  expect(ics).toContain("DTSTART:20261129T090000");
  expect(ics).toContain("DTSTART:20261227T090000");
  await expect(plan.getByText(/Open it to add 4 reminders/)).toBeVisible();
});

test("the live app's bite plan shows no sample vaccine stock", async ({ page }) => {
  await page.goto("/app?bite=1");
  const plan = page.locator(".bite-plan");
  await expect(plan.getByText(/Vaccine stock changes daily/)).toBeVisible();
  await expect(plan.locator(".vaccine-centres")).toHaveCount(0);
  await expect(plan.getByRole("button", { name: "Add dose reminders to calendar" })).toBeEnabled();
});

test("the receipt shares the case, or copies it where sharing is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const record = window as unknown as { shared: unknown[]; copied: string[] };
    record.shared = [];
    record.copied = [];
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: unknown) => {
        record.shared.push(data);
      },
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          record.copied.push(text);
        },
      },
    });
  });
  await page.goto("/demo?report=sample");
  await page.getByRole("button", { name: "Submit sample incident" }).click();
  const receipt = page.getByRole("dialog", { name: "Case receipt" });
  const id = (await receipt.locator(".demo-case-id").textContent()) ?? "";

  await receipt.getByRole("button", { name: "Share case" }).click();
  const shared = () =>
    page.evaluate(() => (window as unknown as { shared: Array<{ title: string; text: string; url: string }> }).shared);
  await expect.poll(async () => (await shared()).length).toBe(1);
  const [payload] = await shared();
  expect(payload.title).toBe(`Pawlytics case ${id}`);
  expect(payload.text).toContain("Needs officer review. Simulated case · no dispatch.");
  expect(payload.url).toMatch(/\/demo$/);

  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
  });
  await receipt.getByRole("button", { name: "Share case" }).click();
  await expect(receipt.getByText("Case details copied. Paste them into any message.")).toBeVisible();
  const copied = await page.evaluate(() => (window as unknown as { copied: string[] }).copied);
  expect(copied[0]).toContain(id);
  expect(copied[0]).toMatch(/\/demo$/);
});

test("the officer map pins the resident's case and shows the simulated team arrival", async ({ page }) => {
  await page.goto("/demo?report=sample");
  await page.getByRole("button", { name: "Submit sample incident" }).click();
  await page.getByRole("link", { name: "Open officer view" }).click();
  const pin = page.getByRole("link", { name: /^Citizen case PAW-DEMO-\d{4} on the map:/ });
  await expect(pin).toHaveAccessibleName(/Needs officer review\. Simulated/);

  const card = page.locator("#demo-case-card");
  await card.getByLabel("Sample ward team").selectOption("Ward 14 rapid response team");
  await card.getByRole("button", { name: "Assign team" }).click();
  await expect(pin).toHaveAccessibleName(/Assigned to Ward 14 rapid response team\. Arriving in about 9 min/);
  await expect(page.locator(".demo-case-route")).toBeVisible();

  await card.getByRole("button", { name: "Record site inspection" }).click();
  await expect(pin).toHaveAccessibleName(/Site inspected · sanitation follow-up assigned\. Simulated/);
  await expect(page.locator(".demo-case-route")).toHaveCount(0);
  await pin.click();
  await expect(page).toHaveURL(/#demo-case-card$/);
});

test("voice controls select English, Hindi and Marathi and preserve transcribed text", async ({
  page,
}) => {
  await page.addInitScript(() => {
    class SpeechStub {
      lang = "";
      interimResults = false;
      onstart = () => {};
      onend = () => {};
      onerror = () => {};
      onresult = (event: unknown) => {
        void event;
      };
      start() {
        this.onstart();
        this.onresult({
          results: [
            [
              {
                transcript:
                  this.lang === "hi-IN"
                    ? "यहाँ एक कुत्ता है"
                    : this.lang === "mr-IN"
                      ? "इथे एक कुत्रा आहे"
                      : "A dog near the gate",
              },
            ],
          ],
        });
        this.onend();
      }
      stop() {
        this.onend();
      }
    }
    Object.defineProperty(window, "SpeechRecognition", { value: SpeechStub });
  });
  await page.goto("/demo?report=1");
  for (const [language, text] of [
    ["en-IN", "A dog near the gate"],
    ["hi-IN", "यहाँ एक कुत्ता है"],
    ["mr-IN", "इथे एक कुत्रा आहे"],
  ]) {
    await page.getByLabel("Voice language").selectOption(language);
    await page
      .getByRole("button", { name: `Dictate report in ${language}` })
      .click();
    expect(await page.locator(".report-sheet textarea").inputValue()).toContain(
      text,
    );
  }
});
