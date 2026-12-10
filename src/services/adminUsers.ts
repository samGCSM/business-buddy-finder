import { supabase } from "@/integrations/supabase/client";

type AdminUsersRequest =
  | { action: "create"; email: string; password: string; full_name?: string }
  | { action: "set_password"; user_id: number; password: string }
  | { action: "update"; user_id: number; type?: string; supervisor_id?: number | null; full_name?: string; salesforce_user_id?: string | null }
  | { action: "delete"; user_id: number; reassign_to_id: number | null };

/** Calls the admin-users backend function and throws its message when it refuses. */
export const adminUsers = async <T = { ok: true }>(body: AdminUsersRequest): Promise<T> => {
  const { data, error } = await supabase.functions.invoke("admin-users", { body });
  if (error) {
    let message = "Request failed";
    try {
      const parsed = await (error as any).context?.json?.();
      if (parsed?.error) message = parsed.error;
    } catch {
      // keep the generic message
    }
    throw new Error(message);
  }
  return data as T;
};
