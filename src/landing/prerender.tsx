import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import Landing from "./Landing";

/** Server-side render used at build time by scripts/prerender-landing.mjs. */
export function render() {
  return renderToString(
    <StrictMode>
      <Landing />
    </StrictMode>,
  );
}
