import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@/types/user";
import { toast } from "@/hooks/use-toast";
import { getUsers } from "@/services/userService";

export const useUserData = (setUsers: (users: User[]) => void, userId: number | null) => {
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ['users-with-stats', userId],
    queryFn: ({ signal }) => getUsers(signal),
    enabled: userId !== null,
    retry: false,
  });

  useEffect(() => {
    if (data) setUsers(data);
  }, [data, setUsers]);

  useEffect(() => {
    if (error) {
      console.error('Error fetching latest user data:', error);
      toast({
        title: "Error",
        description: "Failed to load user totals. Existing totals have been kept.",
        variant: "destructive",
      });
    }
  }, [error]);

  useEffect(() => {
    if (userId === null) return;
    const subscription = supabase
      .channel(`users-list-${userId}-${crypto.randomUUID()}`)
      .on('postgres_changes', 
        { 
          event: 'INSERT',
          schema: 'public', 
          table: 'users' 
        }, 
        () => { void refetch(); }
      )
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'users' },
        () => { void refetch(); }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(subscription);
    };
  }, [refetch, userId]);

  const refreshUsers = async () => {
    // Cancel any older in-flight response before refreshing after a mutation.
    const result = await refetch({ cancelRefetch: true, throwOnError: true });
    if (result.data) setUsers(result.data);
  };

  return { isLoading, error, refreshUsers };
};