-- ===== Identity helpers (decided from the signed-in session, never from client input) =====
CREATE OR REPLACE FUNCTION public.current_user_id()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id::integer FROM public.users WHERE auth_user_id = auth.uid() LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.users WHERE auth_user_id = auth.uid() LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.current_user_region()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT region FROM public.users WHERE auth_user_id = auth.uid() LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.users WHERE auth_user_id = auth.uid() AND (type = 'admin' OR role = 'admin'))
$$;

CREATE OR REPLACE FUNCTION public.is_app_manager()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.users WHERE auth_user_id = auth.uid()
                 AND (type IN ('admin','supervisor') OR role IN ('admin','supervisor','manager')))
$$;

CREATE OR REPLACE FUNCTION public.can_access_user(_target bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users me
    WHERE me.auth_user_id = auth.uid()
      AND (me.id = _target
           OR me.type = 'admin' OR me.role = 'admin'
           OR EXISTS (SELECT 1 FROM public.users t WHERE t.id = _target AND t.supervisor_id = me.id))
  )
$$;

-- ===== Remove every "let everyone through" rule =====
DROP POLICY IF EXISTS "accounts all" ON public.accounts;
DROP POLICY IF EXISTS "call_notes all" ON public.call_notes;
DROP POLICY IF EXISTS "call_tasks all" ON public.call_tasks;
DROP POLICY IF EXISTS "import_batches all" ON public.import_batches;
DROP POLICY IF EXISTS "Users can view their own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can manage their own prospects" ON public.prospects;
DROP POLICY IF EXISTS "Enable all operations for saved searches" ON public.saved_searches;
DROP POLICY IF EXISTS "Enable read access for users to their territories" ON public.territories;
DROP POLICY IF EXISTS "Enable insert access for users to their territories" ON public.territories;
DROP POLICY IF EXISTS "Enable update access for users to their territories" ON public.territories;
DROP POLICY IF EXISTS "Enable all operations for tracking data" ON public.user_insights_tracking;
DROP POLICY IF EXISTS "Enable all operations for users table" ON public.users;
DROP POLICY IF EXISTS "Users can manage prospect files" ON storage.objects;

-- ===== Plain-text passwords are no longer used =====
ALTER TABLE public.users DROP COLUMN IF EXISTS password;

-- ===== Grants: nothing for visitors who are not signed in =====
REVOKE ALL ON public.accounts, public.call_notes, public.call_tasks, public.import_batches, public.notifications,
  public.prospects, public.saved_searches, public.territories, public.user_insights_tracking, public.users,
  public.ai_insights, public.user_stats FROM anon;
REVOKE ALL ON public.users FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.accounts, public.call_notes, public.call_tasks, public.import_batches,
  public.notifications, public.prospects, public.saved_searches, public.user_insights_tracking TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.territories TO authenticated;
GRANT SELECT ON public.user_stats TO authenticated;
GRANT SELECT ON public.users TO authenticated;
GRANT UPDATE (full_name, "lastLogin", "totalSearches", "savedSearches") ON public.users TO authenticated;
GRANT ALL ON public.accounts, public.call_notes, public.call_tasks, public.import_batches, public.notifications,
  public.prospects, public.saved_searches, public.territories, public.user_insights_tracking, public.users TO service_role;

-- ===== New rules =====
CREATE POLICY "Staff can see the staff list" ON public.users FOR SELECT TO authenticated
  USING (public.current_user_id() IS NOT NULL);
CREATE POLICY "People can edit their own details" ON public.users FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid()) WITH CHECK (auth_user_id = auth.uid());

CREATE POLICY "Own, team or admin prospects" ON public.prospects FOR ALL TO authenticated
  USING (public.can_access_user(user_id)) WITH CHECK (public.can_access_user(user_id));

CREATE POLICY "Own, team or admin saved searches" ON public.saved_searches FOR ALL TO authenticated
  USING (public.can_access_user(user_id)) WITH CHECK (public.can_access_user(user_id));

CREATE POLICY "Own, team or admin tracking" ON public.user_insights_tracking FOR ALL TO authenticated
  USING (public.can_access_user(user_id)) WITH CHECK (public.can_access_user(user_id));

CREATE POLICY "Own, team or admin notifications" ON public.notifications FOR ALL TO authenticated
  USING (public.can_access_user(user_id)) WITH CHECK (public.can_access_user(user_id));

CREATE POLICY "Read own, team or admin areas" ON public.territories FOR SELECT TO authenticated
  USING (public.can_access_user(user_id));
CREATE POLICY "Add own, team or admin areas" ON public.territories FOR INSERT TO authenticated
  WITH CHECK (public.can_access_user(user_id));
CREATE POLICY "Edit own, team or admin areas" ON public.territories FOR UPDATE TO authenticated
  USING (public.can_access_user(user_id)) WITH CHECK (public.can_access_user(user_id));

