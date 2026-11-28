import { expect, test } from "@playwright/test";
import { authDomainFor } from "../src/authDomain";

// Pure check: no browser is launched, so one project is enough.
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop-chrome", "Pure check runs once.");
});

test("sign-in uses the app's own Firebase Hosting domain, and the configured one elsewhere", () => {
  const configured = "pawlytics-84071.firebaseapp.com";
  expect(authDomainFor("pawlytics-84071.web.app", "pawlytics-84071", configured)).toBe("pawlytics-84071.web.app");
  expect(authDomainFor("pawlytics-84071.firebaseapp.com", "pawlytics-84071", configured)).toBe("pawlytics-84071.firebaseapp.com");
  expect(authDomainFor("localhost", "pawlytics-84071", configured)).toBe(configured);
  expect(authDomainFor("127.0.0.1", "pawlytics-84071", configured)).toBe(configured);
  expect(authDomainFor("other-project.web.app", "pawlytics-84071", configured)).toBe(configured);
  expect(authDomainFor("pawlytics-84071.web.app", undefined, configured)).toBe(configured);
});
