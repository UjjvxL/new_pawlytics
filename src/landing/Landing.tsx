import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Menu, X } from "lucide-react";
import PawLogo from "../PawLogo";
import ContactForm from "./ContactForm";
import Story from "./Story";
import {
  CITY_FEATURES,
  COMMITMENTS,
  DEMOS,
  FAQS,
  LAUNCH_STEPS,
  LIMITS,
  NAV_LINKS,
  PIPELINE,
  RESIDENT_FEATURES,
  SYSTEM_SPECS,
  type Feature,
} from "./content";
import CountUp from "./motion/CountUp";
import Cursor from "./motion/Cursor";
import { spotlight, tilt } from "./motion/pointer";
import SplitWords from "./motion/SplitWords";
import { useLandingMotion } from "./motion/useLandingMotion";
import Wordmark from "./motion/Wordmark";
import World from "./world/World";
import "./landing.css";
import "./motion.css";

const order = (i: number) => ({ "--i": i }) as CSSProperties;

function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <a className={`lp-brand${inverse ? " lp-brand--inverse" : ""}`} href="/" aria-label="Pawlytics home">
      <span className="lp-brand__mark">
        <PawLogo size={20} color="#fff" />
      </span>
      <span className="lp-brand__name">Pawlytics</span>
    </a>
  );
}

function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const nav = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const progress = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let last = window.scrollY;
    let queued = false;
    const update = () => {
      queued = false;
      const y = window.scrollY;
      setScrolled(y > 12);
      if (Math.abs(y - last) > 6) {
        setHidden(y > last && y > 360);
        last = y;
      }
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progress.current?.style.setProperty("--p", (max > 0 ? Math.min(1, y / max) : 0).toFixed(4));
    };
    const onScroll = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const navIds = new Set<string>(NAV_LINKS.map((link) => link.href.slice(1)));
    const sections = [...document.querySelectorAll<HTMLElement>("main > section[id], main .lp-stage > section[id]")];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(navIds.has(entry.target.id) ? entry.target.id : null);
      },
      { rootMargin: "-48% 0px -48% 0px" },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const marker = pill.current;
    const link = active ? nav.current?.querySelector<HTMLElement>(`a[href="#${active}"]`) : null;
    if (!marker) return;
    if (!link) {
      marker.style.opacity = "0";
      return;
    }
    marker.style.opacity = "1";
    marker.style.width = `${link.offsetWidth}px`;
    marker.style.transform = `translateX(${link.offsetLeft}px)`;
  }, [active]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 1024) setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [menuOpen]);

  const close = () => setMenuOpen(false);

  return (
    <header
      className="lp-header"
      data-scrolled={scrolled || menuOpen ? "true" : undefined}
      data-hidden={hidden && !menuOpen ? "true" : undefined}
    >
      <div className="lp-header__shell">
        <div className="lp-header__bar">
          <Brand />
          <nav ref={nav} className="lp-nav" aria-label="Main">
            <span ref={pill} className="lp-nav__pill" aria-hidden="true" />
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} aria-current={active === link.href.slice(1) ? "true" : undefined}>
                {link.label}
              </a>
            ))}
          </nav>
          <div className="lp-header__actions">
            <a className="lp-btn lp-btn--ghost lp-header__map" href="/app" data-magnetic="">
              Open the map
            </a>
            <a className="lp-btn lp-btn--primary lp-header__cta" href="#contact" data-magnetic="">
              Request a walkthrough
            </a>
            <button
              type="button"
              className="lp-menu-button"
              aria-expanded={menuOpen}
              aria-controls="lp-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
              <span className="lp-sr">Menu</span>
            </button>
          </div>
        </div>
        <span ref={progress} className="lp-header__progress" aria-hidden="true" />
      </div>
      <div id="lp-menu" className="lp-menu" hidden={!menuOpen}>
        <nav className="lp-wrap" aria-label="Main, small screens">
          <ul>
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} onClick={close}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="lp-menu__actions">
            <a className="lp-btn lp-btn--primary lp-btn--lg" href="#contact" onClick={close}>
              Request a walkthrough
            </a>
            <a className="lp-btn lp-btn--ghost lp-btn--lg" href="/app">
              Open the live map
            </a>
          </div>
        </nav>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="lp-hero" aria-labelledby="hero-title" data-world-step="0">
      <div className="lp-wrap lp-hero__inner">
        <div className="lp-hero__copy">
          <h1 id="hero-title" className="lp-h1 lp-display" data-reveal="split">
            <SplitWords text="Dog-safety reports your city can act on." delay={150} />
          </h1>
          <p className="lp-lead" data-reveal="" style={order(5)}>
            People report what they see on the street. Pawlytics checks each report, shows where risk is
            building and gives animal-care teams a clear next step. Meanwhile, residents can choose safer
            walking routes.
          </p>
          <div className="lp-hero__actions" data-reveal="" style={order(7)}>
            <a className="lp-btn lp-btn--primary lp-btn--lg" href="#contact" data-magnetic="">
              Request a walkthrough
            </a>
            <a className="lp-text-link" href="/app">
              Open the live map
            </a>
          </div>
          <p className="lp-hero__note" data-reveal="" style={order(9)}>
            Runs in the phone's browser. Nothing to install.
          </p>
        </div>
      </div>
      <a className="lp-hero__cue" href="#how-it-works">
        <span>Scroll to follow one report</span>
        <i aria-hidden="true" />
      </a>
    </section>
  );
}

