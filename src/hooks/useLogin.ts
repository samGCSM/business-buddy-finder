import { useState } from "react";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { clearLocalSession, markSessionStarted } from "@/lib/session";

export const useLogin = (onLogin: (isLoggedIn: boolean, userType: 'admin' | 'user') => void) => {
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (email: string, password: string) => {
    setIsLoading(true);

    try {
      const { data: auth, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (authError || !auth.user) throw authError ?? new Error('Invalid credentials');

      const { data: userRecord, error: userError } = await supabase
        .from('users')
        .select('*')
        .eq('auth_user_id', auth.user.id)
        .single();

      if (userError || !userRecord) {
        await supabase.auth.signOut();
        throw userError ?? new Error('No user record');
      }

      // Display cache only: the database decides what this person may see.
      localStorage.setItem('currentUser', JSON.stringify(userRecord));
      markSessionStarted();

      const userType = userRecord.type === 'admin' ? 'admin' : 'user';
      onLogin(true, userType);

      const { error: updateError } = await supabase
        .from('users')
        .update({ lastLogin: new Date().toISOString() })
        .eq('id', userRecord.id);

      if (updateError) {
        console.error('Error updating last login:', updateError);
      }

      toast({
        title: "Success",
        description: `Logged in successfully${userType === 'admin' ? ' as admin' : ''}`,
      });
    } catch (error) {
      console.error('Login error');
      clearLocalSession();
      toast({
        title: "Error",
        description: "Invalid credentials",
        variant: "destructive",
      });
      onLogin(false, 'user'); // Reset login state on error
    } finally {
      setIsLoading(false);
    }
  };

  return { handleLogin, isLoading };
};
