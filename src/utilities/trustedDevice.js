"use client";

/**
 * Trusted device for staff two-factor login. After a verified emailed code with "remember this
 * device", the backend returns a random token; it is kept in a cookie (not localStorage, which is
 * cleared on logout) and sent with the next logins, so this browser skips the code for 30 days.
 */
const COOKIE = "bb_trusted_device";

export function getTrustedDeviceToken() {
  if (typeof document === "undefined") return "";
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${COOKIE}=`));
  return hit ? decodeURIComponent(hit.slice(COOKIE.length + 1)) : "";
}

export function saveTrustedDeviceToken(token, days = 30) {
  if (typeof document === "undefined" || !token) return;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE}=${encodeURIComponent(token)}; Max-Age=${days * 24 * 60 * 60}; Path=/; SameSite=Lax${secure}`;
}