function Mission() {
  return (
    <section id="why" className="lp-section lp-mission" aria-labelledby="why-title">
      <div className="lp-wrap lp-mission__grid">
        <div className="lp-mission__text">
          <div className="lp-stat" data-reveal="">
            <p className="lp-stat__value lp-display">
              <CountUp value={36} suffix="%" />
            </p>
            <p className="lp-stat__caption">of the world's rabies deaths are in India, by WHO's estimate.</p>
          </div>
          <h2 id="why-title" className="lp-h2 lp-display" data-reveal="split">
            <SplitWords text="Cities can't fix what they can't see." />
          </h2>
          <p className="lp-lead" data-reveal="">
            India has committed to ending dog-mediated rabies by 2030. The humane tools are well known:
            sterilisation and vaccination under the Animal Birth Control (ABC) programme, and quick anti-rabies
            care after a bite.
          </p>
          <p data-reveal="">
            What's often missing is a shared, current picture of where to act. Pawlytics builds that picture
            from residents' reports, checks it and puts it in front of the teams who can respond.
          </p>
          <p data-reveal="">
            We're building it so people and community dogs can share streets more safely: fewer bites,
            healthier dogs and decisions based on evidence rather than guesswork.
          </p>
          <p className="lp-sources" data-reveal="">
            Sources:{" "}
            <a href="https://www.who.int/india/health-topics/rabies" rel="noopener">
              WHO India, rabies
            </a>
            ;{" "}
            <a
              href="https://www.who.int/news/item/25-10-2021-adopt-one-health-stop-rabies-india-launches-new-national-action-plan-for-dog-mediated-rabies-elimination-by-2030"
              rel="noopener"
            >
              WHO, India's national action plan (2021)
            </a>
            .
          </p>
        </div>
        <figure className="lp-mission__photo" data-reveal="">
          <div className="lp-mission__frame">
            <img
              src="/demo/dogs/street-dog-2.webp"
              alt="Two community dogs on a street in Jaipur, one sitting and one standing."
              width={960}
              height={720}
              loading="lazy"
              decoding="async"
            />
          </div>
          <figcaption>Community dogs in Jaipur. Photo: Oiodhbhutcheleta, CC0.</figcaption>
        </figure>
      </div>
    </section>
  );
}

