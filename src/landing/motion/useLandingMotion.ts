import { useEffect } from "react";
import Lenis from "lenis";

/** Page-level motion: smooth scrolling, scroll reveals and the active story step. */
export function useLandingMotion() {
  useEffect(() => {
    const html = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lenis: Lenis | null = null;
    if (!reduced) {
      html.classList.add("lp-motion");
      lenis = new Lenis({ autoRaf: true, lerp: 0.1, anchors: { offset: -88 } });
    }

    // Content is visible by default; reveals only hide it once JS knows motion is allowed.
    const reveal = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          reveal.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => reveal.observe(el));

    const chapters = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.target.toggleAttribute("data-active", entry.isIntersecting)),
      { rootMargin: "-42% 0px -42% 0px" },
    );
    document.querySelectorAll<HTMLElement>(".lp-chapter").forEach((el) => chapters.observe(el));

    return () => {
      reveal.disconnect();
      chapters.disconnect();
      lenis?.destroy();
      html.classList.remove("lp-motion");
    };
  }, []);
}
