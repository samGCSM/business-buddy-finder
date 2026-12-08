import { supabase } from "@/integrations/supabase/client";

/** Sign-ins are good for this long, then the person must sign in again. */
export const SESSION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

const USER_KEY = "currentUser";
const STARTED_KEY = "sessionStartedAt";

export const isSessionExpired = (startedAt: number | null, now: number = Date.now()): boolean =>
  startedAt === null || !Number.isFinite(startedAt) || now - startedAt > SESSION_MAX_AGE_MS;

export const markSessionStarted = () => localStorage.setItem(STARTED_KEY, String(Date.now()));

export const readSessionStart = (): number | null => {
  const raw = localStorage.getItem(STARTED_KEY);
  return raw === null ? null : Number(raw);
};

export const clearLocalSession = () => {
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(STARTED_KEY);
};

const hasStoredAuthToken = (): boolean =>
  Object.keys(localStorage).some((k) => k.startsWith("sb-") && k.endsWith("-auth-token"));

/**
 * Runs before the app renders: the remembered user is only a display cache, so drop it
 * when there is no secure sign-in behind it or the sign-in is too old.
 */
export const dropStaleLocalSession = () => {
  if (!localStorage.getItem(USER_KEY)) return;
  if (!hasStoredAuthToken() || isSessionExpired(readSessionStart())) {
    clearLocalSession();
    void supabase.auth.signOut();
  }
};
