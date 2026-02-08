-- brava rpc functions
-- run after schema.sql and rls.sql

------------------------------------------------------------
-- get_monthly_progress: cascading fallback for targets
-- priority: current month row -> prev month row -> group defaults
------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_monthly_progress(
    target_group_id UUID,
    target_month DATE
)
RETURNS TABLE (
    user_id UUID,
    display_name TEXT,
    cardio_completed DECIMAL,
    cardio_target DECIMAL,
    gym_completed INTEGER,
    gym_target INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        p.id AS user_id,
        p.display_name,
        COALESCE(SUM(ce.distance_km), 0) AS cardio_completed,
        COALESCE(
            mg_curr.cardio_target_km,
            mg_prev.cardio_target_km,
            g.default_cardio_target_km
        ) AS cardio_target,
        COUNT(DISTINCT gs.session_date)::INTEGER AS gym_completed,
        COALESCE(
            mg_curr.gym_target_sessions,
            mg_prev.gym_target_sessions,
            g.default_gym_target_sessions
        ) AS gym_target
    FROM public.profiles p
    INNER JOIN public.group_members gm ON p.id = gm.user_id
    INNER JOIN public.groups g ON g.id = gm.group_id
    LEFT JOIN public.monthly_goals mg_curr
        ON mg_curr.user_id = p.id
        AND mg_curr.group_id = target_group_id
        AND mg_curr.month_start = target_month
    LEFT JOIN public.monthly_goals mg_prev
        ON mg_prev.user_id = p.id
        AND mg_prev.group_id = target_group_id
        AND mg_prev.month_start = (target_month - INTERVAL '1 month')::DATE
    LEFT JOIN public.cardio_entries ce
        ON ce.user_id = p.id
        AND ce.group_id = target_group_id
        AND ce.activity_date >= target_month
        AND ce.activity_date < (target_month + INTERVAL '1 month')
    LEFT JOIN public.gym_sessions gs
        ON gs.user_id = p.id
        AND gs.group_id = target_group_id
        AND gs.session_date >= target_month
        AND gs.session_date < (target_month + INTERVAL '1 month')
    WHERE gm.group_id = target_group_id
    GROUP BY p.id, p.display_name,
             mg_curr.cardio_target_km, mg_curr.gym_target_sessions,
             mg_prev.cardio_target_km, mg_prev.gym_target_sessions,
             g.default_cardio_target_km, g.default_gym_target_sessions
    ORDER BY p.display_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

------------------------------------------------------------
-- cast_goal_vote: vote on a goal change request, auto-resolve
-- quorum = strict majority (>50%) of non-requester members
------------------------------------------------------------
CREATE OR REPLACE FUNCTION cast_goal_vote(
    p_request_id UUID,
    p_approve BOOLEAN
)
RETURNS TEXT AS $$
DECLARE
    v_request RECORD;
    v_approve_count INTEGER;
    v_reject_count INTEGER;
    v_total_others INTEGER;
    v_quorum INTEGER;
BEGIN
    SELECT * INTO v_request
    FROM public.goal_change_requests
    WHERE id = p_request_id AND status = 'pending';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'request not found or already resolved';
    END IF;

    IF auth.uid() = v_request.requester_id THEN
        RAISE EXCEPTION 'cannot vote on your own request';
    END IF;

    INSERT INTO public.goal_change_votes (request_id, voter_id, approve)
    VALUES (p_request_id, auth.uid(), p_approve)
    ON CONFLICT (request_id, voter_id)
    DO UPDATE SET approve = EXCLUDED.approve, created_at = NOW();

    SELECT
        COUNT(*) FILTER (WHERE approve = TRUE),
        COUNT(*) FILTER (WHERE approve = FALSE)
    INTO v_approve_count, v_reject_count
    FROM public.goal_change_votes
    WHERE request_id = p_request_id;

    SELECT COUNT(*) INTO v_total_others
    FROM public.group_members
    WHERE group_id = v_request.group_id
      AND user_id != v_request.requester_id;

    v_quorum := CEIL(v_total_others::DECIMAL / 2);

    IF v_approve_count >= v_quorum THEN
        UPDATE public.goal_change_requests
        SET status = 'approved', resolved_at = NOW()
        WHERE id = p_request_id;

        INSERT INTO public.monthly_goals
            (group_id, user_id, month_start, cardio_target_km, gym_target_sessions)
        VALUES
            (v_request.group_id, v_request.requester_id, v_request.month_start,
             v_request.proposed_cardio_target_km, v_request.proposed_gym_target_sessions)
        ON CONFLICT (group_id, user_id, month_start)
        DO UPDATE SET
            cardio_target_km = EXCLUDED.cardio_target_km,
            gym_target_sessions = EXCLUDED.gym_target_sessions,
            updated_at = NOW();

        RETURN 'approved';
    ELSIF v_reject_count > (v_total_others - v_quorum) THEN
        UPDATE public.goal_change_requests
        SET status = 'rejected', resolved_at = NOW()
        WHERE id = p_request_id;

        RETURN 'rejected';
    END IF;

    RETURN 'pending';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

------------------------------------------------------------
-- get_recent_activity: lightweight activity feed
------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_recent_activity(
    target_group_id UUID,
    limit_count INTEGER DEFAULT 20
)
RETURNS TABLE (
    user_id UUID,
    display_name TEXT,
    activity_type TEXT,
    activity_date DATE,
    distance_km DECIMAL,
    created_at TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    (
        SELECT ce.user_id, p.display_name, 'cardio'::TEXT,
               ce.activity_date, ce.distance_km, ce.created_at
        FROM public.cardio_entries ce
        JOIN public.profiles p ON ce.user_id = p.id
        WHERE ce.group_id = target_group_id
    UNION ALL
        SELECT gs.user_id, p.display_name, 'gym'::TEXT,
               gs.session_date, NULL::DECIMAL, gs.created_at
        FROM public.gym_sessions gs
        JOIN public.profiles p ON gs.user_id = p.id
        WHERE gs.group_id = target_group_id
    )
    ORDER BY created_at DESC
    LIMIT limit_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
