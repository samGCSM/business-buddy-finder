import { supabase } from "@/integrations/supabase/client";
import { User, UserStats } from "@/types/user";

export const getCurrentUser = async (): Promise<User | null> => {
  console.log("Getting current user from service");
  
  // First try to get from localStorage
  const storedUser = localStorage.getItem('currentUser');
  console.log("Getting current user from localStorage");
  
  if (storedUser) {
    return JSON.parse(storedUser);
  }
  
  return null;
};

export const getUsers = async (
  signal?: AbortSignal,
  client: Pick<typeof supabase, 'from'> = supabase,
): Promise<User[]> => {
  console.log('Getting users from service');
  let usersQuery = client
    .from('users')
    .select('id, email, type, full_name, lastLogin, totalSearches, savedSearches, supervisor_id, role, created_at, salesforce_user_id');
  if (signal) usersQuery = usersQuery.abortSignal(signal);
  const { data, error } = await usersQuery;
  if (error) {
    console.error('Error fetching users:', error);
    throw error;
  }

  let statsQuery = client
    .from('user_stats')
    .select('id, total_prospects, searches_last_30_days, total_saved_searches');
  if (signal) statsQuery = statsQuery.abortSignal(signal);
  const { data: stats, error: statsError } = await statsQuery;
  if (statsError) throw statsError;
  if (signal?.aborted) throw new DOMException('Users refresh cancelled', 'AbortError');

  const statsById = new Map((stats || []).map(stat => [Number(stat.id), stat]));
  return (data || []).map(user => {
    const stat = statsById.get(Number(user.id));
    // A missing result is not proof that this person has no prospects.
    if (!stat) throw new Error('User statistics are unavailable. Please try again.');
    const userStats: UserStats = {
      id: user.id,
      total_prospects: Number(stat.total_prospects) || 0,
      searches_last_30_days: Number(stat.searches_last_30_days) || 0,
      total_saved_searches: Number(stat.total_saved_searches) || 0,
    };
    return { ...user, stats: userStats, savedSearches: userStats.total_saved_searches };
  });
};

export const setCurrentUser = async (user: User | null) => {
  console.log('Setting current user:', user);
  if (user) {
    localStorage.setItem('currentUser', JSON.stringify(user));
  } else {
    localStorage.removeItem('currentUser');
  }
};

export const fetchUserFromSupabase = async (email: string): Promise<User | null> => {
  const { data, error } = await supabase
    .from('users')
    .select('id, email, type, full_name, lastLogin, totalSearches, savedSearches, supervisor_id, role, created_at, salesforce_user_id')
    .eq('email', email)
    .single();

  if (error) {
    console.error("Error fetching user from Supabase:", error);
    return null;
  }

  return data;
};