/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_MAPS_API_KEY: string
  readonly VITE_FIREBASE_API_KEY: string
  readonly VITE_FIREBASE_AUTH_DOMAIN: string
  readonly VITE_FIREBASE_PROJECT_ID: string
  readonly VITE_FIREBASE_STORAGE_BUCKET: string
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID: string
  readonly VITE_FIREBASE_APP_ID: string
  readonly VITE_FIREBASE_FUNCTIONS_REGION?: string
  readonly VITE_RECAPTCHA_ENTERPRISE_SITE_KEY?: string
  /** Optional public inbox shown on the landing page footer and as a fallback when the request form fails. */
  readonly VITE_CONTACT_EMAIL?: string
}
