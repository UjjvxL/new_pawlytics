import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader } from "@googlemaps/js-api-loader";
import { computeWalkingRoutes, WalkingRouteRenderer, type WalkingRoute, type WalkingRoutesResult } from "./routes";
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import {
  getRedirectResult,
  linkWithCredential,
  onAuthStateChanged,
  PhoneAuthProvider,
  RecaptchaVerifier,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
  type MultiFactorError,
} from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import {
  AlertTriangle,
  Ambulance,
  ArrowLeft,
  BarChart3,
  Bell,
  Camera,
  Cctv,
  CircleCheck,
  Crosshair,
  Download,
  Dog,
  ExternalLink,
  HeartPulse,
  HandHeart,
  Hospital,
  Info,
  LogOut,
  MapPin,
  Maximize2,
  Mic,
  Minimize2,
  Navigation,
  Plus,
  Phone,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Stethoscope,
  Syringe,
  Trophy,
  UserRound,
  WifiOff,
  X,
} from "lucide-react";
import {
  auth,
  authReady,
  db,
  functions,
  isFirebaseConfigured,
  provider,
} from "./firebase";
import type { Severity, Sighting, UserProfile } from "./types";
import PawLogo from "./PawLogo";
import DemoAuthorityPortal from "./DemoAuthorityPortal";
import WatchDemo from "./WatchDemo";
import CctvDemo from "./CctvDemo";
import SampleRoutes from "./SampleRoutes";
import DemoCaseReceipt from "./demo-case/DemoCaseReceipt";
import BitePlan from "./bite-care/BitePlan";
import { DEMO_CASE_LABEL, DEMO_ROUTES, SAMPLE_INCIDENT, createDemoCase, sampleObservedAtInput, statusLabel, type DemoCase } from "./demo-case/model";
import { useDemoCase } from "./demo-case/useDemoCase";
import AuthorityMfa, { MfaSignIn } from "./AuthorityMfa";
import AuthorityOperations from "./AuthorityOperations";
import {
  demoAccountProfile,
  demoAccountReports,
  NCR_DEMO_DESTINATIONS,
  NCR_DEMO_STATS,
  NCR_SCALE_DEMO_SIGHTINGS,
} from "./demoData";
import "./styles.css";
import "./app-theme.css";

const INDIA = { lat: 20.5937, lng: 78.9629 };
const FallbackMap = lazy(() => import("./FallbackMap"));
const FallbackRouteSheet = lazy(() => import("./FallbackMap").then(module => ({ default: module.FallbackRouteSheet })));
const riskRadius: Record<Severity, number> = {
  low: 250,
  medium: 250,
  high: 250,
};
const riskWeight: Record<Severity, number> = { low: 1, medium: 3, high: 7 };
interface NavigationStep {
  instruction: string;
  distance: string;
  duration: string;
  end: google.maps.LatLngLiteral;
}

type NoticeTone = "success" | "info" | "warning" | "error";
type CareCategory = "emergency" | "hospital" | "clinic" | "ngo" | "rabies";
interface CarePlace {
  id: string;
  category: CareCategory;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  ratingCount?: number;
  phone?: string;
  internationalPhone?: string;
  googleMapsUri: string;
  photos: Array<{ url: string; attribution: string }>;
}
const CARE_CATEGORIES: Array<{ id: CareCategory; label: string; short: string; query: string }> = [
  { id: "emergency", label: "Emergency vets", short: "24h", query: "24 hour emergency veterinary animal ambulance near IILM University Greater Noida" },
  { id: "hospital", label: "Pet hospitals", short: "+", query: "animal and pet hospital near IILM University Greater Noida" },
  { id: "clinic", label: "Vet clinics", short: "V", query: "veterinary clinic near IILM University Greater Noida" },
  { id: "ngo", label: "Rescue NGOs", short: "♥", query: "animal rescue NGO shelter near IILM University Greater Noida" },
  { id: "rabies", label: "Rabies care", short: "Rx", query: "dog rabies vaccination centre near IILM University Greater Noida" },
];

function noticeTone(message: string): NoticeTone {
  if (
    /failed|could not|unavailable|blocked|invalid|not found|error|too large|needed/i.test(
      message,
    )
  )
    return "error";
  if (/danger|risk|alert|denied|still passes|review|required|off\b/i.test(message))
    return "warning";
  if (/selected|ready|saved|set\b|on\b|complete|success|signed in|avoided/i.test(message))
    return "success";
  return "info";
}

function StatusNotice({
  message,
  close,
  inline = false,
}: {
  message: string;
  close: () => void;
  inline?: boolean;
}) {
  const tone = noticeTone(message);
  const Icon =
    tone === "success"
      ? CircleCheck
      : tone === "warning" || tone === "error"
        ? AlertTriangle
        : Info;
  return (
    <div
      className={`status-notice ${tone}${inline ? " inline" : ""}`}
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
    >
      <Icon size={18} />
      <span>{message}</span>
      <button onClick={close} aria-label="Dismiss notification">
        <X size={15} />
      </button>
    </div>
  );
}

function MapLoadingDog() {
  return (
    <div className="map-loading" role="status" aria-live="polite" aria-label="Preparing dog safety map">
      <div className="map-loading-card">
        <div className="loading-dog-scene" aria-hidden="true">
          <span className="loading-paw p1"><PawLogo size={10} /></span>
          <span className="loading-paw p2"><PawLogo size={8} /></span>
          <span className="loading-dog"><Dog /></span>
          <i className="loading-ground" />
        </div>
        <strong>Fetching the neighborhood pack…</strong>
        <span>Preparing live sightings and safer routes</span>
        <div className="loading-progress" aria-hidden="true"><i /></div>
      </div>
    </div>
  );
}
interface NavigationInfo {
  duration: string;
  distance: string;
  destination: string;
  risk: number;
  avoidedRisk: number;
  safetyEnabled: boolean;
  googleMapsUrl: string;
  firstStep: string;
  steps: NavigationStep[];
}
interface Hotspot {
  id: string;
  lat: number;
  lng: number;
  totalDogs: number;
  severity: Severity;
  reports: Sighting[];
  lastSeen: Date;
}

function sightingDate(value: Sighting["createdAt"]) {
  if (!value) return new Date(0);
  return "toDate" in value ? value.toDate() : value;
}

function formatSightingTime(
  value: Sighting["createdAt"],
  timezone?: string,
) {
  const options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  };
  if (timezone) options.timeZone = timezone;
  try {
    return new Intl.DateTimeFormat(undefined, options).format(
      sightingDate(value),
    );
  } catch {
    delete options.timeZone;
    return new Intl.DateTimeFormat(undefined, options).format(
      sightingDate(value),
    );
  }
}

function isActiveSighting(sighting: Sighting, now = Date.now()) {
  if (!sighting.expiresAt) return true;
  const expiresAt =
    "toDate" in sighting.expiresAt
      ? sighting.expiresAt.toDate()
      : sighting.expiresAt;
  return expiresAt.getTime() > now;
}

function groupHotspots(reports: Sighting[]): Hotspot[] {
  const groups: Hotspot[] = [];
  for (const report of [...reports].sort(
    (a, b) =>
      sightingDate(b.createdAt).getTime() - sightingDate(a.createdAt).getTime(),
  )) {
    const nearby = groups.find(
      (g) =>
        google.maps.geometry.spherical.computeDistanceBetween(
          new google.maps.LatLng(g.lat, g.lng),
          new google.maps.LatLng(report.lat, report.lng),
        ) <= 250,
    );
    if (nearby) {
      nearby.reports.push(report);
      nearby.totalDogs += Math.max(1, report.dogCount || 1);
      nearby.lat =
        nearby.reports.reduce((n, r) => n + r.lat, 0) / nearby.reports.length;
      nearby.lng =
        nearby.reports.reduce((n, r) => n + r.lng, 0) / nearby.reports.length;
      nearby.severity = nearby.totalDogs >= 5 ? "high" : "medium";
    } else
      groups.push({
        id: `hotspot-${report.id}`,
        lat: report.lat,
        lng: report.lng,
        totalDogs: Math.max(1, report.dogCount || 1),
        severity: (report.dogCount || 1) >= 5 ? "high" : "medium",
        reports: [report],
        lastSeen: sightingDate(report.createdAt),
      });
  }
  return groups;
}

function distanceToSegment(
  p: google.maps.LatLngLiteral,
  a: google.maps.LatLngLiteral,
  b: google.maps.LatLngLiteral,
) {
  const x = p.lat,
    y = p.lng,
    x1 = a.lat,
    y1 = a.lng,
    x2 = b.lat,
    y2 = b.lng;
  const dx = x2 - x1,
    dy = y2 - y1;
  const t = Math.max(
    0,
    Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)),
  );
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)) * 111_000;
}

function routeRisk(route: WalkingRoute, sightings: Sighting[]) {
  const path = route.overview_path.map((p) => p.toJSON());
  const total = sightings.reduce((score, sighting) => {
    const point = { lat: sighting.lat, lng: sighting.lng };
    const radius = riskRadius[sighting.severity];
    if (
      distanceToSegment(point, path[0], path[0]) <= radius + 300 ||
      distanceToSegment(point, path[path.length - 1], path[path.length - 1]) <=
        radius + 300
    )
      return score;
    const hit = path
      .slice(1)
      .some(
        (p, i) =>
          distanceToSegment(point, path[i], p) < radius,
      );
    const ageHours = Math.max(0, Date.now() - sightingDate(sighting.createdAt).getTime()) / 3_600_000;
    const dogs = Math.max(1, Math.min(30, sighting.dogCount || 1));
    return score + (hit ? riskWeight[sighting.severity] * dogs * Math.pow(0.5, ageHours / 6) : 0);
  }, 0);
  return Math.round(total * 10) / 10;
}

/**
 * Google Maps disables itself after a key, quota or billing failure, and its objects can
 * then throw or return undefined. Tearing down map overlays must never take the whole
 * app down with it: the OpenStreetMap fallback is still usable.
 */
function detachFromGoogleMap(teardown: () => void) {
  try {
    teardown();
  } catch (error) {
    console.warn("Skipped Google Maps cleanup after a Maps failure", error);
  }
}