CREATE POLICY "Assigned salesperson or manager accounts" ON public.accounts FOR ALL TO authenticated
  USING (public.is_app_manager() OR assigned_salesperson_id = public.current_user_id())
  WITH CHECK (public.is_app_manager() OR assigned_salesperson_id = public.current_user_id());

CREATE POLICY "Assigned salesperson or manager call tasks" ON public.call_tasks FOR ALL TO authenticated
  USING (public.is_app_manager() OR assigned_salesperson_id = public.current_user_id())
  WITH CHECK (public.is_app_manager() OR assigned_salesperson_id = public.current_user_id());

CREATE POLICY "Read call notes on own accounts" ON public.call_notes FOR SELECT TO authenticated
  USING (public.is_app_manager() OR salesperson_id = public.current_user_id()
         OR EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = call_notes.account_id
                    AND a.assigned_salesperson_id = public.current_user_id()));
CREATE POLICY "Write own call notes" ON public.call_notes FOR INSERT TO authenticated
  WITH CHECK (public.is_app_manager() OR salesperson_id = public.current_user_id());
CREATE POLICY "Edit own call notes" ON public.call_notes FOR UPDATE TO authenticated
  USING (public.is_app_manager() OR salesperson_id = public.current_user_id())
  WITH CHECK (public.is_app_manager() OR salesperson_id = public.current_user_id());
CREATE POLICY "Delete own call notes" ON public.call_notes FOR DELETE TO authenticated
  USING (public.is_app_manager() OR salesperson_id = public.current_user_id());

CREATE POLICY "Managers handle import history" ON public.import_batches FOR ALL TO authenticated
  USING (public.is_app_manager()) WITH CHECK (public.is_app_manager());

-- ===== Prospect files =====
CREATE POLICY "Staff can read prospect files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'prospect-files' AND public.current_user_id() IS NOT NULL);
CREATE POLICY "Staff can upload their own prospect files" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'prospect-files' AND owner_id = (SELECT auth.uid()::text) AND public.current_user_id() IS NOT NULL);
CREATE POLICY "Uploader can replace prospect files" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'prospect-files' AND owner_id = (SELECT auth.uid()::text))
  WITH CHECK (bucket_id = 'prospect-files' AND owner_id = (SELECT auth.uid()::text));
CREATE POLICY "Uploader can delete prospect files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'prospect-files' AND owner_id = (SELECT auth.uid()::text));

