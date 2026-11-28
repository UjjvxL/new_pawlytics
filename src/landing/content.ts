import type { LucideIcon } from "lucide-react";
import {
  Camera,
  ChartColumn,
  HeartPulse,
  Inbox,
  ListChecks,
  PawPrint,
  Radar,
  Route,
  Scale,
  ShieldCheck,
  Stethoscope,
  Syringe,
} from "lucide-react";

export type Feature = { icon: LucideIcon; title: string; text: string };

export const STORY_STEPS = [
  { id: "step-report", label: "Report" },
  { id: "step-verify", label: "Verify" },
  { id: "step-map", label: "Map" },
  { id: "step-act", label: "Act" },
] as const;

export const NAV_LINKS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#what-it-does", label: "What it does" },
  { href: "#demos", label: "Demos" },
  { href: "#trust", label: "Trust" },
  { href: "#faq", label: "FAQ" },
] as const;

export const RESIDENT_FEATURES: Feature[] = [
  {
    icon: Camera,
    title: "Report with a photo or your voice",
    text: "Pick what you saw and how many dogs, then add details by voice in English, Hindi or Marathi.",
  },
  {
    icon: Radar,
    title: "See active hotspots",
    text: "Amber and red zones show where dogs have been reported recently, and how recently.",
  },
  {
    icon: Route,
    title: "Choose a safer walking route",
    text: "Compare routes against active reports, then open the one you pick in Google Maps.",
  },
  {
    icon: Stethoscope,
    title: "Find animal care nearby",
    text: "Emergency vets, pet hospitals, vet clinics, rescue NGOs and rabies care, with call and directions links.",
  },
  {
    icon: HeartPulse,
    title: "Know what to do after a bite",
    text: "First-aid steps and the nearest anti-rabies vaccine centres.",
  },
  {
    icon: ListChecks,
    title: "Follow your reports",
    text: "See each report's status and outcome, and download a receipt.",
  },
];

export const CITY_FEATURES: Feature[] = [
  {
    icon: Inbox,
    title: "A review queue for your wards",
    text: "Each report arrives with its photo, place and time, and the checks it passed or failed.",
  },
  {
    icon: Scale,
    title: "Decisions with reasons",
    text: "Confirm, reject or mark a report as a duplicate, give a reason and assign it to a ward.",
  },
  {
    icon: ChartColumn,
    title: "Ward analytics",
    text: "See where reports are rising, ward by ward.",
  },
  {
    icon: PawPrint,
    title: "ABC records",
    text: "Follow each dog from capture through sterilisation and vaccination to release.",
  },
  {
    icon: Syringe,
    title: "Anti-rabies vaccine stock",
    text: "Record doses received, given and wasted. Recorded stock can never go below zero.",
  },
  {
    icon: ShieldCheck,
    title: "Audit trail and 2-step sign-in",
    text: "Every staff action is logged, and staff sign in with a second step.",
  },
];

export const DEMOS = [
  {
    id: "command",
    title: "Command centre",
    text: "Ward risk, the response queue, ABC coverage and bite trends for a city region, in one view.",
    tag: "Sample data",
    href: "/authority",
    cta: "Open the command centre",
    image: "/landing/command-centre.webp",
    width: 1600,
    height: 985,
    alt: "The Pawlytics command centre showing district statistics, a ward risk map and a priority response queue, marked as sample data.",
    credit: "",
  },
  {
    id: "resident",
    title: "Resident map",
    text: "Hotspots, safer routes and nearby care around Greater Noida.",
    tag: "Sample data",
    href: "/demo",
    cta: "Open the resident demo",
    image: "/landing/resident-map.webp",
    width: 780,
    height: 1688,
    alt: "The Pawlytics resident map on a phone, with amber and red hotspot zones over Greater Noida and buttons for safe navigation and reporting.",
    credit: "Map: Google",
  },
  {
    id: "camera",
    title: "Camera detection concept",
    text: "How consented public cameras could add sightings, with a person checking before anything reaches the map.",
    tag: "Concept",
    href: "/demo?cctv=1",
    cta: "Open the camera concept",
    image: "/landing/cctv-concept.webp",
    width: 1600,
    height: 838,
    alt: "A concept screen that outlines a dog in prerecorded street footage, with a checklist ending in human verification before publishing.",
    credit: "Footage: Swapnil Shiwalay, Pexels",
  },
  {
    id: "watch",
    title: "Watch companion",
    text: "Nearby risk and a one-tap safe walk on a watch-sized screen.",
    tag: "Concept",
    href: "/demo/watch",
    cta: "Open the watch demo",
    image: "/landing/watch.webp",
    width: 680,
    height: 840,
    alt: "A watch-sized screen showing low risk, two sightings within 500 metres and a button to start a safe walk.",
    credit: "",
  },
] as const;