export default function App() {
  const appShell = useRef<HTMLElement>(null);
  const mapNode = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map>();
  const renderer = useRef<WalkingRouteRenderer>();
  const markers = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);
  const careMarkers = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);
  const riskCircles = useRef<google.maps.Circle[]>([]);
  const locationMarker = useRef<google.maps.marker.AdvancedMarkerElement>();
  const accuracyCircle = useRef<google.maps.Circle>();
  const watchId = useRef<number>();
  const firstLocation = useRef(true);
  const followingRef = useRef(true);
  const reroute = useRef<(risks: Sighting[]) => Promise<void>>();
  const [user, setUser] = useState<User | null>(null);
  const [mfaError, setMfaError] = useState<MultiFactorError | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mapsReady, setMapsReady] = useState(false);
  const demoMode = window.location.pathname === "/demo";
  const [mapsFailed, setMapsFailed] = useState(demoMode && !import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  const [initialMapReady, setInitialMapReady] = useState(false);
  const [sightings, setSightings] = useState<Sighting[]>([]);
  const [sightingsReady, setSightingsReady] = useState(false);
  const [reportOpen, setReportOpen] = useState(() => window.location.pathname === "/demo" && new URLSearchParams(window.location.search).has("report"));
  const [riskClock, setRiskClock] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setRiskClock(Date.now()), 60_000); return () => window.clearInterval(timer); }, []);
  const [sampleRoutesOpen, setSampleRoutesOpen] = useState(false);
  const sampleRouteTrigger = useRef<HTMLButtonElement>(null);
  const [routeOpen, setRouteOpen] = useState(false);
  function openSampleRoutes() {
    setRouteOpen(false);
    setSampleRoutesOpen(true);
  }
  const [selected, setSelected] = useState<Hotspot | null>(null);
  const [location, setLocation] = useState<google.maps.LatLngLiteral | null>(
    null,
  );
  const [locationState, setLocationState] = useState<
    "finding" | "tracking" | "denied" | "unavailable"
  >("finding");
  const [following, setFollowing] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [myReports, setMyReports] = useState<Sighting[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(() => new URLSearchParams(window.location.search).has("bite"));
  const [online, setOnline] = useState(navigator.onLine);
  const [navigation, setNavigation] = useState<NavigationInfo | null>(null);
  const [navigationActive, setNavigationActive] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const testMode =
    window.location.pathname === "/test" ||
    new URLSearchParams(window.location.search).has("test");
  const [demoCase, updateDemoCase] = useDemoCase(demoMode);
  const [receiptOpen, setReceiptOpen] = useState(() => demoMode && new URLSearchParams(window.location.search).has("receipt"));
  const [reportSample, setReportSample] = useState(() => demoMode && new URLSearchParams(window.location.search).get("report") === "sample");
  const showDemoCase = useCallback((item: DemoCase) => {
    if (!updateDemoCase(item)) {
      setNotice("Browser storage is unavailable. The demo case could not be saved.");
      return false;
    }
    setReceiptOpen(true);
    window.history.replaceState(null, "", DEMO_ROUTES.receipt);
    return true;
  }, [updateDemoCase]);
  const closeReceipt = useCallback(() => {
    setReceiptOpen(false);
    window.history.replaceState(null, "", DEMO_ROUTES.citizen);
  }, []);
  const resetDemoCase = useCallback(() => {
    if (!updateDemoCase(null)) {
      setNotice("Browser storage is unavailable. The demo case could not be cleared.");
      return;
    }
    closeReceipt();
    setNotice("Demo case cleared. Ready to start again.");
  }, [updateDemoCase, closeReceipt]);
  const [manualSightings, setManualSightings] = useState<Sighting[]>([]);
  const [placementMode, setPlacementMode] = useState(false);
  const [originPlacementMode, setOriginPlacementMode] = useState(false);
  const [safeRouting, setSafeRouting] = useState(true);
  const [demoPanelOpen, setDemoPanelOpen] = useState(false);
  const [cctvDemoOpen, setCctvDemoOpen] = useState(() => window.location.pathname === "/demo" && new URLSearchParams(window.location.search).has("cctv"));
  const [carePlaces, setCarePlaces] = useState<CarePlace[]>([]);
  const [careFilters, setCareFilters] = useState<Set<CareCategory>>(
    () => new Set(CARE_CATEGORIES.map((category) => category.id)),
  );
  const [selectedCare, setSelectedCare] = useState<CarePlace | null>(null);
  const [serviceRouteTarget, setServiceRouteTarget] = useState<{
    label: string;
    lat: number;
    lng: number;
  } | null>(null);

  useEffect(() => {
    const syncFullscreen = () => {
      if (document.fullscreenElement) setFullscreen(true);
      else if (!document.documentElement.classList.contains("immersive-fallback"))
        setFullscreen(false);
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  async function toggleFullscreen() {
    const root = appShell.current;
    if (!root) return;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    const isiPhoneBrowser =
      /iPhone|iPod/.test(navigator.userAgent) && !standalone;
    if (isiPhoneBrowser) {
      setInstallHelpOpen(true);
      return;
    }
    if (fullscreen) {
      document.documentElement.classList.remove("immersive-fallback");
      if (document.fullscreenElement)
        await document.exitFullscreen().catch(() => undefined);
      setFullscreen(false);
      return;
    }
    try {
      if (!root.requestFullscreen) throw new Error("Fullscreen API unavailable");
      await root.requestFullscreen({ navigationUI: "hide" });
      setFullscreen(true);
    } catch {
      document.documentElement.classList.add("immersive-fallback");
      setFullscreen(true);
    }
  }

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(
      () => setNotice(""),
      noticeTone(notice) === "error" ? 8_000 : 5_000,
    );
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    let cancelled = false;
    let stopAuth: undefined | (() => void);
    let stopProfile: undefined | (() => void);
    void authReady.then(async () => {
      try {
        await getRedirectResult(auth);
      } catch (error) {
        if (!cancelled) {
          console.error("redirect-sign-in", error);
          if ((error as { code?: string }).code === "auth/multi-factor-auth-required") setMfaError(error as MultiFactorError);
          setNotice(
            "Google sign-in could not be completed. Check that this domain is authorized and retry.",
          );
        }
      }
      if (cancelled) return;
      stopAuth = onAuthStateChanged(auth, (next) => {
        stopProfile?.();
        setUser(next);
        setProfile(null);
        if (!next) return;
        void httpsCallable(
          functions,
          "bootstrapUser",
        )({}).catch((error) => {
          console.error("profile-bootstrap", error);
          setNotice(
            "Signed in, but your profile could not be initialized. Tap the profile icon to retry.",
          );
        });
        stopProfile = onSnapshot(
          doc(db, "users", next.uid),
          (snap) => {
            if (snap.exists()) setProfile(snap.data() as UserProfile);
          },
          (error) => {
            console.error("profile-listener", error);
            setNotice("Signed in, but the profile database is unavailable.");
          },
        );
      });
    });
    return () => {
      cancelled = true;
      stopAuth?.();
      stopProfile?.();
    };
  }, []);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    if (!user) {
      setMyReports([]);
      return;
    }
    return onSnapshot(
      query(
        collection(db, "reports"),
        where("reporterId", "==", user.uid),
        orderBy("createdAt", "desc"),
        limit(20),
      ),
      (snap) =>
        setMyReports(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }) as Sighting)
            .sort(
              (a, b) =>
                sightingDate(b.createdAt).getTime() -
                sightingDate(a.createdAt).getTime(),
            )
            .slice(0, 20),
        ),
    );
  }, [user]);
  useEffect(() => {
    if (demoMode) {
      setSightings(NCR_SCALE_DEMO_SIGHTINGS);
      setSightingsReady(true);
      return;
    }
    if (!isFirebaseConfigured) {
      setSightings([]);
      setSightingsReady(true);
      return;
    }
    return onSnapshot(
      collection(db, "publicSightings"),
      (snap) => {
        const liveSightings = snap.docs.map(
          (d) => ({ id: d.id, ...d.data() }) as Sighting,
        );
        setSightings(liveSightings);
        setSightingsReady(true);
      },
      () => {
        setSightings([]);
        setSightingsReady(true);
        setNotice("Live sightings are unavailable. Try again when your connection is restored.");
      },
    );
  }, [demoMode]);

  useEffect(() => {
    const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    if (!key || !mapNode.current) return;
    let active = true;
    const fail = () => {
      if (!active) return;
      setMapsFailed(true);
      setNotice("Google Maps is unavailable. OpenStreetMap is ready; you can still view sightings and find care.");
    };
    const timer = window.setTimeout(fail, 20_000);
    const observer = new MutationObserver(() => {
      if (mapNode.current?.querySelector(".gm-err-container,.gm-err-message")) fail();
    });
    observer.observe(mapNode.current, { childList: true, subtree: true });
    const browserWindow = window as Window & { gm_authFailure?: () => void };
    const previousAuthFailure = browserWindow.gm_authFailure;
    browserWindow.gm_authFailure = fail;
    new Loader({
      apiKey: key,
      version: "weekly",
      libraries: ["places", "marker", "geometry"],
    })
      .load()
      .then(() => {
        if (!active || !mapNode.current) return;
        map.current = new google.maps.Map(mapNode.current!, {
          center: INDIA,
          zoom: 5,
          mapId: "DEMO_MAP_ID",
          disableDefaultUI: true,
          clickableIcons: false,
          gestureHandling: "greedy",
          styles: [
            { featureType: "poi.business", stylers: [{ visibility: "off" }] },
          ],
        });
        renderer.current = new WalkingRouteRenderer(map.current);
        google.maps.event.addListenerOnce(map.current, "tilesloaded", () => window.clearTimeout(timer));
        setMapsReady(true);
      })
      .catch(fail);
    return () => { active = false; window.clearTimeout(timer); observer.disconnect(); if (browserWindow.gm_authFailure === fail) browserWindow.gm_authFailure = previousAuthFailure; };
  }, []);

  useEffect(() => {
    if (!mapsFailed || demoMode || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(position => {
      setLocation({ lat: position.coords.latitude, lng: position.coords.longitude });
      setLocationState("tracking");
    }, () => setLocationState("unavailable"), { maximumAge: 30_000, timeout: 10_000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [mapsFailed, demoMode]);

  useEffect(() => {
    if (!mapsReady || !map.current) return;
    if (!navigator.geolocation) {
      setLocationState("unavailable");
      return;
    }
    const onPosition = (pos: GeolocationPosition) => {
      const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setLocation(here);
      setLocationState("tracking");
      if (!locationMarker.current) {
        const dot = document.createElement("div");
        dot.className = "user-location";
        dot.setAttribute("aria-label", "Your location");
        locationMarker.current = new google.maps.marker.AdvancedMarkerElement({
          map: map.current,
          position: here,
          content: dot,
          zIndex: 999,
        });
        accuracyCircle.current = new google.maps.Circle({
          map: map.current,
          center: here,
          radius: Math.max(pos.coords.accuracy, 15),
          strokeColor: "#2678e8",
          strokeOpacity: 0.25,
          strokeWeight: 1,
          fillColor: "#4285f4",
          fillOpacity: 0.12,
        });
      } else {
        locationMarker.current.position = here;
        accuracyCircle.current?.setCenter(here);
        accuracyCircle.current?.setRadius(Math.max(pos.coords.accuracy, 15));
      }
      if (firstLocation.current || followingRef.current) {
        map.current?.panTo(here);
        if (firstLocation.current) map.current?.setZoom(16);
      }
      firstLocation.current = false;
    };
    const onError = (err: GeolocationPositionError) => {
      setLocationState(
        err.code === err.PERMISSION_DENIED ? "denied" : "unavailable",
      );
      setNotice(
        err.code === err.PERMISSION_DENIED
          ? "Location permission is blocked. Allow location for this site in your browser settings, then tap the target button."
          : "GPS position is unavailable. Check device location services and try again.",
      );
    };
    setLocationState("finding");
    watchId.current = navigator.geolocation.watchPosition(onPosition, onError, {
      enableHighAccuracy: true,
      maximumAge: 3000,
      timeout: 15000,
    });
    const listener = map.current.addListener("dragstart", () => {
      followingRef.current = false;
      setFollowing(false);
    });
    return () => {
      if (watchId.current !== undefined)
        navigator.geolocation.clearWatch(watchId.current);
      listener?.remove();
    };
  }, [mapsReady]);

  useEffect(() => {
    if (!mapsReady || mapsFailed || !map.current || !sightingsReady) return;
    const visibleSightings = (
      testMode ? [...sightings, ...manualSightings] : sightings
    ).filter((s) => (testMode || demoMode || !s.testOnly) && isActiveSighting(s, riskClock));
    const hotspots = groupHotspots(visibleSightings);
    const clearLayers = () => {
      markers.current.forEach((marker) => (marker.map = null));
      markers.current = [];
      riskCircles.current.forEach((circle) => circle.setMap(null));
      riskCircles.current = [];
    };
    const renderLayers = () => {
      if (!map.current) return;
      clearLayers();
      const zoom = map.current.getZoom() || 5;
      if (zoom < 14) {
        const cellSize = zoom <= 9 ? 0.15 : zoom <= 11 ? 0.06 : 0.025;
        const cells = new Map<
          string,
          { lat: number; lng: number; dogs: number; points: number }
        >();
        hotspots.forEach((hotspot) => {
          const latCell = Math.round(hotspot.lat / cellSize);
          const lngCell = Math.round(hotspot.lng / cellSize);
          const key = `${latCell}:${lngCell}`;
          const cell = cells.get(key) || {
            lat: 0,
            lng: 0,
            dogs: 0,
            points: 0,
          };
          cell.lat += hotspot.lat;
          cell.lng += hotspot.lng;
          cell.dogs += hotspot.totalDogs;
          cell.points += 1;
          cells.set(key, cell);
        });
        riskCircles.current = [...cells.values()].map((cell) => {
          const concentration = Math.min(1, Math.log10(cell.dogs + 1) / 2.2);
          return new google.maps.Circle({
            map: map.current,
            center: {
              lat: cell.lat / cell.points,
              lng: cell.lng / cell.points,
            },
            radius: cellSize * 111_000 * 0.62,
            strokeColor: cell.dogs >= 35 ? "#b3261e" : "#e49b00",
            strokeOpacity: 0.18 + concentration * 0.3,
            strokeWeight: 1,
            fillColor: cell.dogs >= 35 ? "#ea4335" : "#fbbc04",
            fillOpacity: 0.12 + concentration * 0.38,
            clickable: false,
          });
        });
        window.requestAnimationFrame(() => setInitialMapReady(true));
        return;
      }
      const bounds = map.current.getBounds();
      if (!bounds) return;
      const nearby = hotspots
        .filter((hotspot) => bounds.contains({ lat: hotspot.lat, lng: hotspot.lng }))
        .slice(0, 120);
      riskCircles.current = nearby.map(
        (hotspot) =>
        new google.maps.Circle({
          map: map.current,
          center: { lat: hotspot.lat, lng: hotspot.lng },
          radius: 250,
          strokeColor:
            hotspot.severity === "high" ? "#d93025" : "#f29900",
          strokeOpacity: 0.8,
          strokeWeight: 2,
          fillColor: hotspot.severity === "high" ? "#ea4335" : "#fbbc04",
          fillOpacity: 0.18,
          clickable: false,
        }),
      );
      markers.current = nearby.map((hotspot) => {
        const pin = document.createElement("button");
        pin.className = `dog-marker ${hotspot.severity}`;
        pin.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6.5" cy="7" r="2.2"/><circle cx="11" cy="5.2" r="2.2"/><circle cx="15.7" cy="6.2" r="2.2"/><circle cx="18.4" cy="10.3" r="2.1"/><path d="M6.2 15.2c1.8-3.4 4-4.8 6.3-4.5 2.8.3 5.6 3.4 5.2 6.3-.3 2.1-2.1 3-4.1 2.2-1.5-.6-2.5-.5-4 .1-2.1.8-4-.3-4.1-2.3 0-.6.2-1.2.7-1.8Z"/></svg>${hotspot.totalDogs > 1 ? `<b>${hotspot.totalDogs}</b>` : ""}`;
        pin.setAttribute(
          "aria-label",
          `${hotspot.totalDogs} dogs, ${hotspot.severity} risk hotspot`,
        );
        pin.onclick = () => setSelected(hotspot);
        return new google.maps.marker.AdvancedMarkerElement({
          map: map.current,
          position: { lat: hotspot.lat, lng: hotspot.lng },
          content: pin,
          zIndex: 1_000,
        });
      });
      window.requestAnimationFrame(() => setInitialMapReady(true));
    };
    renderLayers();
    const idleListener = map.current.addListener("idle", renderLayers);
    return () => detachFromGoogleMap(() => {
      idleListener?.remove();
      clearLayers();
    });
  }, [mapsReady, mapsFailed, sightingsReady, sightings, testMode, demoMode, manualSightings, riskClock]);

  useEffect(() => {
    if (!mapsReady || testMode) return;
    let active = true;
    const center = location || { lat: 28.4589, lng: 77.4947 };
    const cacheKey = `pawlytics:care:v2:${demoMode ? "demo" : "live"}:${center.lat.toFixed(1)}:${center.lng.toFixed(1)}`;
    void (async () => {
      try {
        try {
          const cached = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
          if (cached && Date.now() - cached.savedAt < 15 * 60_000 && Array.isArray(cached.places) && cached.places.length) {
            if (active) setCarePlaces(cached.places);
            return;
          }
        } catch { /* Storage may be unavailable in private browsers. */ }
        const { Place } = (await google.maps.importLibrary("places")) as google.maps.PlacesLibrary;
        const batches = await Promise.allSettled(
          CARE_CATEGORIES.map(async (category) => {
            const { places } = await Place.searchByText({
              textQuery: location && !demoMode ? category.query.replace(/ near IILM University Greater Noida/gi, "").trim() : category.query,
              fields: ["id", "displayName", "formattedAddress", "location", "rating", "userRatingCount", "nationalPhoneNumber", "internationalPhoneNumber", "googleMapsURI", "photos"],
              locationBias: { center, radius: 18_000 },
              maxResultCount: 10,
              region: demoMode ? "IN" : undefined,
              language: "en",
            });
            return places.flatMap((place): CarePlace[] => {
              if (!place.id || !place.displayName || !place.location) return [];
              return [{
                id: place.id,
                category: category.id,
                name: place.displayName,
                address: place.formattedAddress || "Greater Noida",
                ...place.location.toJSON(),
                rating: place.rating ?? undefined,
                ratingCount: place.userRatingCount ?? undefined,
                phone: place.nationalPhoneNumber ?? undefined,
                internationalPhone: place.internationalPhoneNumber ?? undefined,
                googleMapsUri: place.googleMapsURI || `https://www.google.com/maps/search/?api=1&query_place_id=${encodeURIComponent(place.id)}&query=${encodeURIComponent(place.displayName)}`,
                photos: (place.photos || []).slice(0, 5).map((photo) => ({
                  url: photo.getURI({ maxWidth: 900, maxHeight: 650 }),
                  attribution: photo.authorAttributions.map((author) => author.displayName).filter(Boolean).join(", ") || "Google Maps contributor",
                })),
              }];
            });
          }),
        );
        // A provider can legitimately appear under multiple toggles (for
        // example, a hospital that also provides rabies vaccination).
        const places = batches.flatMap(batch => batch.status === "fulfilled" ? batch.value : []).slice(0, 50);
        if (active) setCarePlaces(places);
        if (places.length) {
          try { sessionStorage.setItem(cacheKey, JSON.stringify({ savedAt: Date.now(), places })); } catch { /* Browsing works without storage. */ }
        }
      } catch (error) {
        console.error("care-places", error);
      }
    })();
    return () => { active = false; };
  }, [mapsReady, demoMode, testMode, location]);

  useEffect(() => {
    if (!mapsReady || mapsFailed || !map.current) return;
    const clear = () => {
      careMarkers.current.forEach((marker) => (marker.map = null));
      careMarkers.current = [];
    };
    const render = () => {
      if (!map.current) return;
      clear();
      const bounds = map.current.getBounds();
      if ((map.current.getZoom() || 5) < 12 || !bounds) return;
      const visible = new Map<string, CarePlace>();
      carePlaces
        .filter((place) => careFilters.has(place.category) && bounds.contains({ lat: place.lat, lng: place.lng }))
        .forEach((place) => { if (!visible.has(place.id)) visible.set(place.id, place); });
      careMarkers.current = [...visible.values()]
        .map((place) => {
          const icon = document.createElement("button");
          icon.className = `care-marker ${place.category}`;
          icon.textContent = CARE_CATEGORIES.find((category) => category.id === place.category)?.short || "+";
          icon.title = place.name;
          icon.setAttribute("aria-label", `${place.name}, ${place.category}`);
          icon.onclick = () => { setSelected(null); setSelectedCare(place); };
          return new google.maps.marker.AdvancedMarkerElement({ map: map.current, position: { lat: place.lat, lng: place.lng }, content: icon, zIndex: 1_100 });
        });
    };
    render();
    const listener = map.current.addListener("idle", render);
    return () => detachFromGoogleMap(() => { listener?.remove(); clear(); });
  }, [mapsReady, mapsFailed, carePlaces, careFilters]);

  useEffect(() => {
    if (
      !mapsReady ||
      !map.current ||
      !testMode ||
      (!placementMode && !originPlacementMode)
    )
      return;
    const listener = map.current.addListener(
      "click",
      (event: google.maps.MapMouseEvent) => {
        if (!event.latLng) return;
        const point = event.latLng.toJSON();
        if (originPlacementMode) {
          setLocation(point);
          setLocationState("tracking");
          setFollowing(true);
          followingRef.current = true;
          firstLocation.current = false;
          if (!locationMarker.current) {
            const dot = document.createElement("div");
            dot.className = "user-location";
            dot.setAttribute("aria-label", "Your test start location");
            locationMarker.current =
              new google.maps.marker.AdvancedMarkerElement({
                map: map.current,
                position: point,
                content: dot,
                zIndex: 999,
              });
          } else locationMarker.current.position = point;
          setOriginPlacementMode(false);
          renderer.current?.clear();
          setNavigation(null);
          setNotice(
            "Test start location set. It will be used for routes and test reports.",
          );
          return;
        }
        const placed: Sighting = {
          id: `manual-${Date.now()}`,
          ...point,
          description: "Manually placed test danger zone",
          severity: "high",
          dogCount: 3,
          verificationStatus: "approved",
        };
        const nextManual = [...manualSightings, placed];
        setManualSightings(nextManual);
        setPlacementMode(false);
        if (navigation && safeRouting && reroute.current) {
          setNotice(
            "Dog zone placed — automatically recalculating a safe route…",
          );
          void reroute.current([...sightings, ...nextManual]);
        } else {
          renderer.current?.clear();
          setNavigation(null);
          setNotice("Test dog zone placed. Calculate a route to include it.");
        }
      },
    );
    return () => listener?.remove();
  }, [
    mapsReady,
    testMode,
    placementMode,
    originPlacementMode,
    manualSightings,
    navigation,
    safeRouting,
    sightings,
  ]);

  function locate(move = true): Promise<google.maps.LatLngLiteral> {
    if (location) {
      if (move) {
        followingRef.current = true;
        setFollowing(true);
        map.current?.panTo(location);
        map.current?.setZoom(Math.max(map.current.getZoom() || 0, 16));
      }
      return Promise.resolve(location);
    }
    setLocationState("finding");
    return new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setLocation(here);
          setLocationState("tracking");
          if (move) {
            followingRef.current = true;
            setFollowing(true);
            map.current?.panTo(here);
            map.current?.setZoom(16);
          }
          resolve(here);
        },
        (err) => {
          setLocationState(
            err.code === err.PERMISSION_DENIED ? "denied" : "unavailable",
          );
          setNotice("Location access is needed for reports and navigation.");
          reject(err);
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
      ),
    );
  }

  async function login() {
    try {
      await authReady;
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code =
        typeof err === "object" && err && "code" in err ? String(err.code) : "";
      if (code === "auth/multi-factor-auth-required") { setMfaError(err as MultiFactorError); return; }
      if (
        code.includes("popup-blocked") ||
        code.includes("operation-not-supported-in-this-environment") ||
        code.includes("web-storage-unsupported")
      ) {
        setNotice(
          "Popup was blocked. Continuing with secure redirect sign-in…",
        );
        await signInWithRedirect(auth, provider);
        return;
      }
      if (
        !code.includes("popup-closed-by-user") &&
        !code.includes("cancelled-popup-request")
      )
        setNotice(
          `Google sign-in failed${code ? `: ${code.replace("auth/", "")}` : ""}.`,
        );
    }
  }

  const activeRisk = useMemo(
    () =>
      (testMode ? [...sightings, ...manualSightings] : sightings).filter(
        (s) => (testMode || demoMode || !s.testOnly) && isActiveSighting(s, riskClock),
      ),
    [sightings, testMode, demoMode, manualSightings, riskClock],
  );
  const incentiveDemoProfile = useMemo(
    () => (demoMode && user ? demoAccountProfile(user.email, user.uid) : null),
    [demoMode, user],
  );
  const incentiveDemoReports = useMemo(
    () => (demoMode && user ? demoAccountReports(user.email) : []),
    [demoMode, user],
  );
  const presentedProfile = incentiveDemoProfile || profile;
  const presentedReports = incentiveDemoProfile
    ? [...incentiveDemoReports, ...myReports]
    : myReports;

  if (mfaError) return <MfaSignIn error={mfaError} close={() => setMfaError(null)} />;
  if (window.location.pathname.startsWith("/demo/watch"))
    return <WatchDemo />;
  if (window.location.pathname.startsWith("/demo/authority") || (window.location.pathname === "/authority" && !new URLSearchParams(window.location.search).has("invite")))
    return <DemoAuthorityPortal />;
  if (window.location.pathname.startsWith("/authority"))
    return <AuthorityPortal user={user} profile={profile} login={login} />;

  return (
    <main ref={appShell} className={`app-shell${demoMode ? " demo-shell" : ""}${fullscreen ? " immersive" : ""}`}>
      <div ref={mapNode} className="map" style={mapsFailed ? { visibility: "hidden" } : undefined} />
      {mapsFailed && <Suspense fallback={<div className="setup-state">Loading the fallback map…</div>}><FallbackMap
        sightings={activeRisk}
        location={location}
        onSelect={sighting => setSelected({ id: `fallback-${sighting.id}`, lat: sighting.lat, lng: sighting.lng, totalDogs: Math.max(1, sighting.dogCount || 1), severity: (sighting.dogCount || 1) >= 5 ? "high" : "medium", reports: [sighting], lastSeen: sightingDate(sighting.createdAt) })}
        onMapTap={testMode ? point => {
          if (originPlacementMode) { setLocation(point); setOriginPlacementMode(false); setLocationState("tracking"); }
          else if (placementMode) { setManualSightings(current => [...current, { ...point, id: `manual-${Date.now()}`, description: "Manually placed test danger zone", severity: "high", dogCount: 3, createdAt: new Date(), verificationStatus: "approved" }]); setPlacementMode(false); }
        } : undefined}
      /></Suspense>}
      {import.meta.env.VITE_GOOGLE_MAPS_API_KEY && !initialMapReady && !mapsFailed && (
        <MapLoadingDog />
      )}
      {!demoMode && !import.meta.env.VITE_GOOGLE_MAPS_API_KEY && (
        <div className="setup-state">
          <div className="brand-mark" title="Pawlytics">
            <PawLogo size={22} color="white" />
          </div>
          <h1>Welcome to Pawlytics</h1>
          <p>
            Add your API keys to <code>.env</code> to load the live map.
          </p>
        </div>
      )}

      <header className="topbar">
        <div className="brand" aria-label="Pawlytics" title="Pawlytics">
          <div className="brand-mark">
            <PawLogo size={20} color="white" />
          </div>
        </div>
        <button className="search-bar" onClick={() => setRouteOpen(true)}>
          <Search size={20} />
          <span>Where to?</span>
        </button>
        {user ? (
          <div className="profile-actions">
            <button
              className={incentiveDemoProfile ? "notification-button demo-rewards" : "notification-button"}
              onClick={() => setNotificationsOpen((v) => !v)}
              aria-label="Report notifications"
            >
              <Bell size={20} />
              {presentedReports.some((r) =>
                [
                  "uploading",
                  "uploaded",
                  "automated_review",
                  "review_required",
                  "pending",
                ].includes(r.verificationStatus),
              ) && <i />}
              {incentiveDemoProfile && <b aria-label="Demo reward points">+50</b>}
            </button>
            <button
              className="avatar-button"
              onClick={() => setAccountOpen(true)}
              aria-label="Open account"
            >
              {user.photoURL ? (
                <img src={user.photoURL} />
              ) : (
                <UserRound size={18} />
              )}
            </button>
          </div>
        ) : (
          <button className="login-button" onClick={login}>
            Sign in
          </button>
        )}
      </header>
      {notificationsOpen && user && (
        <ReportsPanel
          reports={presentedReports}
          profile={presentedProfile}
          demo={Boolean(incentiveDemoProfile)}
          close={() => setNotificationsOpen(false)}
        />
      )}
      {user && presentedProfile && !presentedProfile.onboardingComplete && (
        <OnboardingSheet user={user} close={() => {}} onStatus={setNotice} />
      )}
      {user && presentedProfile && accountOpen && (
        <AccountSheet
          user={user}
          profile={presentedProfile}
          close={() => setAccountOpen(false)}
          onStatus={setNotice}
        />
      )}
      {!online && (
        <div className="offline-chip">
          <WifiOff size={14} />
          Offline · saved map shell only
        </div>
      )}

      {installHelpOpen && (
        <div className="scrim install-scrim" onClick={() => setInstallHelpOpen(false)}>
          <section className="install-sheet" onClick={(event) => event.stopPropagation()}>
            <button className="card-close" onClick={() => setInstallHelpOpen(false)} aria-label="Close fullscreen instructions">
              <X size={18} />
            </button>
            <div className="install-icon"><Maximize2 size={24} /></div>
            <h2>Use Pawlytics full screen</h2>
            <p>Apple only allows true app fullscreen when a website is opened from the Home Screen.</p>
            <ol>
              <li><span>1</span><div>Tap the <strong>Share</strong> button <Share2 size={15} /> in Safari or Chrome.</div></li>
              <li><span>2</span><div>Choose <strong>Add to Home Screen</strong>.</div></li>
              <li><span>3</span><div>Open <strong>Pawlytics</strong> from its new Home Screen icon.</div></li>
            </ol>
            <button className="install-done" onClick={() => setInstallHelpOpen(false)}>Got it</button>
          </section>
        </div>
      )}

      <div className="map-actions">
        {demoMode && (
          <button
            className="cctv-demo-button"
            onClick={() => setCctvDemoOpen(true)}
            aria-label="Open CCTV dog detection demo"
            title="CCTV dog detection concept"
          >
            <Cctv size={19} />
          </button>
        )}
        <button
          className="fullscreen-button"
          onClick={toggleFullscreen}
          aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          title={fullscreen ? "Exit fullscreen" : "Fullscreen map"}
        >
          {fullscreen ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
        </button>
        <button
          className={following && location ? "following" : ""}
          onClick={() => locate()}
          aria-label="My location"
        >
          <Crosshair size={21} />
        </button>
      </div>
      {demoMode && cctvDemoOpen && (
        <CctvDemo close={() => setCctvDemoOpen(false)} />
      )}
      {locationState !== "tracking" && !(demoMode && mapsFailed && locationState === "finding") && (
        <div className={`location-status ${locationState}`}>
          <span className="location-spinner" />
          <div>
            <strong>
              {locationState === "finding"
                ? "Finding your location…"
                : locationState === "denied"
                  ? "Location permission blocked"
                  : "GPS unavailable"}
            </strong>
            <small>
              {locationState === "denied"
                ? "Allow location in browser settings, then tap the target."
                : locationState === "unavailable"
                  ? "Turn on device location services."
                  : "For accurate routes and reports"}
            </small>
          </div>
        </div>
      )}
      <div className="risk-chip">
        <ShieldCheck size={17} />
        {demoMode ? (
          <span>
            <strong>{NCR_DEMO_STATS.dogs.toLocaleString()}</strong> dogs reported ·{" "}
            {NCR_DEMO_STATS.hotspots} sample hotspots
          </span>
        ) : (
          <>
            <strong>{activeRisk.length}</strong> active sighting
            {activeRisk.length === 1 ? "" : "s"} nearby
          </>
        )}
      </div>
      {demoMode && (
        <div className="demo-shortcuts">
        <button
          type="button"
          className="demo-case-chip"
          onClick={() => {
            if (demoCase) {
              setReceiptOpen(true);
            } else {
              setReportSample(true);
              setReportOpen(true);
            }
          }}
        >
          <ShieldCheck size={15} aria-hidden="true" />
          {demoCase ? (
            <span>
              Case <strong>{demoCase.id}</strong> · {statusLabel(demoCase)}
            </span>
          ) : (
            <span>Try sample incident</span>
          )}
        </button>
        <button ref={sampleRouteTrigger} className="demo-case-chip sample-route-trigger" onClick={openSampleRoutes}>Compare sample routes</button>
        </div>
      )}
      {demoMode && (
        <>
          <button
            className={
              demoPanelOpen
                ? "scale-demo-trigger active"
                : "scale-demo-trigger"
            }
            onClick={() => setDemoPanelOpen((open) => !open)}
            aria-label="NCR scale demo controls"
            aria-expanded={demoPanelOpen}
          >
            <ShieldCheck size={17} />
            <small>NCR</small>
          </button>
          {demoPanelOpen && (
            <section className="scale-demo-panel">
              <div>
                <strong>LIVE NCR SCALE DEMO</strong>
                <small>Isolated simulation</small>
              </div>
              <label>
                <span>Safe path</span>
                <input
                  type="checkbox"
                  checked={safeRouting}
                  onChange={(event) => {
                    setSafeRouting(event.target.checked);
                    renderer.current?.clear();
                    setNavigation(null);
                  }}
                />
                <i />
              </label>
              <span
                className="density-key"
                title="Map display changes with zoom"
              >
                <i /> Density when zoomed out
              </span>
              <p className="sample-map-key">Amber marks 1–4 reported dogs and red marks 5 or more{mapsFailed ? " in a sample sighting." : " across nearby sightings within 250 m."} Counts can include repeat sightings of the same dog.</p>
              <a className="demo-authority-link" href="/demo/authority">
                <BarChart3 size={13} /> Open officer view
              </a>
              <a className="demo-authority-link watch" href="/demo/watch">
                <HeartPulse size={13} /> Open Watch demo
              </a>
            </section>
          )}
        </>
      )}
      {(
        <div className="care-filters" aria-label="Nearby animal care filters">
          {CARE_CATEGORIES.map((category) => {
            const Icon = category.id === "emergency" ? Ambulance : category.id === "hospital" ? Hospital : category.id === "clinic" ? Stethoscope : category.id === "ngo" ? HandHeart : Syringe;
            const count = carePlaces.filter((place) => place.category === category.id).length;
            if (!count) {
              const query = location ? `${category.label} near ${location.lat},${location.lng}` : `${category.label} near me`;
              return <a key={category.id} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`} target="_blank" rel="noreferrer" aria-label={`Search ${category.label} in Google Maps`}><Icon size={13} /><span>{category.label}</span><b>Map</b></a>;
            }
            return (
              <button
                key={category.id}
                className={careFilters.has(category.id) ? "active" : ""}
                onClick={() => setCareFilters((current) => {
                  const next = new Set(current);
                  if (next.has(category.id)) next.delete(category.id);
                  else next.add(category.id);
                  return next;
                })}
                aria-pressed={careFilters.has(category.id)}
              >
                <Icon size={13} />
                <span>{category.label}</span>
                <b>{count}</b>
              </button>
            );
          })}
        </div>
      )}
      {testMode && <div className="demo-chip">Manual route testing</div>}
      {testMode && (
        <section className="demo-controls">
          <strong>Route tester</strong>
          <button
            className={placementMode ? "placing" : ""}
            onClick={() => {
              setOriginPlacementMode(false);
              setPlacementMode((v) => !v);
            }}
          >
            <Plus size={16} />
            {placementMode ? "Tap map…" : "Place dog"}
          </button>
          <button
            className={originPlacementMode ? "placing" : ""}
            onClick={() => {
              setPlacementMode(false);
              setOriginPlacementMode((v) => !v);
            }}
          >
            <Crosshair size={16} />
            {originPlacementMode ? "Tap start…" : "Set start"}
          </button>
          <label>
            <span>Safe route</span>
            <input
              type="checkbox"
              checked={safeRouting}
              onChange={(e) => {
                setSafeRouting(e.target.checked);
                renderer.current?.clear();
                setNavigation(null);
                setNotice(
                  e.target.checked
                    ? "Safety avoidance is ON. Calculate a route."
                    : "Safety avoidance is OFF. The default Google route will be shown.",
                );
              }}
            />
            <i />
          </label>
          <button
            className="clear-dogs"
            disabled={!manualSightings.length}
            onClick={() => {
              setManualSightings([]);
              renderer.current?.clear();
              setNavigation(null);
            }}
          >
            Clear placed
          </button>
        </section>
      )}

      {navigation && navigationActive && (
        <section className="turn-banner">
          <Navigation size={30} />
          <div>
            <small>Next</small>
            <strong
              dangerouslySetInnerHTML={{ __html: navigation.firstStep }}
            />
            <span>
              {navigation.distance} remaining · {navigation.duration}
            </span>
          </div>
        </section>
      )}
      {navigation && (
        <section
          className={stepsOpen ? "navigation-card expanded" : "navigation-card"}
        >
          <button
            className="card-close"
            onClick={() => {
              renderer.current?.clear();
              setNavigation(null);
              setNavigationActive(false);
              setStepsOpen(false);
            }}
          >
            <X size={18} />
          </button>
          <div className="nav-summary">
            <div className="nav-eta">{navigation.duration}</div>
            <div className="nav-details">
              <strong>{navigation.destination}</strong>
              <span>
                {navigation.distance} ·{" "}
                {navigation.risk === 0
                  ? "No active hotspots on route"
                  : `${navigation.risk} risk points on ${navigation.safetyEnabled ? "safest" : "default"} route`}
              </span>
              {navigation.avoidedRisk > 0 && (
                <em>
                  Shield avoided {navigation.avoidedRisk} danger-risk points
                </em>
              )}
              <small
                dangerouslySetInnerHTML={{ __html: navigation.firstStep }}
              />
            </div>
          </div>
          <div className="nav-controls">
            <a
              className="google-maps-start"
              href={navigation.googleMapsUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="Start this route in Google Maps"
            >
              <Navigation size={18} />
              <span>Start in Google Maps</span>
            </a>
            <button onClick={() => setStepsOpen((v) => !v)}>
              {stepsOpen ? "Hide steps" : "Preview steps"}
            </button>
          </div>
          {stepsOpen && (
            <ol className="step-list">
              {navigation.steps.map((step, i) => (
                <li key={i}>
                  <span>{i + 1}</span>
                  <div>
                    <p dangerouslySetInnerHTML={{ __html: step.instruction }} />
                    <small>
                      {step.distance} · {step.duration}
                    </small>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      <nav
        className={
          navigation ? "bottom-actions route-active" : "bottom-actions"
        }
      >
        <button className="navigate-button" onClick={() => { setServiceRouteTarget(null); setRouteOpen(true); }}>
          <Navigation size={22} fill="currentColor" />
          Navigate safely
        </button>
        <button className="safety-button" onClick={() => setSafetyOpen(true)}>
          <HeartPulse size={22} />
          <span>Safety</span>
        </button>
        <button
          className="report-button"
          onClick={() => (user || demoMode ? setReportOpen(true) : login())}
        >
          <Plus size={25} />
          <span>Report</span>
        </button>
      </nav>

      {notice && (
        <StatusNotice message={notice} close={() => setNotice("")} />
      )}
      {routeOpen && mapsFailed && <Suspense fallback={null}><FallbackRouteSheet location={location} close={() => setRouteOpen(false)} compareSample={demoMode ? openSampleRoutes : undefined} /></Suspense>}
      {routeOpen && !mapsFailed && (
        <RouteSheet
          map={map.current}
          renderer={renderer.current}
          sightings={activeRisk}
          currentLocation={location}
          locate={locate}
          close={() => { setRouteOpen(false); setServiceRouteTarget(null); }}
          setNotice={setNotice}
          setNavigation={setNavigation}
          safeRouting={safeRouting}
          demoMode={demoMode}
          presetDestination={serviceRouteTarget}
          compareSample={openSampleRoutes}
          onRouteReady={(fn) => {
            reroute.current = fn;
          }}
        />
      )}
      {reportOpen && (user || demoMode) && (
        <ReportSheet
          presentation={demoMode}
          testMode={testMode}
          initialLocation={location}
          locate={locate}
          close={() => {
            setReportOpen(false);
            setReportSample(false);
          }}
          onStatus={setNotice}
          sampleOnOpen={reportSample}
          onDemoCase={showDemoCase}
        />
      )}
      {demoMode && sampleRoutesOpen && <SampleRoutes close={() => {
        setSampleRoutesOpen(false);
        requestAnimationFrame(() => sampleRouteTrigger.current?.focus({ preventScroll: true }));
      }} />}
      {demoMode && receiptOpen && demoCase && (
        <DemoCaseReceipt item={demoCase} onChange={updateDemoCase} close={closeReceipt} reset={resetDemoCase} />
      )}
      {safetyOpen && (
        <SafetySheet location={location} demo={demoMode} close={() => setSafetyOpen(false)} />
      )}
      {selected && (
        <HotspotCard hotspot={selected} close={() => setSelected(null)} />
      )}
      {selectedCare && (
        <CarePlaceCard
          place={selectedCare}
          close={() => setSelectedCare(null)}
          route={() => {
            setServiceRouteTarget({ label: selectedCare.name, lat: selectedCare.lat, lng: selectedCare.lng });
            setSelectedCare(null);
            setRouteOpen(true);
          }}
        />
      )}
    </main>
  );
}

function AuthorityPortal({
  user,
  profile,
  login,
}: {
  user: User | null;
  profile: UserProfile | null;
  login: () => Promise<void>;
}) {
  const [context, setContext] = useState<{
    platformAdmin: boolean;
    memberships: Array<{ organizationId: string; role: string; mfaRequired?: boolean }>;
    mfaEnrolled: boolean;
    mfaSatisfied: boolean;
  } | null>(null);
  const [organizationId, setOrganizationId] = useState("");
  const [tab, setTab] = useState<
    "overview" | "reviews" | "actions" | "team" | "settings" | "operations"
  >("overview");
  const [reviews, setReviews] = useState<any[]>([]),
    [actions, setActions] = useState<any[]>([]),
    [members, setMembers] = useState<any[]>([]);
  const [selectedReport, setSelectedReport] = useState<Sighting | null>(null),
    [notice, setNotice] = useState("");
  const [acceptingInvite, setAcceptingInvite] = useState(false);
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(location.search),
      organizationId = params.get("org"),
      inviteId = params.get("invite"),
      token = params.get("token");
    if (!organizationId || !inviteId || !token) return;
    setAcceptingInvite(true);
    void httpsCallable(
      functions,
      "acceptAuthorityInvite",
    )({ organizationId, inviteId, token })
      .then(async () => {
        await user.getIdToken(true);
        history.replaceState({}, "", location.pathname);
        location.reload();
      })
      .catch(() => {
        setNotice(
          "This invitation is invalid, expired, or belongs to a different Google account.",
        );
        setAcceptingInvite(false);
      });
  }, [user]);
  useEffect(() => {
    if (!user) {
      setContext(null);
      return;
    }
    void httpsCallable(
      functions,
      "getAuthorityContext",
    )({})
      .then((r) => {
        const next = r.data as typeof context;
        setContext(next);
        if (next?.memberships[0])
          setOrganizationId(next.memberships[0].organizationId);
      })
      .catch(() => setNotice("Authority access could not be loaded."));
  }, [user]);
  useEffect(() => {
    if (!organizationId || !context || ((context.platformAdmin || context.memberships.some(member => member.mfaRequired !== false)) && !context.mfaSatisfied)) return;
    const stops = [
      onSnapshot(
        query(
          collection(db, "reviewCases"),
          where("organizationId", "==", organizationId),
        ),
        (s) =>
          setReviews(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      ),
      onSnapshot(
        query(
          collection(db, "authorityActions"),
          where("organizationId", "==", organizationId),
        ),
        (s) => setActions(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      ),
      onSnapshot(
        collection(db, "organizations", organizationId, "members"),
        (s) => setMembers(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      ),
    ];
    return () => stops.forEach((stop) => stop());
  }, [organizationId, context]);
  async function openReview(reportId: string) {
    try {
      const snap = await getDoc(doc(db, "reports", reportId));
      if (snap.exists()) {
        setSelectedReport({ id: snap.id, ...snap.data() } as Sighting);
        return;
      }
    } catch {
      // ignore
    }
    setNotice("Report evidence could not be loaded.");
  }
  if (!user)
    return (
      <main className="authority-login">
        <div className="authority-login-card">
          <div className="brand-mark" title="Pawlytics">
            <PawLogo size={22} color="white" />
          </div>
          <h1>Pawlytics Authority</h1>
          <p>Invited Pawlytics authority and project staff only.</p>
          <button onClick={() => void login()}>
            Sign in with invited account
          </button>
          <a href="/app">Return to citizen map</a>
        </div>
      </main>
    );
  if (!context || acceptingInvite)
    return (
      <main className="authority-login">
        <div className="authority-spinner" />
        <p>
          {acceptingInvite
            ? "Accepting secure invitation…"
            : "Checking authority access…"}
        </p>
      </main>
    );
  if (!context.platformAdmin && !context.memberships.length)
    return (
      <main className="authority-login">
        <div className="authority-login-card">
          <ShieldCheck size={38} />
          <h1>Authority access restricted</h1>
          <p>
            Your citizen account is active, but it has not been invited to a
            verified organization.
          </p>
          <a href="/app">Return to citizen map</a>
          <button className="quiet" onClick={() => signOut(auth)}>
            Sign out
          </button>
        </div>
      </main>
    );
  if ((context.platformAdmin || context.memberships.some(member => member.mfaRequired !== false)) && (!context.mfaEnrolled || !context.mfaSatisfied)) return <AuthorityMfa user={user} enrolled={context.mfaEnrolled} />;
  const openReviews = reviews.filter((r) => r.status === "open").length,
    pendingActions = actions.filter(
      (a) => !["completed", "cancelled"].includes(a.status),
    ).length;
  return (
    <main className="authority-shell">
      <aside>
        <a className="authority-brand" href="/app">
          <div className="brand-mark" style={{ width: 32, height: 32 }}>
            <PawLogo size={18} color="white" />
          </div>
          <div>
            <strong>Pawlytics</strong>
            <small>Authority Control Room</small>
          </div>
        </a>
        <nav>
          {(
            [
              ["overview", "Overview"],
              ["reviews", `Review queue (${openReviews})`],
              ["actions", "Field actions"],
              ["operations", "Ward & ABC / ARV"],
              ["team", "People & access"],
              ["settings", "Policy settings"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              className={tab === id ? "active" : ""}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <footer>
          <strong>{profile?.displayName || user.displayName}</strong>
          <small>
            {context.memberships.find(
              (m) => m.organizationId === organizationId,
            )?.role || "platform administrator"}
          </small>
          <button onClick={() => signOut(auth)}>
            <LogOut size={15} />
            Sign out
          </button>
        </footer>
      </aside>
      <section className="authority-main">
        <header>
          <div>
            <h1>
              {tab === "overview"
                ? "Operations overview"
                : tab === "reviews"
                  ? "Verification queue"
                  : tab === "actions"
                    ? "Field actions"
                    : tab === "team"
                      ? "People and access"
                      : tab === "operations" ? "Ward & ABC / ARV" : "Policy settings"}
            </h1>
            <p>Audited, jurisdiction-scoped safety operations</p>
          </div>
          {context.memberships.length > 1 && (
            <select
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
            >
              {context.memberships.map((m) => (
                <option key={m.organizationId} value={m.organizationId}>
                  {m.organizationId}
                </option>
              ))}
            </select>
          )}
        </header>
        {notice && (
          <StatusNotice
            message={notice}
            close={() => setNotice("")}
            inline
          />
        )}
        {tab === "operations" && <AuthorityOperations organizationId={organizationId} role={context.platformAdmin ? "platform_admin" : context.memberships.find(member => member.organizationId === organizationId)?.role || "analyst"} />}
        {tab === "overview" && (
          <div className="authority-overview">
            <div className="authority-kpis">
              <article>
                <strong>{openReviews}</strong>
                <span>Awaiting review</span>
              </article>
              <article>
                <strong>
                  {reviews.filter((r) => r.priority === "high").length}
                </strong>
                <span>High priority</span>
              </article>
              <article>
                <strong>{pendingActions}</strong>
                <span>Actions open</span>
              </article>
              <article>
                <strong>
                  {members.filter((m) => m.status === "active").length}
                </strong>
                <span>Active staff</span>
              </article>
            </div>
            <section className="authority-card">
              <h2>Operational priorities</h2>
              {reviews.slice(0, 5).map((r) => (
                <button
                  className="priority-row"
                  key={r.id}
                  onClick={() => {
                    setTab("reviews");
                    void openReview(r.reportId);
                  }}
                >
                  <span className={`priority-dot ${r.priority}`} />
                  <div>
                    <strong>{r.priority} priority report</strong>
                    <small>{r.reasonCodes?.join(" · ")}</small>
                  </div>
                  <span>{r.status}</span>
                </button>
              ))}
              {!reviews.length && (
                <p>No reports currently assigned to this organization.</p>
              )}
            </section>
          </div>
        )}
        {tab === "reviews" && (
          <section className="authority-card review-list">
            <div className="card-heading">
              <h2>Reports requiring a decision</h2>
              <span>{openReviews} open</span>
            </div>
            {reviews.map((r) => (
              <button key={r.id} onClick={() => void openReview(r.reportId)}>
                <span className={`priority-dot ${r.priority}`} />
                <div>
                  <strong>Report {r.reportId.slice(0, 8)}</strong>
                  <small>
                    {r.reasonCodes?.join(" · ") || "Automated review"}
                  </small>
                </div>
                <span>{r.status}</span>
              </button>
            ))}
            {!reviews.length && <p>Queue is clear.</p>}
          </section>
        )}
        {tab === "actions" && (
          <ActionsPanel
            organizationId={organizationId}
            actions={actions}
            onStatus={setNotice}
          />
        )}{" "}
        {tab === "team" && (
          <TeamPanel
            organizationId={organizationId}
            members={members}
            onStatus={setNotice}
          />
        )}{" "}
        {tab === "settings" && (
          <AuthoritySettings
            organizationId={organizationId}
            onStatus={setNotice}
          />
        )}
      </section>
      {selectedReport && (
        <ReviewPanel
          organizationId={organizationId}
          report={selectedReport}
          close={() => setSelectedReport(null)}
          onStatus={setNotice}
        />
      )}
    </main>
  );
}

function ReviewPanel({
  organizationId,
  report,
  close,
  onStatus,
}: {
  organizationId: string;
  report: Sighting;
  close: () => void;
  onStatus: (v: string) => void;
}) {
  const [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false);
  const [wardId, setWardId] = useState(report.wardId || report.jurisdictionId || "");
  const [publishImage, setPublishImage] = useState(
    Boolean(report.sharePublicImage && report.privacySafeForPublic),
  );
  const [evidenceUrl, setEvidenceUrl] = useState(""),
    [evidenceError, setEvidenceError] = useState("");
  useEffect(() => {
    let active = true;
    void httpsCallable(
      functions,
      "getReportEvidenceUrl",
    )({ organizationId, reportId: report.id })
      .then((result) => {
        if (active) setEvidenceUrl((result.data as { url: string }).url);
      })
      .catch(() => {
        if (active) {
          if (report.imageUrl) {
            setEvidenceUrl(report.imageUrl);
          } else {
            setEvidenceError("Evidence image could not be loaded.");
          }
        }
      });
    return () => {
      active = false;
    };
  }, [organizationId, report.id, report.imageUrl]);
  async function decide(decision: "confirmed" | "rejected" | "duplicate") {
    if (reason.trim().length < 5)
      return onStatus("Add a clear decision reason.");
    setBusy(true);
    try {
      await httpsCallable(
        functions,
        "reviewReport",
      )({
        organizationId,
        reportId: report.id,
        decision,
        reason,
        wardId,
        publishImage: decision === "confirmed" && publishImage,
      });
      onStatus(`Report ${decision}.`);
      close();
    } catch {
      onStatus("Decision failed or your role is not permitted.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="authority-drawer">
      <button className="drawer-close" onClick={close}>
        <X />
      </button>
      <span className={`risk-label ${report.severity}`}>
        {report.verificationStatus}
      </span>
      <h2>Review report {report.id.slice(0, 8)}</h2>
      <div className="review-evidence">
        {evidenceUrl ? (
          <img src={evidenceUrl} alt="Original report evidence" />
        ) : (
          <div>{evidenceError || "Loading original evidence…"}</div>
        )}
      </div>
      <p>{report.description}</p>
      <dl>
        <div>
          <dt>AI summary</dt>
          <dd>{report.aiSummary || "Unavailable"}</dd>
        </div>
        <div>
          <dt>AI reason</dt>
          <dd>{report.aiReason || "Unavailable"}</dd>
        </div>
        <div>
          <dt>AI confidence</dt>
          <dd>
            {report.aiConfidence
              ? `${Math.round(report.aiConfidence * 100)}%`
              : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt>Detected dogs</dt>
          <dd>{report.dogCount ?? "Unavailable"}</dd>
        </div>
        <div>
          <dt>Reported / detected severity</dt>
          <dd>
            {report.severity} / {report.observedSeverity || "unavailable"}
          </dd>
        </div>
        <div>
          <dt>Detected behaviour</dt>
          <dd>{report.observedBehavior || "Unavailable"}</dd>
        </div>
        <div>
          <dt>Location evidence</dt>
          <dd>
            {report.locationEvidence || "Pending"}
            {report.photoDistanceMetres != null
              ? ` · ${Math.round(report.photoDistanceMetres)} m from report`
              : ""}
          </dd>
        </div>
        <div>
          <dt>Time evidence</dt>
          <dd>
            {report.timeEvidence || "Pending"}
            {report.photoCapturedAt
              ? ` · ${formatSightingTime(report.photoCapturedAt, report.sightingTimezone)}`
              : ""}
          </dd>
        </div>
        <div>
          <dt>Source / manipulation check</dt>
          <dd>
            {report.photoSource || "unknown"} · metadata: location{" "}
            {(
              report.metadataLocationSource ||
              report.metadataSource ||
              "none"
            ).replace(/_/g, " ")}
            {" · "}time{" "}
            {(report.metadataTimeSource || "none").replace(/_/g, " ")} ·{" "}
            {report.metadataMake || report.metadataModel
              ? `${report.metadataMake || ""} ${report.metadataModel || ""}`.trim()
              : "device unknown"}{" "}
            ·{" "}
            {report.manipulationLikely
              ? "possible manipulation"
              : "no manipulation detected"}
          </dd>
        </div>
        <div>
          <dt>Public image consent / AI privacy check</dt>
          <dd>
            {report.sharePublicImage ? "user consented" : "private only"} ·{" "}
            {report.privacySafeForPublic
              ? "AI found no obvious identifying detail"
              : "AI privacy check not passed"}
          </dd>
        </div>
        <div>
          <dt>Coordinates</dt>
          <dd>
            {report.lat.toFixed(5)}, {report.lng.toFixed(5)}
          </dd>
        </div>
        <div>
          <dt>Reward</dt>
          <dd>{report.rewardStatus || "ineligible"}</dd>
        </div>
        <div>
          <dt>Pipeline decision</dt>
          <dd>
            {report.decisionSource?.replace(/_/g, " ") ||
              report.processingStatus ||
              "pending"}
            {report.evidenceQuality
              ? ` · ${report.evidenceQuality} evidence`
              : ""}
            {report.aiModel ? ` · ${report.aiModel}` : ""}
          </dd>
        </div>
      </dl>
      <label>
        Ward / jurisdiction
        <input value={wardId} maxLength={80} onChange={e => setWardId(e.target.value)} placeholder="Assign a ward for risk analytics" />
      </label>
      <label>
        Mandatory decision reason
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Explain evidence and decision…"
        />
      </label>
      <label className="consent-row">
        <input
          type="checkbox"
          checked={publishImage}
          disabled={!report.sharePublicImage}
          onChange={(event) => setPublishImage(event.target.checked)}
        />
        <span>
          <strong>Publish sanitized carousel thumbnail</strong>
          <small>
            Available only when the reporter consented. Confirm there are no
            identifiable people, plates, or private documents.
          </small>
        </span>
      </label>
      <div className="review-actions">
        <button disabled={busy} onClick={() => void decide("confirmed")}>
          Confirm
        </button>
        <button disabled={busy} onClick={() => void decide("rejected")}>
          Reject
        </button>
        <button disabled={busy} onClick={() => void decide("duplicate")}>
          Duplicate
        </button>
      </div>
    </div>
  );
}

function ActionsPanel({
  organizationId,
  actions,
  onStatus,
}: {
  organizationId: string;
  actions: any[];
  onStatus: (v: string) => void;
}) {
  const [type, setType] = useState("field_inspection"),
    [note, setNote] = useState("");
  async function create() {
    try {
      await httpsCallable(
        functions,
        "transitionAuthorityAction",
      )({ organizationId, actionType: type, status: "pending", note });
      setNote("");
      onStatus("Field action recorded.");
    } catch {
      onStatus("Your role cannot create this action.");
    }
  }
  async function transition(actionId: string, status: string) {
    try {
      await httpsCallable(
        functions,
        "transitionAuthorityAction",
      )({
        organizationId,
        actionId,
        status,
        note: `Status changed to ${status}`,
      });
      onStatus("Action updated.");
    } catch {
      onStatus("Action update failed.");
    }
  }
  return (
    <section className="authority-card">
      <div className="action-create">
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="field_inspection">Field inspection</option>
          <option value="waste_issue">Waste/feeding issue</option>
          <option value="abc_referral">ABC referral</option>
          <option value="vaccination_referral">Vaccination referral</option>
          <option value="public_advisory">Public advisory</option>
        </select>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Action details and location"
        />
        <button onClick={() => void create()}>Create action</button>
      </div>
      <div className="action-list">
        {actions.map((a) => (
          <article key={a.id}>
            <div>
              <strong>{String(a.actionType).replace(/_/g, " ")}</strong>
              <p>{a.note}</p>
              <small>{a.status}</small>
            </div>
            {!["completed", "cancelled"].includes(a.status) && (
              <div>
                <button onClick={() => void transition(a.id, "in_progress")}>
                  Start
                </button>
                <button onClick={() => void transition(a.id, "completed")}>
                  Complete
                </button>
              </div>
            )}
          </article>
        ))}
        {!actions.length && <p>No actions recorded.</p>}
      </div>
    </section>
  );
}

function TeamPanel({
  organizationId,
  members,
  onStatus,
}: {
  organizationId: string;
  members: any[];
  onStatus: (v: string) => void;
}) {
  const [email, setEmail] = useState(""),
    [role, setRole] = useState("field_officer"),
    [invite, setInvite] = useState("");
  async function send() {
    try {
      const r = await httpsCallable(
        functions,
        "inviteAuthorityMember",
      )({ organizationId, email, role, jurisdictionIds: [] });
      const data = r.data as { inviteId: string; inviteToken: string };
      const url = `${location.origin}/authority?org=${organizationId}&invite=${data.inviteId}&token=${encodeURIComponent(data.inviteToken)}`;
      setInvite(url);
      await navigator.clipboard.writeText(url);
      onStatus("Secure invitation link copied. It expires in seven days.");
    } catch {
      onStatus("Invitation failed or your role is not permitted.");
    }
  }
  return (
    <section className="authority-card">
      <div className="action-create">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Official email address"
        />
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="moderator">Moderator</option>
          <option value="dispatcher">Dispatcher</option>
          <option value="field_officer">Field officer</option>
          <option value="analyst">Analyst</option>
          <option value="org_admin">Organization admin</option>
        </select>
        <button onClick={() => void send()}>Invite staff</button>
      </div>
      {invite && (
        <p className="invite-result">
          Invitation copied. Share it only with the intended staff member.
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th>Member</th>
            <th>Role</th>
            <th>Status</th>
            <th>MFA</th>
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.id}>
              <td>{m.email || m.id}</td>
              <td>{m.role}</td>
              <td>{m.status}</td>
              <td>{m.mfaRequired ? "Required" : "Not enabled"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function AuthoritySettings({
  organizationId,
  onStatus,
}: {
  organizationId: string;
  onStatus: (v: string) => void;
}) {
  const [riskRadiusMetres, setRadius] = useState(250),
    [provisionalHours, setHours] = useState(2),
    [alertRadiusKm, setAlert] = useState(1.5),
    [reason, setReason] = useState("");
  async function propose() {
    try {
      const r = await httpsCallable(
        functions,
        "proposeOrganizationConfig",
      )({
        organizationId,
        values: { riskRadiusMetres, provisionalHours, alertRadiusKm },
        reason,
      });
      onStatus(
        `Configuration proposed: ${(r.data as any).configVersionId}. A different admin must approve it.`,
      );
    } catch {
      onStatus(
        "Configuration proposal failed. Check limits, reason, and role.",
      );
    }
  }
  return (
    <section className="authority-card settings-form">
      <p>
        Safety-critical settings are bounded, versioned, audited, and require a
        second administrator.
      </p>
      <label>
        Route risk radius <output>{riskRadiusMetres} m</output>
        <input
          type="range"
          min="150"
          max="500"
          value={riskRadiusMetres}
          onChange={(e) => setRadius(Number(e.target.value))}
        />
      </label>
      <label>
        Provisional lifetime <output>{provisionalHours} hours</output>
        <input
          type="range"
          min="0.5"
          max="6"
          step="0.5"
          value={provisionalHours}
          onChange={(e) => setHours(Number(e.target.value))}
        />
      </label>
      <label>
        Citizen alert radius <output>{alertRadiusKm} km</output>
        <input
          type="range"
          min="0.25"
          max="5"
          step="0.25"
          value={alertRadiusKm}
          onChange={(e) => setAlert(Number(e.target.value))}
        />
      </label>
      <label>
        Change justification
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why is this safer for this jurisdiction?"
        />
      </label>
      <button onClick={() => void propose()}>Propose versioned change</button>
    </section>
  );
}

function OnboardingSheet({
  user,
  onStatus,
}: {
  user: User;
  close: () => void;
  onStatus: (v: string) => void;
}) {
  const [displayName, setDisplayName] = useState(user.displayName || "");
  const [language, setLanguage] = useState("en");
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [communityVisible, setCommunityVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  async function finish(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await httpsCallable(
        functions,
        "completeOnboarding",
      )({
        displayName,
        language,
        adult,
        acceptedTerms: terms,
        communityVisible,
        leaderboardVisible: false,
      });
      onStatus("Welcome to Pawlytics. Your private profile is ready.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Onboarding failed.";
      onStatus(message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="scrim onboarding-scrim">
      <section className="sheet onboarding-sheet">
        <div className="onboarding-mark">P</div>
        <h2>Build safer streets together</h2>
        <p className="onboarding-lead">
          Create a private-by-default citizen profile. Reporting and community
          participation are for adults at launch.
        </p>
        <form onSubmit={finish}>
          <label className="field-label">Display name</label>
          <input
            className="profile-input"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={80}
            required
          />
          <label className="field-label">Language</label>
          <select
            className="profile-input"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="mr">मराठी</option>
            <option value="fr">Français</option>
          </select>
          <label className="consent-row">
            <input
              type="checkbox"
              checked={communityVisible}
              onChange={(e) => setCommunityVisible(e.target.checked)}
            />
            <span>
              <strong>Community profile</strong>
              <small>
                Optional. Show only your pseudonym, badges, and impact totals.
              </small>
            </span>
          </label>
          <label className="consent-row">
            <input
              type="checkbox"
              checked={adult}
              onChange={(e) => setAdult(e.target.checked)}
              required
            />
            <span>
              <strong>I am 18 or older</strong>
              <small>
                Maps and safety guidance remain available without contributing.
              </small>
            </span>
          </label>
          <label className="consent-row">
            <input
              type="checkbox"
              checked={terms}
              onChange={(e) => setTerms(e.target.checked)}
              required
            />
            <span>
              <strong>I accept the Terms and Privacy Notice</strong>
              <small>
                Originals and precise locations stay private. A metadata-free
                thumbnail is shared only when you choose that on a report.
              </small>
            </span>
          </label>
          <button
            className="submit-report"
            disabled={saving || !adult || !terms}
          >
            {saving ? "Creating profile…" : "Continue to Pawlytics"}
          </button>
        </form>
      </section>
    </div>
  );
}

function AccountSheet({
  user,
  profile,
  close,
  onStatus,
}: {
  user: User;
  profile: UserProfile;
  close: () => void;
  onStatus: (v: string) => void;
}) {
  const [phone, setPhone] = useState("+91 ");
  const [verificationId, setVerificationId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const phoneVerifier = useRef<RecaptchaVerifier | null>(null);
  const [communityVisible, setCommunityVisible] = useState(
    profile.communityVisible,
  );
  const [leaderboardVisible, setLeaderboardVisible] = useState(
    profile.leaderboardVisible,
  );
  useEffect(() => () => phoneVerifier.current?.clear(), []);
  async function sendCode() {
    setBusy(true);
    try {
      await authReady;
      auth.languageCode = profile.language || navigator.language;
      phoneVerifier.current?.clear();
      const verifier = new RecaptchaVerifier(auth, "phone-recaptcha", {
        size: "normal",
        "expired-callback": () =>
          onStatus("Phone verification expired. Complete the check again."),
      });
      phoneVerifier.current = verifier;
      const id = await new PhoneAuthProvider(auth).verifyPhoneNumber(
        phone.replace(/\s/g, ""),
        verifier,
      );
      setVerificationId(id);
      onStatus("Verification code sent.");
    } catch (error) {
      console.error("phone-code", error);
      const code =
        typeof error === "object" && error && "code" in error
          ? String(error.code).replace("auth/", "")
          : "unknown-error";
      onStatus(
        `Could not send the code (${code}). Use an India or Canada number in full international format.`,
      );
    } finally {
      setBusy(false);
    }
  }
  async function verifyPhone() {
    setBusy(true);
    try {
      await linkWithCredential(
        user,
        PhoneAuthProvider.credential(verificationId, code),
      );
      await user.getIdToken(true);
      await httpsCallable(functions, "bootstrapUser")({});
      onStatus("Phone verified. Points and streaks are now eligible.");
    } catch {
      onStatus(
        "That code could not be verified or the phone is linked to another account.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function savePrivacy(
    nextCommunity = communityVisible,
    nextLeaderboard = leaderboardVisible,
  ) {
    setCommunityVisible(nextCommunity);
    setLeaderboardVisible(nextLeaderboard);
    try {
      await httpsCallable(
        functions,
        "updateUserSettings",
      )({
        language: profile.language,
        communityVisible: nextCommunity,
        leaderboardVisible: nextLeaderboard,
        pushEnabled: false,
      });
      onStatus("Privacy settings saved.");
    } catch {
      onStatus("Settings could not be saved.");
    }
  }
  async function share() {
    const data = {
      title: "Pawlytics impact",
      text: `I have helped confirm ${profile.confirmedReports} community dog sighting${profile.confirmedReports === 1 ? "" : "s"} with Pawlytics.`,
      url: location.origin,
    };
    if (navigator.share) await navigator.share(data);
    else {
      await navigator.clipboard.writeText(`${data.text} ${data.url}`);
      onStatus("Impact link copied.");
    }
  }
  async function exportData() {
    setBusy(true);
    try {
      const result = await httpsCallable(functions, "exportMyData")({}),
        blob = new Blob([JSON.stringify(result.data, null, 2)], {
          type: "application/json",
        }),
        url = URL.createObjectURL(blob),
        anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `pawlytics-data-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      onStatus("Your private data export was downloaded.");
    } catch {
      onStatus("Data export failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function requestDeletion() {
    if (
      !confirm(
        "Delete your Pawlytics account? Reporting will be suspended now. You have seven days to cancel before permanent deletion.",
      )
    )
      return;
    setBusy(true);
    try {
      const result = await httpsCallable(
          functions,
          "requestAccountDeletion",
        )({}),
        date = new Date(
          (result.data as { executeAfter: string }).executeAfter,
        ).toLocaleDateString();
      onStatus(
        `Deletion scheduled for ${date}. Sign in before then to cancel.`,
      );
    } catch {
      onStatus("Account deletion could not be scheduled.");
    } finally {
      setBusy(false);
    }
  }
  async function cancelDeletion() {
    setBusy(true);
    try {
      await httpsCallable(functions, "cancelAccountDeletion")({});
      onStatus("Account deletion cancelled. Contributions are active again.");
    } catch {
      onStatus("No cancellable deletion request was found.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="scrim">
      <section className="sheet account-sheet">
        <div className="sheet-handle" />
        <div className="sheet-title">
          <button onClick={close}>
            <X />
          </button>
          <div>
            <h2>Your Pawlytics account</h2>
            <p>
              @{profile.handle} · {profile.trustTier} tier
            </p>
          </div>
        </div>
        <div className="impact-grid">
          <div>
            <Trophy />
            <strong>{profile.impactPoints}</strong>
            <span>Impact points</span>
          </div>
          <div>
            <ShieldCheck />
            <strong>{profile.confirmedReports}</strong>
            <span>Confirmed</span>
          </div>
          <div>
            <span className="streak-icon">🔥</span>
            <strong>{profile.currentStreak}</strong>
            <span>Day streak</span>
          </div>
        </div>
        <section className="account-section">
          <h3>Reward eligibility</h3>
          {profile.phoneVerified ? (
            <p className="verified-line">
              <ShieldCheck size={18} />
              Phone verified · reports with original recent GPS/time can earn
              points
            </p>
          ) : (
            <>
              <p>
                Verify one phone number to reduce duplicate accounts and unlock
                points, streaks, and leaderboards.
              </p>
              <div id="phone-recaptcha" />
              <div className="phone-row">
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                  aria-label="Phone number"
                />
                {verificationId ? (
                  <>
                    <input
                      className="code-input"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      inputMode="numeric"
                      placeholder="OTP"
                    />
                    <button
                      onClick={verifyPhone}
                      disabled={busy || code.length < 6}
                    >
                      Verify
                    </button>
                  </>
                ) : (
                  <button onClick={sendCode} disabled={busy}>
                    Send OTP
                  </button>
                )}
              </div>
            </>
          )}
        </section>
        <section className="account-section">
          <h3>Privacy</h3>
          <label className="setting-row">
            <span>
              <strong>Community profile</strong>
              <small>Show pseudonym, badges, and totals</small>
            </span>
            <input
              type="checkbox"
              checked={communityVisible}
              onChange={(e) =>
                void savePrivacy(e.target.checked, leaderboardVisible)
              }
            />
          </label>
          <label className="setting-row">
            <span>
              <strong>Leaderboards</strong>
              <small>Opt in to public rankings</small>
            </span>
            <input
              type="checkbox"
              checked={leaderboardVisible}
              onChange={(e) =>
                void savePrivacy(communityVisible, e.target.checked)
              }
            />
          </label>
        </section>
        <section className="account-section">
          <h3>Your data</h3>
          <p>
            Download a copy, or schedule deletion with a seven-day recovery
            period.
          </p>
          <div className="data-actions">
            <button onClick={exportData} disabled={busy}>
              <Download />
              Export my data
            </button>
            {profile.contributionStatus === "suspended" ? (
              <button onClick={cancelDeletion} disabled={busy}>
                Cancel deletion
              </button>
            ) : (
              <button
                className="danger-action"
                onClick={requestDeletion}
                disabled={busy}
              >
                Delete account
              </button>
            )}
          </div>
        </section>
        <div className="account-actions">
          <button onClick={share}>
            <Share2 />
            Share impact
          </button>
          <a href="/authority/live">
            <Settings />
            Authority portal
          </a>
          <button className="logout-action" onClick={() => signOut(auth)}>
            <LogOut />
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}

function RouteSheet({
  map,
  renderer,
  sightings,
  currentLocation,
  locate,
  close,
  setNotice,
  setNavigation,
  safeRouting,
  demoMode,
  compareSample,
  presetDestination,
  onRouteReady,
}: {
  map?: google.maps.Map;
  renderer?: WalkingRouteRenderer;
  sightings: Sighting[];
  currentLocation: google.maps.LatLngLiteral | null;
  locate: () => Promise<google.maps.LatLngLiteral>;
  close: () => void;
  setNotice: (v: string) => void;
  setNavigation: (v: NavigationInfo) => void;
  safeRouting: boolean;
  demoMode: boolean;
  compareSample: () => void;
  presetDestination: { label: string; lat: number; lng: number } | null;
  onRouteReady: (fn: (risks: Sighting[]) => Promise<void>) => void;
}) {
  const destinationRef = useRef<HTMLInputElement>(null);
  const presetStarted = useRef(false);
  const sessionToken = useRef<google.maps.places.AutocompleteSessionToken>();
  const [routing, setRouting] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [suggestions, setSuggestions] = useState<
    google.maps.places.PlacePrediction[]
  >([]);
  useEffect(() => {
    if (searchText.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const { AutocompleteSessionToken, AutocompleteSuggestion } =
          (await google.maps.importLibrary(
            "places",
          )) as google.maps.PlacesLibrary;
        if (!sessionToken.current)
          sessionToken.current = new AutocompleteSessionToken();
        const result =
          await AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: searchText,
            sessionToken: sessionToken.current,
            origin: currentLocation || undefined,
            locationBias: map?.getBounds() || undefined,
            language: navigator.language || "en",
          });
        setSuggestions(
          result.suggestions
            .flatMap((s) => (s.placePrediction ? [s.placePrediction] : []))
            .slice(0, 6),
        );
      } catch (err) {
        console.error("Autocomplete failed", err);
        setSuggestions([]);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchText, currentLocation, map]);
  async function selectSuggestion(
    prediction: google.maps.places.PlacePrediction,
  ) {
    setSearchText(prediction.text.toString());
    setSuggestions([]);
    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ["location", "formattedAddress", "displayName"],
      });
      sessionToken.current = undefined;
      if (!place.location) throw new Error("Place has no location");
      await navigate(place.location);
    } catch {
      setNotice("Could not load that destination. Please try another result.");
    }
  }
  async function search(e: React.FormEvent) {
    e.preventDefault();
    const text = destinationRef.current?.value.trim();
    if (!text) return;
    try {
      const result = await new google.maps.Geocoder().geocode({
        address: text,
        bounds: map?.getBounds(),
      });
      if (!result.results[0]) throw new Error("No result");
      await navigate(result.results[0].geometry.location);
    } catch {
      setNotice("Destination not found. Add an area or city and try again.");
    }
  }
  async function navigate(
    destination: google.maps.LatLng | string,
    routeSightings = sightings,
  ) {
    setRouting(true);
    try {
      const origin = currentLocation || (await locate());
      const service = { route: computeWalkingRoutes };
      const result = await service.route({
        origin,
        destination,
        provideRouteAlternatives: true,
      });
      type Candidate = {
        result: WalkingRoutesResult;
        i: number;
        score: number;
        seconds: number;
      };
      const candidates: Candidate[] = result.routes.map((route, i) => ({
        result,
        i,
        score: routeRisk(route, routeSightings),
        seconds: route.legs.reduce(
          (sum, leg) => sum + (leg.duration?.value || 0),
          0,
        ),
      }));
      const baselineRisk = candidates[0].score;
      if (
        safeRouting &&
        baselineRisk > 0 &&
        destination instanceof google.maps.LatLng
      ) {
        const destinationPoint = destination.toJSON();
        const latitudeScale = Math.max(
          0.25,
          Math.cos((origin.lat * Math.PI) / 180),
        );
        const north = destinationPoint.lat - origin.lat;
        const east = (destinationPoint.lng - origin.lng) * latitudeScale;
        const length = Math.hypot(north, east) || 1;
        const dangerous = groupHotspots(
          routeSightings.filter((s) => routeRisk(result.routes[0], [s]) > 0),
        )
          .sort((a, b) => b.totalDogs - a.totalDogs)
          .map((hotspot) => ({
            ...hotspot.reports[0],
            lat: hotspot.lat,
            lng: hotspot.lng,
            severity: hotspot.severity,
          }))
          .slice(0, 3);
        const hotspotDetours = dangerous.flatMap((s) =>
          [-1, 1].map((side) => {
            const offset = (riskRadius[s.severity] * 2.2) / 111_000;
            const point = {
              lat: s.lat + side * (-east / length) * offset,
              lng: s.lng + (side * (north / length) * offset) / latitudeScale,
            };
            return service.route({
              origin,
              destination,
              provideRouteAlternatives: false,
              waypoints: [{ location: point, stopover: false }],
            });
          }),
        );
        const broadDemoDetours = demoMode
          ? [700, 1_200, 1_800].flatMap((metres) =>
              [-1, 1].map((side) => {
                const midpoint = {
                  lat: (origin.lat + destinationPoint.lat) / 2,
                  lng: (origin.lng + destinationPoint.lng) / 2,
                };
                return service.route({
                  origin,
                  destination,
                  provideRouteAlternatives: false,
                  waypoints: [
                    {
                      location: {
                        lat:
                          midpoint.lat +
                          (side * (-east / length) * metres) / 111_000,
                        lng:
                          midpoint.lng +
                          (side * (north / length) * metres) /
                            (111_000 * latitudeScale),
                      },
                      stopover: false,
                    },
                  ],
                });
              }),
            )
          : [];
        const detourRequests = [...hotspotDetours, ...broadDemoDetours];
        const detours = await Promise.allSettled(detourRequests);
        detours.forEach((response) => {
          if (response.status !== "fulfilled") return;
          response.value.routes.forEach((route, i) =>
            candidates.push({
              result: response.value,
              i,
              score: routeRisk(route, routeSightings),
              seconds: route.legs.reduce(
                (sum, leg) => sum + (leg.duration?.value || 0),
                0,
              ),
            }),
          );
        });
      }
      const chosen = safeRouting
        ? candidates.sort(
            (a, b) => a.score - b.score || a.seconds - b.seconds,
          )[0]
        : candidates[0];
      await renderer?.show(chosen.result.routes[chosen.i]);
      const leg = chosen.result.routes[chosen.i].legs[0];
      const avoidedRisk = safeRouting
        ? Math.round(Math.max(0, baselineRisk - chosen.score) * 10) / 10
        : 0;
      const selectedPath = chosen.result.routes[chosen.i].overview_path;
      const waypoints = [1, 2, 3]
        .map((part) =>
          selectedPath[
            Math.min(
              selectedPath.length - 2,
              Math.max(1, Math.floor((selectedPath.length * part) / 4)),
            )
          ].toUrlValue(6),
        )
        .join("|");
      const mapsParams = new URLSearchParams({
        api: "1",
        origin: `${origin.lat.toFixed(6)},${origin.lng.toFixed(6)}`,
        destination: leg.end_location.toUrlValue(6),
        travelmode: "walking",
        dir_action: "navigate",
        waypoints,
      });
      const googleMapsUrl = `https://www.google.com/maps/dir/?${mapsParams.toString()}`;
      setNavigation({
        duration: leg.duration?.text || "—",
        distance: leg.distance?.text || "—",
        destination: presetDestination?.label || searchText || leg.end_address,
        risk: chosen.score,
        avoidedRisk,
        safetyEnabled: safeRouting,
        googleMapsUrl,
        firstStep: leg.steps[0]?.instructions || "Follow the highlighted route",
        steps: leg.steps.map((step) => ({
          instruction: step.instructions,
          distance: step.distance?.text || "",
          duration: step.duration?.text || "",
          end: step.end_location.toJSON(),
        })),
      });
      setNotice(
        !safeRouting
          ? `Default route shown with ${chosen.score} danger-risk points — safety avoidance is OFF.`
          : avoidedRisk > 0
            ? `Safer alternative selected — avoided ${avoidedRisk} danger-risk points.`
            : chosen.score
              ? "Safest available route shown — it still passes near a reported sighting."
              : "Safer route selected. Stay alert to changing conditions.",
      );
      onRouteReady(async (risks) => navigate(destination, risks));
      map?.fitBounds(chosen.result.routes[chosen.i].bounds);
      close();
    } catch {
      setNotice(
        "Could not calculate that route. Try a more specific destination.",
      );
    } finally {
      setRouting(false);
    }
  }
  useEffect(() => {
    if (!presetDestination || presetStarted.current) return;
    presetStarted.current = true;
    setSearchText(presetDestination.label);
    void navigate(
      new google.maps.LatLng(presetDestination.lat, presetDestination.lng),
    );
    // navigate intentionally uses the current route inputs captured on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetDestination]);
  return (
    <div className="scrim">
      <section className="sheet route-sheet">
        <div className="sheet-handle" />
        <div className="sheet-title">
          <button onClick={close}>
            <ArrowLeft />
          </button>
          <div>
            <h2>Safe navigation</h2>
            <p>Routes are ranked by verified sightings</p>
          </div>
        </div>
        <form className="route-input" onSubmit={search}>
          <MapPin size={21} />
          <input
            ref={destinationRef}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            autoFocus
            placeholder="Search for a destination"
            autoComplete="off"
          />
          <button disabled={routing} aria-label="Find route">
            <Navigation size={19} />
          </button>
        </form>
        {suggestions.length > 0 && (
          <div className="suggestions">
            {suggestions.map((prediction, i) => (
              <button
                key={`${prediction.placeId}-${i}`}
                onClick={() => selectSuggestion(prediction)}
              >
                <MapPin size={18} />
                <span>{prediction.text.toString()}</span>
              </button>
            ))}
          </div>
        )}
        {demoMode && !suggestions.length && (
          <div className="demo-destinations">
            <button type="button" disabled={routing} onClick={compareSample}>Compare sample routes</button>
            <small>Walking destinations from your current position</small>
            {NCR_DEMO_DESTINATIONS.map((destination) => (
              <button
                key={destination.label}
                type="button"
                disabled={routing}
                onClick={() => {
                  setSearchText(destination.label);
                  void navigate(
                    new google.maps.LatLng(destination.lat, destination.lng),
                  );
                }}
              >
                <Navigation size={16} />
                <span>{destination.label}</span>
              </button>
            ))}
          </div>
        )}
        {routing && <div className="progress">Finding the safest route…</div>}
        <div className="route-note">
          <ShieldCheck />
          <div>
            <strong>Community-aware routing</strong>
            <p>
              Pawlytics compares available walking routes and reduces exposure
              to active dog hotspots.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

interface ClientPhotoMetadata {
  latitude?: number;
  longitude?: number;
  capturedAt?: string;
  make?: string;
  model?: string;
  orientation?: number;
  originalPreserved: boolean;
  platform: string;
}
async function readClientPhotoMetadata(
  file: File,
): Promise<ClientPhotoMetadata> {
  const platform = /iPhone|iPad|iPod/i.test(navigator.userAgent)
      ? "ios"
      : /Android/i.test(navigator.userAgent)
        ? "android"
        : "web",
    base = { originalPreserved: file.size < 10_000_000, platform };
  try {
    const exifr = await import("exifr"),
      [gps, full, orientation] = await Promise.all([
        exifr.gps(file),
        exifr.parse(file, {
          gps: true,
          exif: true,
          tiff: true,
          xmp: true,
          reviveValues: true,
        }),
        exifr.orientation(file),
      ]),
      appleCoordinates = String(
        full?.GPSCoordinates ||
          full?.location ||
          full?.Location ||
          full?.["com.apple.quicktime.location.ISO6709"] ||
          "",
      ).match(/^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/),
      captured =
        full?.DateTimeOriginal || full?.CreateDate || full?.DateCreated,
      latitude = Number(
        gps?.latitude ??
          full?.latitude ??
          (appleCoordinates ? appleCoordinates[1] : undefined),
      ),
      longitude = Number(
        gps?.longitude ??
          full?.longitude ??
          (appleCoordinates ? appleCoordinates[2] : undefined),
      ),
      date =
        captured instanceof Date ? captured : new Date(String(captured || ""));
    return {
      ...base,
      latitude: Number.isFinite(latitude) ? latitude : undefined,
      longitude: Number.isFinite(longitude) ? longitude : undefined,
      capturedAt: Number.isFinite(date.getTime())
        ? date.toISOString()
        : undefined,
      make: String(full?.Make || "").slice(0, 80) || undefined,
      model: String(full?.Model || "").slice(0, 80) || undefined,
      orientation: Number.isFinite(Number(orientation))
        ? Number(orientation)
        : undefined,
    };
  } catch {
    return base;
  }
}

async function optimizePhoto(file: File): Promise<File> {
  // Preserve original EXIF location/time whenever it fits the upload limit.
  if (file.size < 10_000_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (v) => (v ? resolve(v) : reject(new Error("Photo compression failed"))),
        "image/jpeg",
        0.82,
      ),
    );
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } catch {
    return file;
  }
}

function ReportSheet({
  presentation = false,
  testMode,
  initialLocation,
  locate,
  close,
  onStatus,
  sampleOnOpen = false,
  onDemoCase,
}: {
  presentation?: boolean;
  testMode: boolean;
  initialLocation: google.maps.LatLngLiteral | null;
  locate: () => Promise<google.maps.LatLngLiteral>;
  close: () => void;
  onStatus: (v: string) => void;
  sampleOnOpen?: boolean;
  /** Saves the new sample case; returns false if it could not be saved. */
  onDemoCase?: (item: DemoCase) => boolean;
}) {
  const startWithSample = presentation && sampleOnOpen;
  const [sample, setSample] = useState(startWithSample);
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("sighting");
  const [observedAt, setObservedAt] = useState(() => startWithSample ? sampleObservedAtInput() : new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0,16));
  const speech = useRef<{ stop: () => void } | null>(null);
  useEffect(() => () => { speech.current?.stop(); }, []);
  const [severity, setSeverity] = useState<Severity>("medium");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoSource, setPhotoSource] = useState<"camera" | "library">(
    "library",
  );
  const [sharePublicImage, setSharePublicImage] = useState(false);
  const [preview, setPreview] = useState("");
  const [listening, setListening] = useState(false);
  const [speechLanguage, setSpeechLanguage] = useState(
    navigator.language.startsWith("fr")
      ? "fr-CA"
      : navigator.language.startsWith("mr") ? "mr-IN" : navigator.language.startsWith("hi")
        ? "hi-IN"
        : "en-CA",
  );
  const [saving, setSaving] = useState(false);
  const [stage, setStage] = useState("");
  const [stageNumber, setStageNumber] = useState(0);
  const uploadSteps = [
    "Report created",
    "Image uploaded",
    "Metadata parsed",
    "AI analysis",
    "Decision",
  ];
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  function attachSamplePhoto() {
    void fetch(SAMPLE_INCIDENT.imagePath).then(response => { if (!response.ok) throw new Error(); return response.blob(); }).then(blob => {
      const file = new File([blob], "presentation-sample.webp", {type: "image/webp"}); setPhoto(file); setPreview(URL.createObjectURL(file));
    }).catch(() => onStatus("Sample photo is unavailable. Choose a local photo."));
  }
  // Fictional sample only. The observation time is set when the scenario loads so the
  // seven-day validation passes on any day.
  /** Switches the form to the fictional sample incident (presentation mode only). */
  function loadSample() {
    speech.current?.stop();
    setSample(true);
    setObservedAt(sampleObservedAtInput());
  }
  function dictate() {
    const SpeechRecognition =
      (
        window as unknown as {
          SpeechRecognition?: new () => any;
          webkitSpeechRecognition?: new () => any;
        }
      ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any })
        .webkitSpeechRecognition;
    if (!SpeechRecognition)
      return onStatus("Speech-to-text is not supported in this browser.");
    if (listening) { speech.current?.stop(); return; }
    const recognition = new SpeechRecognition();
    speech.current = recognition;
    const prefix = description.trim();
    recognition.lang = speechLanguage;
    recognition.interimResults = true;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      onStatus(
        "Voice input stopped. Check microphone permission and try again.",
      );
    };
    recognition.onresult = (e: any) =>
      setDescription(
        [prefix, Array.from(e.results).map((r: any) => r[0].transcript).join(" ")].filter(Boolean).join(" ").slice(0, 500),
      );
    recognition.start();
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (presentation && sample) {
      if (onDemoCase?.(createDemoCase(new Date(observedAt)))) close();
      return;
    }
    if (!photo)
      return onStatus(
        "Please add a current photo so AI can verify the report.",
      );
    if (description.trim().length < 10)
      return onStatus("Please describe what you saw in a little more detail.");
    const observationTime = new Date(observedAt).getTime();
    if (!Number.isFinite(observationTime) || observationTime > Date.now() + 5 * 60_000 || observationTime < Date.now() - 7 * 86_400_000)
      return onStatus("Choose an observation time within the last seven days.");
    if (presentation) {
      try {
        sessionStorage.setItem("pawlytics:presentation-report", JSON.stringify({description: description.trim(),category,severity,observedAt:new Date(observationTime).toISOString(),lat:28.4589,lng:77.4947,photoName:photo.name,mode:"presentation-only"}));
        close(); onStatus("Demo draft saved in this tab only. No photo was uploaded, report submitted or AI verification performed.");
      } catch { onStatus("Browser storage is unavailable. The demo draft could not be saved."); }
      return;
    }
    setSaving(true);
    let currentStage = "Getting precise location…";
    try {
      setStage(currentStage);
      const position = initialLocation || (await locate());
      currentStage = "Creating secure report…";
      setStage(currentStage);
      const idempotencyKey = crypto.randomUUID();
      const session = await httpsCallable(
        functions,
        "createReportSession",
      )({
        ...position,
        description: description.trim(),
        severity,
        category,
        observedAt: new Date(observationTime).toISOString(),
        photoSource,
        sharePublicImage,
        testMode,
        idempotencyKey,
      });
      const { reportId } = session.data as {
        reportId: string;
      };
      setStageNumber(1);
      currentStage = "Preparing photo…";
      setStage(currentStage);
      const clientMetadata = await readClientPhotoMetadata(photo);
      const preparedPhoto = await optimizePhoto(photo);
      if (preparedPhoto.size > 10 * 1024 * 1024)
        throw new Error("PHOTO_TOO_LARGE");
      currentStage = "Uploading and securely storing image…";
      setStage(currentStage);
      const imageBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("PHOTO_READ_FAILED"));
        reader.onload = () =>
          resolve(String(reader.result).split(",")[1] || "");
        reader.readAsDataURL(preparedPhoto);
      });
      await httpsCallable(
        functions,
        "uploadReportEvidence",
      )({
        reportId,
        imageBase64,
        contentType: preparedPhoto.type,
        clientMetadata,
      });
      setStageNumber(2);
      currentStage = "Image uploaded. Parsing GPS, time and file metadata…";
      setStage(currentStage);
      const metadataResult = await httpsCallable(
          functions,
          "prepareReportVerification",
        )({ reportId }),
        metadata = metadataResult.data as {
          hasGps: boolean;
          hasCaptureTime: boolean;
        };
      setStageNumber(3);
      currentStage = `Metadata parsed (${metadata.hasGps ? "photo GPS found" : "current app location retained"}, ${metadata.hasCaptureTime ? "capture time found" : "submission time retained"}). AI verification is queued…`;
      setStage(currentStage);
      await new Promise((resolve) => window.setTimeout(resolve, 650));
      close();
      onStatus(
        "Image and metadata are confirmed. AI is running in the background; open the bell for live progress and the decision.",
      );
    } catch (err) {
      console.error(err);
      const code =
        typeof err === "object" && err && "code" in err ? String(err.code) : "";
      const message = err instanceof Error ? err.message : "";
      onStatus(
        message === "PHOTO_TOO_LARGE"
          ? "That photo is too large. Choose a smaller image."
          : code.includes("unauthenticated")
            ? "Your session expired. Sign in again and retry."
            : code.includes("permission-denied") ||
                code.includes("unauthorized")
              ? "Upload permission was denied. Sign out, sign in, and retry."
              : `Submission stopped during “${currentStage}”. ${code || message || "Please retry."}`,
      );
    } finally {
      setSaving(false);
      setStage("");
    }
  }
  return (
    <div className="scrim">
      <section className="sheet report-sheet">
        <div className="sheet-handle" />
        <div className="sheet-title">
          <button onClick={close} aria-label={sample ? "Close sample report" : "Close report"}>
            <X />
          </button>
          <div>
            <h2>{sample ? "Report a sample incident" : "Report a dog sighting"}</h2>
            <p>{presentation ? (sample ? DEMO_CASE_LABEL : "Presentation draft · no server submission") : "Your report will be checked by AI"}</p>
          </div>
        </div>
        <form onSubmit={submit}>
          {sample ? <div className="sample-preview">
            <img src={SAMPLE_INCIDENT.imagePath} alt="Sample dog sighting" />
            <strong>{SAMPLE_INCIDENT.categoryLabel}</strong>
            <p>{SAMPLE_INCIDENT.description}</p>
            <small>{SAMPLE_INCIDENT.locationLabel} · {new Date(observedAt).toLocaleTimeString([], {hour:"numeric", minute:"2-digit"})}</small>
          </div> : <>
          {presentation && <div className="presentation-note">Sample NCR location and local draft only. Your photo stays in this browser and is not uploaded.</div>}
          {presentation && <button type="button" className="demo-sample-photo" onClick={loadSample}>Try sample incident</button>}
          <label className="field-label">Category<select aria-label="Report category" value={category} onChange={e => setCategory(e.target.value)}><option value="sighting">Dog sighting</option><option value="aggression">Chasing / aggression</option><option value="bite">Bite incident</option><option value="injured">Injured animal</option><option value="welfare">Animal welfare</option></select></label>
          <label className="field-label">Observed at<input aria-label="Observation time" type="datetime-local" required value={observedAt} onChange={e => setObservedAt(e.target.value)} /></label>
          {saving && (
            <div className="report-progress" role="status" aria-live="polite">
              <div className="verification-orbit">
                <ShieldCheck size={25} />
                <i />
              </div>
              <strong>{stage}</strong>
              <span>Every checkmark below is confirmed by the server.</span>
              <ol>
                {uploadSteps.map((label, index) => (
                  <li
                    key={label}
                    className={
                      index < stageNumber
                        ? "done"
                        : index === stageNumber
                          ? "active"
                          : ""
                    }
                  >
                    <i>{index < stageNumber ? "✓" : index + 1}</i>
                    <small>{label}</small>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <div className="voice-heading">
            <label className="field-label">What is happening?</label>
            <select
              value={speechLanguage}
              onChange={(e) => { speech.current?.stop(); setSpeechLanguage(e.target.value); }}
              aria-label="Voice language"
            >
              <option value="en-CA">English (Canada)</option>
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">हिन्दी</option>
              <option value="mr-IN">मराठी</option>
              <option value="fr-CA">Français</option>
            </select>
          </div>
          <div className="textarea-wrap">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Example: Three street dogs are barking and chasing cyclists near the gate…"
              maxLength={500}
            />
            <button
              type="button"
              className={listening ? "mic active" : "mic"}
              onClick={dictate}
              aria-label={`Dictate report in ${speechLanguage}`}
            >
              <Mic size={20} />
            </button>
          </div>
          <label className="field-label">How risky does it feel?</label>
          <div className="severity-picker">
            {(["low", "medium", "high"] as Severity[]).map((v) => (
              <button
                type="button"
                key={v}
                className={severity === v ? `selected ${v}` : ""}
                onClick={() => setSeverity(v)}
              >
                {v === "low" ? "Calm" : v === "medium" ? "Alert" : "Danger"}
              </button>
            ))}
          </div>
          <div className={preview ? "photo-picker has-photo" : "photo-picker"}>
            {preview ? (
              <img src={preview} />
            ) : (
              <>
                <Camera size={30} />
                <strong>Add a current photo</strong>
                <span>Original GPS metadata helps verify the location</span>
              </>
            )}
          </div>
          <div className="photo-actions">
            <label>
              <Camera size={18} />
              Take photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setPhotoSource("camera");
                    setPhoto(f);
                    setPreview(URL.createObjectURL(f));
                  }
                }}
              />
            </label>
            <label>
              <Plus size={18} />
              Photo library
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setPhotoSource("library");
                    setPhoto(f);
                    setPreview(URL.createObjectURL(f));
                  }
                }}
              />
            </label>
          </div>
          {presentation && <button type="button" className="demo-sample-photo" onClick={attachSamplePhoto}>Use sample photo</button>}
          {photo && (
            <p className="photo-evidence">
              {photoSource === "camera"
                ? "Live camera capture: current app GPS will be used."
                : "Library photo: embedded Apple/EXIF GPS will be checked when available."}
            </p>
          )}
          <label className="consent-row report-image-consent">
            <input
              type="checkbox"
              checked={sharePublicImage}
              onChange={(event) => setSharePublicImage(event.target.checked)}
            />
            <span>
              <strong>Show this sighting photo on the map</strong>
              <small>
                If accepted and privacy-safe, Pawlytics publishes a resized copy
                with GPS and device metadata removed. The original stays
                private.
              </small>
            </span>
          </label>
          <div className="location-confirm">
            <MapPin />
            <div>
              <strong>{presentation ? "Sample NCR location" : initialLocation ? "Current location ready" : "Location permission requested on submit"}</strong>
              <span>Location and time help prevent false reports</span>
            </div>
          </div>
          </>}
          <button className="submit-report" disabled={saving}>
            {saving ? stage : presentation ? (sample ? "Submit sample incident" : "Save demo draft") : "Submit for verification"}
          </button>
        </form>
      </section>
    </div>
  );
}

function CarePlaceCard({
  place,
  close,
  route,
}: {
  place: CarePlace;
  close: () => void;
  route: () => void;
}) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const photo = place.photos[photoIndex];
  return (
    <section className="sighting-card care-place-card">
      <button className="card-close" onClick={close} aria-label="Close care details"><X size={17} /></button>
      {photo ? (
        <div className="care-photo">
          <img src={photo.url} alt={place.name} />
          <small>Photo: {photo.attribution}</small>
          {place.photos.length > 1 && (
            <div className="care-photo-dots">
              {place.photos.map((_, index) => (
                <button key={index} className={index === photoIndex ? "active" : ""} onClick={() => setPhotoIndex(index)} aria-label={`Show photo ${index + 1}`} />
              ))}
            </div>
          )}
        </div>
      ) : <div className="care-photo-empty"><Hospital size={28} /></div>}
      <div className="care-place-info">
        <span>{CARE_CATEGORIES.find((category) => category.id === place.category)?.label}</span>
        <h3>{place.name}</h3>
        <p>{place.address}</p>
        {place.rating && <small>★ {place.rating.toFixed(1)}{place.ratingCount ? ` · ${place.ratingCount} Google ratings` : ""}</small>}
        <div className="care-place-actions">
          {(place.internationalPhone || place.phone) && (
            <a
              className="care-call"
              href={`tel:${(place.internationalPhone || place.phone || "").replace(/[^\d+]/g, "")}`}
              aria-label={`Call ${place.name} at ${place.phone || place.internationalPhone}`}
            >
              <Phone size={15} /> Call {place.phone || place.internationalPhone}
            </a>
          )}
          <button onClick={route}><ShieldCheck size={15} /> Route safely</button>
          <a href={place.googleMapsUri} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Google Maps</a>
        </div>
      </div>
    </section>
  );
}

function HotspotCard({
  hotspot,
  close,
}: {
  hotspot: Hotspot;
  close: () => void;
}) {
  const [reportIndex, setReportIndex] = useState(0);
  const reports = useMemo(
    () =>
      [...hotspot.reports].sort((a, b) => {
        const aHasPhoto = Boolean(a.thumbnailUrl || a.imageUrl);
        const bHasPhoto = Boolean(b.thumbnailUrl || b.imageUrl);
        if (aHasPhoto !== bHasPhoto) return aHasPhoto ? -1 : 1;
        return (
          sightingDate(b.createdAt).getTime() -
          sightingDate(a.createdAt).getTime()
        );
      }),
    [hotspot.reports],
  );
  const report = reports[reportIndex] || reports[0];
  const photoUrl = report.thumbnailUrl || report.imageUrl;
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [report.id, photoUrl]);
  const ageMinutes = Math.max(
    0,
    Math.round((Date.now() - sightingDate(report.createdAt).getTime()) / 60000),
  );
  const age =
    ageMinutes < 60
      ? `${ageMinutes} min ago`
      : `${Math.round(ageMinutes / 60)} hr ago`;
  return (
    <section className="sighting-card hotspot-card">
      <button className="card-close" onClick={close}>
        <X size={18} />
      </button>
      <header>
        <span className={`risk-label ${hotspot.severity}`}>
          <AlertTriangle size={14} />
          {hotspot.totalDogs >= 5 ? "Red zone" : "Yellow zone"}
        </span>
        <h3>{hotspot.totalDogs} dogs reported within 250 m</h3>
        <p>
          {hotspot.reports.length} verified report
          {hotspot.reports.length === 1 ? "" : "s"} · Last seen {age}
        </p>
        <div className="risk-explanation">
          <ShieldCheck size={15} />
          <span>
            <strong>Why this risk:</strong>{" "}
            {hotspot.totalDogs >= 5
              ? "a pack of 5+ dogs is active in this zone"
              : "recent verified dog activity is inside the route buffer"}
            . Confidence:{" "}
            {hotspot.reports.length >= 3
              ? "high"
              : hotspot.reports.length === 2
                ? "moderate"
                : "limited"}
            . Route scores use severity, dog count and age (six-hour half-life); expired reports are excluded. Reports cannot guarantee a safe route.
          </span>
        </div>
      </header>
      {reports.length > 1 && (
        <div className="report-tabs">
          {reports.map((item, i) => (
            <button
              className={i === reportIndex ? "active" : ""}
              key={item.id}
              onClick={() => setReportIndex(i)}
              aria-label={`Show report ${i + 1}${item.thumbnailUrl || item.imageUrl ? " with photo" : ""}`}
            >
              {item.thumbnailUrl || item.imageUrl ? "📷" : i + 1}
            </button>
          ))}
        </div>
      )}
      <div className="report-detail">
        {photoUrl && !imageFailed ? (
          <img
            src={photoUrl}
            alt={`Verified dog report ${reportIndex + 1} of ${reports.length}`}
            loading="eager"
            decoding="async"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="no-photo" aria-label="No public photo for this report">
            <span>🐕</span>
            <small>{imageFailed ? "Photo unavailable" : "No public photo"}</small>
          </div>
        )}
        <div>
          <strong>
            {report.dogCount || 1} dog{(report.dogCount || 1) === 1 ? "" : "s"}{" "}
            · {report.observedBehavior || report.severity}
          </strong>
          <p>{report.aiSummary || report.description}</p>
          <dl>
            <div>
              <dt>Reported</dt>
              <dd>
                {formatSightingTime(report.createdAt, report.sightingTimezone)}
              </dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>
                {report.lat.toFixed(5)}, {report.lng.toFixed(5)}
              </dd>
            </div>
            <div>
              <dt>Evidence</dt>
              <dd>
                {report.locationEvidence || "AI verified"}
                {report.aiConfidence
                  ? ` · ${Math.round(report.aiConfidence * 100)}% confidence`
                  : ""}
              </dd>
            </div>
          </dl>
          {report.testOnly && (
            <small className="test-label">Developer test report</small>
          )}
        </div>
      </div>
      <footer>
        Stay alert and give street dogs space. Conditions can change quickly.
      </footer>
    </section>
  );
}