-- ===== Functions that used to trust what the browser told them =====
CREATE OR REPLACE FUNCTION public.get_dashboard_metrics(p_user_id integer, p_user_type text, p_supervisor_id integer DEFAULT NULL::integer)
RETURNS TABLE(total_prospects bigint, new_prospects bigint, emails_sent bigint, face_to_face bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_me integer := public.current_user_id();
  v_type text;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;
  SELECT CASE WHEN u.type = 'admin' OR u.role = 'admin' THEN 'admin' ELSE u.type END INTO v_type
  FROM users u WHERE u.id = v_me;

  RETURN QUERY
  WITH filtered_prospects AS (
    SELECT p.*
    FROM prospects p
    WHERE
      CASE
        WHEN v_type = 'admin' THEN true
        WHEN v_type = 'supervisor' THEN
          p.user_id = v_me OR p.user_id IN (SELECT u.id FROM users u WHERE u.supervisor_id = v_me)
        ELSE p.user_id = v_me
      END
  ),
  activity_counts AS (
    SELECT
      COUNT(*) FILTER (
        WHERE act->>'type' = 'Email'
        AND (act->>'timestamp')::timestamptz >= NOW() - INTERVAL '7 days'
      ) AS email_count,
      COUNT(*) FILTER (
        WHERE LOWER(act->>'type') = 'face to face'
        AND (act->>'timestamp')::timestamptz >= NOW() - INTERVAL '7 days'
      ) AS ftf_count
    FROM filtered_prospects fp,
    LATERAL unnest(fp.activity_log) AS act
  )
  SELECT
    (SELECT COUNT(*)::BIGINT FROM filtered_prospects),
    (SELECT COUNT(*)::BIGINT FROM filtered_prospects WHERE created_at > NOW() - INTERVAL '30 days'),
    COALESCE((SELECT email_count FROM activity_counts), 0)::BIGINT,
    COALESCE((SELECT ftf_count FROM activity_counts), 0)::BIGINT;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_calls_dashboard(p_user_id bigint, p_week_start date)
RETURNS TABLE(this_week_calls bigint, overdue_calls bigint, follow_ups_due bigint, completed_this_week bigint, not_called_yet bigint, rolled_over bigint, sold_this_week bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF NOT public.can_access_user(p_user_id) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  RETURN QUERY
  SELECT
    (SELECT count(*) FROM call_tasks WHERE assigned_salesperson_id = p_user_id AND week_start_date = p_week_start),
    (SELECT count(*) FROM call_tasks WHERE assigned_salesperson_id = p_user_id AND week_start_date < p_week_start AND status IN ('not_called','no_answer','left_voicemail')),
    (SELECT count(DISTINCT n.account_id) FROM call_notes n JOIN accounts a ON a.id=n.account_id
       WHERE a.assigned_salesperson_id = p_user_id AND n.next_follow_up_date >= p_week_start AND n.next_follow_up_date < p_week_start + INTERVAL '7 days'),
    (SELECT count(*) FROM call_tasks WHERE assigned_salesperson_id = p_user_id AND week_start_date = p_week_start AND status IN ('called','sold','do_not_call','bad_number')),
    (SELECT count(*) FROM call_tasks WHERE assigned_salesperson_id = p_user_id AND week_start_date = p_week_start AND status = 'not_called'),
    (SELECT count(*) FROM call_tasks WHERE assigned_salesperson_id = p_user_id AND week_start_date = p_week_start AND rollover_count > 0),
    (SELECT count(*) FROM call_tasks WHERE assigned_salesperson_id = p_user_id AND week_start_date = p_week_start AND status = 'sold');
END; $function$;

CREATE OR REPLACE FUNCTION public.roll_over_and_seed_week(p_salesperson_id bigint, p_week_start date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF NOT public.can_access_user(p_salesperson_id) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  UPDATE public.call_tasks ct
    SET week_start_date = p_week_start,
        rollover_count = ct.rollover_count + 1,
        updated_at = now()
  WHERE ct.assigned_salesperson_id = p_salesperson_id
    AND ct.week_start_date < p_week_start
    AND ct.status IN ('not_called','no_answer','left_voicemail')
    AND NOT EXISTS (
      SELECT 1 FROM public.call_tasks ct2
      WHERE ct2.account_id = ct.account_id AND ct2.week_start_date = p_week_start
    );

  INSERT INTO public.call_tasks (account_id, assigned_salesperson_id, territory, week_start_date, status, priority)
  SELECT DISTINCT a.id, a.assigned_salesperson_id, a.territory, p_week_start, 'not_called', COALESCE(a.priority,'normal')
  FROM public.call_notes n
  JOIN public.accounts a ON a.id = n.account_id
  WHERE a.assigned_salesperson_id = p_salesperson_id
    AND n.next_follow_up_date >= p_week_start
    AND n.next_follow_up_date < p_week_start + INTERVAL '7 days'
  ON CONFLICT (account_id, week_start_date) DO NOTHING;

  INSERT INTO public.call_tasks (account_id, assigned_salesperson_id, territory, week_start_date, status, priority)
  SELECT a.id, a.assigned_salesperson_id, a.territory, p_week_start, 'not_called', COALESCE(a.priority,'normal')
  FROM public.accounts a
  WHERE a.assigned_salesperson_id = p_salesperson_id
    AND a.active = true
    AND NOT EXISTS (
      SELECT 1 FROM public.call_tasks ct WHERE ct.account_id = a.id
    )
  ON CONFLICT (account_id, week_start_date) DO NOTHING;
END; $function$;

-- Staff can notify a colleague without being able to read or rewrite that colleague's notifications.
CREATE OR REPLACE FUNCTION public.send_notification(_recipient bigint, _message text, _prospect_id text, _content text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_item jsonb;
BEGIN
  IF public.current_user_id() IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = _recipient) THEN
    RETURN;
  END IF;
  v_item := jsonb_build_object(
    'message', left(coalesce(_message, ''), 500),
    'content', left(coalesce(_content, ''), 2000),
    'timestamp', to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'read', false,
    'prospectId', _prospect_id
  );
  UPDATE public.notifications
    SET notifications = coalesce(notifications, ARRAY[]::jsonb[]) || v_item, updated_at = timezone('utc', now())
  WHERE user_id = _recipient;
  IF NOT FOUND THEN
    INSERT INTO public.notifications (user_id, notifications) VALUES (_recipient, ARRAY[v_item]);
  END IF;
END; $$;

-- ===== Only signed-in staff may call these =====
REVOKE EXECUTE ON FUNCTION public.current_user_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_user_region() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_app_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_app_manager() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_access_user(bigint) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_dashboard_metrics(integer, text, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_calls_dashboard(bigint, date) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.roll_over_and_seed_week(bigint, date) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.send_notification(bigint, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.current_user_id(), public.current_user_role(), public.current_user_region(),
  public.is_app_admin(), public.is_app_manager(), public.can_access_user(bigint),
  public.get_dashboard_metrics(integer, text, integer), public.get_calls_dashboard(bigint, date),
  public.roll_over_and_seed_week(bigint, date), public.send_notification(bigint, text, text, text)
  TO authenticated, service_role;