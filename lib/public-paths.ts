/**
 * Paths a signed-out visitor may open. Everything else needs an account.
 * Browsers fetch the manifest without cookies, so it has to be public too.
 */
export function isPublicPath(pathname: string): boolean {
  return pathname === "/login" || pathname === "/manifest.webmanifest" || pathname.startsWith("/auth/");
}