export const PIPELINE = [
  {
    title: "Private upload",
    text: "The photo goes straight to private storage. Only the reporter and authorised reviewers can open the original.",
  },
  {
    title: "File check",
    text: "The file must really be a JPEG, PNG, WebP or HEIC image, whatever its name says.",
  },
  {
    title: "Time and place",
    text: "The time and GPS data inside the photo are compared with what the reporter entered.",
  },
  {
    title: "Duplicate check",
    text: "An exact copy of an earlier photo is caught, so the same sighting isn't counted twice.",
  },
  {
    title: "AI review",
    text: "Gemini describes the dogs, their behaviour and any signs of editing. If one model is busy, the next one answers.",
  },
  {
    title: "Decision",
    text: "Clear, low-risk reports go on the map as unconfirmed. Dangerous, uncertain or mismatched ones wait for a reviewer.",
  },
] as const;

export const SYSTEM_SPECS = [
  {
    term: "Hotspots",
    text: "Sightings within 250 m of each other group together. Five or more dogs turns a hotspot red.",
  },
  {
    term: "Route risk",
    text: "Walking routes are scored against active sightings near them. A sighting's weight halves every 6 hours.",
  },
  {
    term: "Public map privacy",
    text: "Public points are shifted slightly from the reported spot. Thumbnails appear only if the reporter allows it.",
  },
  {
    term: "Where data is stored",
    text: "The database, photo storage and server functions run in Google Cloud's Mumbai region.",
  },
  {
    term: "If Google Maps fails",
    text: "The map switches to OpenStreetMap, and care searches and directions keep working as links.",
  },
  {
    term: "Built with",
    text: "React and TypeScript, Firebase on Google Cloud, Gemini, Google Maps Platform and OpenStreetMap.",
  },
] as const;

export const COMMITMENTS = [
  {
    title: "AI flags, people decide",
    text: "The AI model is one signal among several. Dangerous or uncertain reports always wait for a human reviewer.",
  },
  {
    title: "Evidence stays private",
    text: "Original photos and exact locations are visible only to the reporter and authorised reviewers.",
  },
  {
    title: "Every decision has a reason",
    text: "Reviews, ward assignments, ABC stages and stock changes are logged with who did what, and when.",
  },
  {
    title: "Staff access is locked down",
    text: "The staff workspace needs an active organisation membership and a second sign-in step by SMS or authenticator app.",
  },
  {
    title: "Residents control their data",
    text: "Anyone can download their data or delete their account from their profile.",
  },
  {
    title: "Stored in India",
    text: "Reports and photos are stored in Google Cloud's Mumbai region.",
  },
] as const;

export const LIMITS = [
  "It doesn't dispatch emergency help. In an emergency, call 112.",
  "It doesn't promise a route is safe. A street with no hotspot may simply have no recent reports.",
  "It doesn't diagnose. After a bite, wash the wound and get medical care quickly.",
  "It doesn't treat AI as proof. A model's verdict is a moderation signal, not evidence.",
] as const;

export const FAQS = [
  {
    q: "Do residents need to install an app?",
    a: "No. Pawlytics runs in the phone's browser. People who use it often can add it to their home screen.",
  },
  {
    q: "Does Pawlytics harm dogs?",
    a: "No. It records where people and dogs need help. On the city side it supports humane work: ABC records follow each dog from capture through sterilisation and vaccination to release, and residents can find rescue NGOs for injured dogs.",
  },
  {
    q: "Who can see my photo and location?",
    a: "Your original photo and its exact location are visible only to you and authorised reviewers. The public map shows each sighting at a slightly shifted point, and shows a thumbnail only if you allow it.",
  },
  {
    q: "Is Pawlytics an emergency service?",
    a: "No. It doesn't dispatch help or contact 112. In an emergency, call 112. After a bite, wash the wound with soap and running water for at least 15 minutes and get medical care straight away.",
  },
  {
    q: "How accurate are the hotspots?",
    a: "They're as good as the reports behind them. Each report is checked before it appears, and sightings fade within hours unless a reviewer confirms them. A street without a hotspot may simply have no recent reports, so it isn't proof of safety.",
  },
  {
    q: "Which cities can use Pawlytics?",
    a: "Any city, ward or campus can be set up as an organisation. The demos show Delhi NCR with sample data. Request a walkthrough to talk about your area.",
  },
  {
    q: "What does a city need to get started?",
    a: "The list of wards you cover, the staff who will review reports (each needs a phone or an authenticator app for 2-step sign-in), and a way to tell residents, such as RWA groups, schools or posters.",
  },
] as const;

export const LAUNCH_STEPS = [
  { title: "Set up your wards", text: "We create your organisation and the wards you cover." },
  { title: "Invite your team", text: "Reviewers and field staff join with 2-step sign-in." },
  {
    title: "Tell residents",
    text: "Share the map through RWAs, schools and posters, then start reviewing reports.",
  },
] as const;

export const INQUIRY_ROLES = [
  { value: "municipal", label: "Municipal corporation or council" },
  { value: "health", label: "Veterinary or health department" },
  { value: "ngo", label: "Animal welfare NGO" },
  { value: "rwa", label: "Resident welfare association" },
  { value: "campus", label: "Campus or workplace" },
  { value: "other", label: "Other" },
] as const;
