export interface UserStats {
  id: number;
  total_prospects: number;
  searches_last_30_days: number;
  total_saved_searches: number;
}

export interface User {
  id: number;
  email: string;
  type: string;
  lastLogin: string;
  totalSearches: number;
  savedSearches: number;
  stats?: UserStats;
  supervisor_id?: number;
  full_name?: string;
  /** Salesforce User ID used as Lead Owner when this person's prospects are sent to Salesforce. */
  salesforce_user_id?: string | null;
}