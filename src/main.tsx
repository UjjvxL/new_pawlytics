import { StrictMode, Suspense, lazy } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import AppErrorBoundary from "./AppErrorBoundary";
import Landing from "./landing/Landing";
import { isLandingPath } from "./landing/route";

const root = document.getElementById("root")!;

if (isLandingPath(window.location)) {
  // The landing page scrolls and can be zoomed; the map app keeps its fixed viewport.
  document.documentElement.classList.add("lp-html");
  document
    .querySelector('meta[name="viewport"]')
    ?.setAttribute("content", "width=device-width, initial-scale=1, viewport-fit=cover");
  const page = (
    <StrictMode>
      <Landing />
    </StrictMode>
  );
  // Production serves pre-rendered landing HTML (scripts/prerender-landing.mjs);
  // the dev server serves an empty shell.
  if (root.firstElementChild) hydrateRoot(root, page);
  else createRoot(root).render(page);
} else {
  // The map app, demos and staff workspace load as a separate chunk with their own styles,
  // so landing visitors never download Firebase or Google Maps.
  document.title = "Pawlytics";
  const App = lazy(() => import("./App"));
  createRoot(root).render(
    <StrictMode>
      <AppErrorBoundary>
        <Suspense fallback={null}>
          <App />
        </Suspense>
      </AppErrorBoundary>
    </StrictMode>,
  );
}

// Remove legacy caches while the app is under active development. A stale service
// worker previously served old auth and upload code after successful deployments.
if ("serviceWorker" in navigator) {
  void navigator.serviceWorker
    .getRegistrations()
    .then((items) => Promise.all(items.map((item) => item.unregister())));
}
if ("caches" in window) {
  void caches
    .keys()
    .then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith("pawlytics-"))
          .map((key) => caches.delete(key)),
      ),
    );
}