function ReportsPanel({
  reports,
  profile,
  demo = false,
  close,
}: {
  reports: Sighting[];
  profile?: UserProfile | null;
  demo?: boolean;
  close: () => void;
}) {
  const approved = reports.filter((r) =>
    ["confirmed", "approved"].includes(r.verificationStatus),
  ).length;
  function downloadReceipt(report: Sighting) {
    const receipt = {
      reportId: report.id,
      status: report.verificationStatus,
      submittedAt: sightingDate(report.createdAt).toISOString(),
      location: { lat: report.lat, lng: report.lng },
      description: report.description,
      aiSummary: report.aiSummary,
      aiConfidence: report.aiConfidence,
      evidence: report.locationEvidence,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(receipt, null, 2)], {
        type: "application/json",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `pawlytics-${report.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }
  const pending = (status: Sighting["verificationStatus"]) =>
    ["uploading", "uploaded", "automated_review", "pending"].includes(status);
  const protecting = (status: Sighting["verificationStatus"]) =>
    ["provisional", "confirmed", "approved"].includes(status);
  const stages = ["Report", "Image", "Metadata", "AI/checks", "Decision"];
  function progress(report: Sighting) {
    if (report.verificationStatus === "expired")
      return { completed: 1, active: -1 };
    if (report.verificationStatus === "uploading")
      return { completed: 1, active: 1 };
    if (report.verificationStatus === "uploaded")
      return { completed: 2, active: 2 };
    if (report.verificationStatus === "automated_review")
      return { completed: 3, active: 3 };
    if (report.verificationStatus === "review_required")
      return { completed: 4, active: 4 };
    return { completed: 5, active: -1 };
  }
  return (
    <section className={`notification-panel reports-panel${demo ? " incentive-demo" : ""}`}>
      <header>
        <div>
          <strong>My reports</strong>
          <small>
            {reports.length} submitted · {approved} confirmed
          </small>
        </div>
        {demo && <span className="demo-data-label">DEMO PROFILE</span>}
        <button onClick={close}>
          <X size={17} />
        </button>
      </header>
      {profile && reports.some((report) => report.pointsAwarded) && (
        <div className="report-impact-summary">
          <div><Trophy /><strong>{profile.impactPoints}</strong><span>impact points</span></div>
          <div><span className="report-streak">🔥</span><strong>{profile.currentStreak}</strong><span>day streak</span></div>
          <div><ShieldCheck /><strong>{profile.confirmedReports}</strong><span>verified reports</span></div>
        </div>
      )}
      {reports.length === 0 ? (
        <p>No reports yet.</p>
      ) : (
        reports.map((r) => (
          <article key={r.id} data-report-id={r.id}>
            {r.imageUrl && <img src={r.imageUrl} alt="Report evidence" />}
            <span
              className={`status-dot ${protecting(r.verificationStatus) ? "approved" : r.verificationStatus}`}
            />
            <div>
              {r.rewardStatus === "credited" && (
                <span className="report-reward"><ShieldCheck size={11} /> VERIFIED · +{r.pointsAwarded || 0}</span>
              )}
              <strong>
                {r.verificationStatus === "provisional"
                  ? "Provisionally protecting routes"
                  : r.verificationStatus === "confirmed" ||
                      r.verificationStatus === "approved"
                    ? "Confirmed and protecting routes"
                    : r.verificationStatus === "review_required"
                      ? "Sent to a human safety reviewer"
                      : r.verificationStatus === "uploading"
                        ? "Photo upload did not finish"
                        : r.verificationStatus === "uploaded"
                          ? "Image upload confirmed"
                          : pending(r.verificationStatus)
                            ? "Verification in progress"
                            : "Not added to the map"}
              </strong>
              <p>
                {r.verificationStatus === "uploaded"
                  ? "The server has the image. GPS, capture time, device metadata, and orientation are being parsed next."
                  : r.verificationStatus === "automated_review" &&
                      r.processingStatus === "ai_queued"
                    ? "Image metadata is confirmed. AI analysis is queued; you can close Pawlytics."
                    : r.verificationStatus === "automated_review"
                      ? "AI is checking the dog, scene, time, location evidence, manipulation, and duplicates. You can close Pawlytics."
                      : r.verificationStatus === "review_required"
                        ? "Automated checks finished, but a person must make the final decision."
                        : r.verificationStatus === "uploading"
                          ? "The evidence is not queued. Submit a new report; incomplete uploads expire automatically."
                          : pending(r.verificationStatus)
                            ? "Your evidence is safely queued. You can close Pawlytics."
                            : r.aiReason || r.aiSummary || r.description}
              </p>
              <ol
                className="verification-timeline"
                aria-label="Verification progress"
              >
                {stages.map((label, index) => {
                  const state = progress(r);
                  return (
                    <li key={label}>
                      <i
                        className={
                          index < state.completed
                            ? "done"
                            : index === state.active
                              ? "active"
                              : ""
                        }
                      />
                      <small>{label}</small>
                    </li>
                  );
                })}
              </ol>
              <small>
                {formatSightingTime(r.createdAt, r.sightingTimezone)} ·{" "}
                {r.lat?.toFixed(4)}, {r.lng?.toFixed(4)}
                {r.pointsAwarded ? ` · +${r.pointsAwarded} points` : ""}
              </small>
              <div className="report-links">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MapPin size={12} />
                  Map
                </a>
                <button onClick={() => downloadReceipt(r)}>
                  <Download size={12} />
                  Receipt
                </button>
              </div>
            </div>
          </article>
        ))
      )}
    </section>
  );
}

function SafetySheet({
  location,
  demo,
  close,
}: {
  location: google.maps.LatLngLiteral | null;
  demo: boolean;
  close: () => void;
}) {
  const query = location
    ? `anti-rabies vaccine clinic near ${location.lat},${location.lng}`
    : "anti-rabies vaccine clinic near me";
  return (
    <div className="scrim">
      <section className="sheet safety-sheet">
        <div className="sheet-handle" />
        <div className="sheet-title">
          <button onClick={close}>
            <X />
          </button>
          <div>
            <h2>Dog safety & bite help</h2>
            <p>Fast guidance when every minute matters</p>
          </div>
        </div>
        <div className="emergency-card">
          <HeartPulse />
          <div>
            <strong>Bitten or scratched?</strong>
            <p>
              Wash and flush every wound with soap and running water for at
              least 15 minutes. Seek urgent medical care immediately for rabies
              post-exposure assessment—do not wait for symptoms.
            </p>
          </div>
        </div>
        <ol className="first-aid">
          <li>
            <b>1</b>
            <span>
              <strong>Wash for 15 minutes</strong>Use plenty of soap and running
              water.
            </span>
          </li>
          <li>
            <b>2</b>
            <span>
              <strong>Apply antiseptic if available</strong>Use an
              iodine-containing or similarly virucidal preparation.
            </span>
          </li>
          <li>
            <b>3</b>
            <span>
              <strong>Get medical care now</strong>A clinician must assess
              rabies vaccine and immunoglobulin needs.
            </span>
          </li>
        </ol>
        <a
          className="care-link"
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`}
          target="_blank"
          rel="noreferrer"
        >
          <MapPin />
          Find nearby rabies care in Google Maps
          <ExternalLink size={16} />
        </a>
        <BitePlan demo={demo} />
        <section className="approach-guide">
          <h3>If a dog approaches</h3>
          <p>
            Stay calm. Do not run, scream, stare directly, or make sudden
            movements. Stand sideways, keep your arms still, and slowly create
            distance. Use a bag or umbrella as a barrier if needed.
          </p>
        </section>
        <p className="medical-note">
          Emergency numbers vary by country. Call local emergency services for
          severe bleeding, injuries, or immediate danger. This guide does not
          replace professional medical care.
        </p>
        <a
          className="who-link"
          href="https://www.who.int/news-room/fact-sheets/detail/rabies"
          target="_blank"
          rel="noreferrer"
        >
          WHO rabies guidance <ExternalLink size={13} />
        </a>
      </section>
    </div>
  );
}
