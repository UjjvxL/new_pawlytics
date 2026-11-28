/** The landing page lives at the site root. `/?test` keeps opening the map in test mode, as before. */
export function isLandingPath(location: { pathname: string; search: string }) {
  return (
    (location.pathname === "/" || location.pathname === "/index.html") &&
    !new URLSearchParams(location.search).has("test")
  );
}