function FeatureList({ items }: { items: Feature[] }) {
  return (
    <ul className="lp-features">
      {items.map(({ icon: Icon, title, text }, index) => (
        <li key={title} data-reveal="" style={order(index)}>
          <span className="lp-features__icon">
            <Icon aria-hidden="true" />
          </span>
          <span>
            <strong>{title}</strong>
            <span>{text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Offer() {
  return (
    <section id="what-it-does" className="lp-section lp-offer" aria-labelledby="offer-title">
      <div className="lp-wrap">
        <div className="lp-section-head">
          <h2 id="offer-title" className="lp-h2 lp-display" data-reveal="split">
            <SplitWords text="For residents, and for the teams who respond" />
          </h2>
        </div>
        <div className="lp-offer__grid">
          <div id="for-residents" className="lp-offer__col lp-offer__col--residents" data-reveal="" {...spotlight}>
            <h3 className="lp-h3 lp-display">For residents</h3>
            <p className="lp-offer__intro">A live picture of your streets, and help when you need it.</p>
            <FeatureList items={RESIDENT_FEATURES} />
            <a className="lp-btn lp-btn--ghost lp-offer__cta" href="/app" data-magnetic="">
              Open the live map
            </a>
          </div>
          <div id="for-cities" className="lp-offer__col lp-offer__col--cities" data-reveal="" style={order(2)} {...spotlight}>
            <h3 className="lp-h3 lp-display">For cities and animal-care teams</h3>
            <p className="lp-offer__intro">A checked, ward-by-ward picture of where to send people and vaccines.</p>
            <FeatureList items={CITY_FEATURES} />
            <a className="lp-btn lp-btn--primary lp-offer__cta" href="#contact" data-magnetic="">
              Request a walkthrough
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Demos() {
  return (
    <section id="demos" className="lp-section lp-demos" aria-labelledby="demos-title">
      <div className="lp-wrap">
        <div className="lp-section-head">
          <h2 id="demos-title" className="lp-h2 lp-display" data-reveal="split">
            <SplitWords text="See it working" />
          </h2>
          <p className="lp-section-intro" data-reveal="">
            Four demos you can open right now. They use sample data or prerecorded footage, so nothing you
            do reaches a real team.
          </p>
        </div>
        <ul className="lp-demos__grid">
          {DEMOS.map((demo, index) => (
            <li key={demo.id} className={`lp-demo lp-demo--${demo.id}`} data-reveal="" style={order(index)} {...tilt}>
              <div className="lp-demo__media">
                <img src={demo.image} alt={demo.alt} width={demo.width} height={demo.height} loading="lazy" decoding="async" />
                <span className="lp-demo__glare" aria-hidden="true" />
              </div>
              <div className="lp-demo__body">
                <h3 className="lp-demo__title">
                  {demo.title}
                  <span className="lp-tag" data-kind={demo.tag === "Concept" ? "concept" : "sample"}>
                    {demo.tag}
                  </span>
                </h3>
                <p>{demo.text}</p>
                <a className="lp-text-link lp-demo__link" href={demo.href} data-cursor="media" data-cursor-label="Open demo">
                  {demo.cta}
                </a>
                {demo.credit ? <p className="lp-demo__credit">{demo.credit}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function UnderTheHood() {
  return (
    <section id="under-the-hood" className="lp-section lp-hood" aria-labelledby="hood-title" data-theme="dark">
      <div className="lp-wrap">
        <div className="lp-section-head">
          <h2 id="hood-title" className="lp-h2 lp-display" data-reveal="split">
            <SplitWords text="How Pawlytics checks a report" />
          </h2>
          <p className="lp-section-intro" data-reveal="">
            Every photo goes through the same checks before it reaches the map.
          </p>
        </div>
        <ol className="lp-pipeline">
          {PIPELINE.map((stage, index) => (
            <li key={stage.title} data-reveal="" style={order(index)}>
              <span className="lp-pipeline__num" aria-hidden="true">
                {index + 1}
              </span>
              <h3>{stage.title}</h3>
              <p>{stage.text}</p>
            </li>
          ))}
        </ol>
        <h3 className="lp-hood__subhead lp-display" data-reveal="">
          The rest of the system
        </h3>
        <dl className="lp-specs">
          {SYSTEM_SPECS.map((spec, index) => (
            <div key={spec.term} data-reveal="" style={order(index)}>
              <dt>{spec.term}</dt>
              <dd>{spec.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Trust() {
  return (
    <section id="trust" className="lp-section lp-trust" aria-labelledby="trust-title">
      <div className="lp-wrap lp-trust__grid">
        <div>
          <div className="lp-section-head">
            <h2 id="trust-title" className="lp-h2 lp-display" data-reveal="split">
              <SplitWords text="Why cities can trust Pawlytics" />
            </h2>
            <p className="lp-section-intro" data-reveal="">
              A public-safety tool has to earn trust from residents, officials and animal-welfare groups at
              the same time. These are the rules it's built on.
            </p>
          </div>
          <ul className="lp-commitments">
            {COMMITMENTS.map((item, index) => (
              <li key={item.title} data-reveal="" style={order(index)}>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
        </div>
        <aside className="lp-limits" aria-labelledby="limits-title" data-reveal="">
          <h3 id="limits-title" className="lp-h3 lp-display">
            What Pawlytics doesn't do
          </h3>
          <ul>
            {LIMITS.map((limit) => (
              <li key={limit}>
                <X aria-hidden="true" />
                <span>{limit}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section id="faq" className="lp-section lp-faq" aria-labelledby="faq-title">
      <div className="lp-wrap lp-faq__grid">
        <div className="lp-faq__head">
          <h2 id="faq-title" className="lp-h2 lp-display" data-reveal="split">
            <SplitWords text="Common questions" />
          </h2>
          <p data-reveal="">
            Something else on your mind? Add it to your <a href="#contact">walkthrough request</a> and we'll
            answer it there.
          </p>
        </div>
        <div className="lp-faq__list">
          {FAQS.map((item, index) => (
            <details key={item.q} className="lp-faq__item" data-reveal="" style={order(index)}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Contact() {
  return (
    <section id="contact" className="lp-section lp-contact" aria-labelledby="contact-title" {...spotlight}>
      <div className="lp-contact__grid-bg" aria-hidden="true" />
      <div className="lp-wrap lp-contact__grid">
        <div className="lp-contact__text">
          <h2 id="contact-title" className="lp-h2 lp-display" data-reveal="split">
            <SplitWords text="Bring Pawlytics to your ward" />
          </h2>
          <p className="lp-lead" data-reveal="">
            Tell us about your area. We'll walk you through the resident map and the staff workspace, using
            your wards as the example.
          </p>
          <ol className="lp-launch">
            {LAUNCH_STEPS.map((step, index) => (
              <li key={step.title} data-reveal="" style={order(index)}>
                <span className="lp-launch__num" aria-hidden="true">
                  {index + 1}
                </span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="lp-contact__aside" data-reveal="">
            Only checking your own street? <a href="/app">Open the live map</a>.
          </p>
        </div>
        <div data-reveal="" style={order(2)}>
          <ContactForm />
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const contactEmail = import.meta.env.VITE_CONTACT_EMAIL;
  return (
    <footer className="lp-footer" data-theme="dark">
      <div className="lp-wrap">
        <div className="lp-footer__top">
          <div className="lp-footer__brand">
            <Brand inverse />
            <p>Community reporting and risk awareness for dog-related street safety.</p>
          </div>
          <nav aria-labelledby="footer-explore">
            <h2 id="footer-explore">Explore</h2>
            <ul>
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-labelledby="footer-use">
            <h2 id="footer-use">Use Pawlytics</h2>
            <ul>
              <li>
                <a href="/app">Open the live map</a>
              </li>
              <li>
                <a href="/demo">Resident demo</a>
              </li>
              <li>
                <a href="/authority">Command centre demo</a>
              </li>
              <li>
                <a href="/authority/live">Staff sign-in</a>
              </li>
            </ul>
          </nav>
          <div>
            <h2 id="footer-contact">Contact</h2>
            <ul aria-labelledby="footer-contact">
              <li>
                <a href="#contact">Request a walkthrough</a>
              </li>
              {contactEmail ? (
                <li>
                  <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
                </li>
              ) : null}
            </ul>
          </div>
        </div>
        <Wordmark text="Pawlytics" />
        <div className="lp-footer__bottom">
          <p>
            Pawlytics supports decisions. It doesn't dispatch emergency services or guarantee that a route is
            safe. In an emergency, call 112.
          </p>
          <p>
            Photos: Apurv013 and Oiodhbhutcheleta on Wikimedia Commons (CC0). Camera concept footage: Swapnil
            Shiwalay on Pexels. Demo map imagery: Google.
          </p>
          <p suppressHydrationWarning>© {new Date().getFullYear()} Pawlytics</p>
        </div>
      </div>
    </footer>
  );
}

export default function Landing() {
  useLandingMotion();
  return (
    <div className="lp">
      <a className="lp-skip" href="#main">
        Skip to content
      </a>
      <Cursor />
      <Header />
      <main id="main">
        <div className="lp-stage" data-world="poster">
          <World />
          <Hero />
          <Story />
        </div>
        <Mission />
        <Offer />
        <Demos />
        <UnderTheHood />
        <Trust />
        <Faq />
        <Contact />
      </main>
      <Footer />
    </div>
  );
}
