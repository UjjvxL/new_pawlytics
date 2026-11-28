/**
 * The domain that serves Firebase Auth's sign-in helper (/__/auth/handler).
 *
 * When Firebase Hosting serves the app, sign in through the app's own domain. Browsers
 * that partition storage (Brave, Safari, Firefox) lose the sign-in state when the
 * helper lives on a different site, and Google sign-in then ends on a "missing initial
 * state" error. Every domain returned here must be an authorized redirect URI on the
 * Google OAuth client: https://<domain>/__/auth/handler.
 */
export function authDomainFor(
  hostname: string,
  projectId: string | undefined,
  configured: string | undefined,
): string | undefined {
  const hostingDomains = projectId ? [`${projectId}.web.app`, `${projectId}.firebaseapp.com`] : [];
  return hostingDomains.includes(hostname) ? hostname : configured;
}
