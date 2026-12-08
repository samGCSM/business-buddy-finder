import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { clearLocalSession, isSessionExpired, readSessionStart } from "@/lib/session";

/** Keeps the remembered user in step with the real sign-in and ends sign-ins that are too old. */
const AuthSync = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        clearLocalSession();
        navigate("/login", { replace: true });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  useEffect(() => {
    if (pathname === "/login") return;
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (!data.session) {
        clearLocalSession();
        navigate("/login", { replace: true });
      } else if (isSessionExpired(readSessionStart())) {
        void supabase.auth.signOut();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, navigate]);

  return null;
};

export default AuthSync;
