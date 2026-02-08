-- brava row-level security policies
-- run after schema.sql

------------------------------------------------------------
-- enable rls on all tables
------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_change_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cardio_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_sessions ENABLE ROW LEVEL SECURITY;

------------------------------------------------------------
-- profiles
------------------------------------------------------------
CREATE POLICY "users can view profiles in their group"
ON public.profiles FOR SELECT USING (
    id IN (
        SELECT gm.user_id FROM public.group_members gm
        WHERE gm.group_id IN (
            SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
        )
    )
    OR id = auth.uid()
);

CREATE POLICY "users can update own profile"
ON public.profiles FOR UPDATE USING (id = auth.uid());

------------------------------------------------------------
-- groups
------------------------------------------------------------
-- anyone can read a group (needed for invite code lookup before joining)
CREATE POLICY "anyone can read groups"
ON public.groups FOR SELECT USING (true);

CREATE POLICY "authenticated users can create groups"
ON public.groups FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "admins can update their group"
ON public.groups FOR UPDATE USING (
    id IN (
        SELECT group_id FROM public.group_members
        WHERE user_id = auth.uid() AND role = 'admin'
    )
);

------------------------------------------------------------
-- group_members
------------------------------------------------------------
CREATE POLICY "users can view members in their group"
ON public.group_members FOR SELECT USING (
    group_id IN (
        SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
    )
);

CREATE POLICY "users can join a group"
ON public.group_members FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "users can leave a group"
ON public.group_members FOR DELETE USING (user_id = auth.uid());

------------------------------------------------------------
-- monthly_goals
------------------------------------------------------------
CREATE POLICY "users can view goals in their group"
ON public.monthly_goals FOR SELECT USING (
    group_id IN (
        SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
    )
);

CREATE POLICY "admins can manage goals"
ON public.monthly_goals FOR INSERT WITH CHECK (
    group_id IN (
        SELECT group_id FROM public.group_members
        WHERE user_id = auth.uid() AND role = 'admin'
    )
);

CREATE POLICY "admins can update goals"
ON public.monthly_goals FOR UPDATE USING (
    group_id IN (
        SELECT group_id FROM public.group_members
        WHERE user_id = auth.uid() AND role = 'admin'
    )
);

------------------------------------------------------------
-- goal_change_requests
------------------------------------------------------------
CREATE POLICY "members can view requests in their group"
ON public.goal_change_requests FOR SELECT USING (
    group_id IN (
        SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
    )
);

CREATE POLICY "members can submit own goal change request"
ON public.goal_change_requests FOR INSERT WITH CHECK (
    requester_id = auth.uid()
    AND group_id IN (
        SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
    )
);

------------------------------------------------------------
-- goal_change_votes
------------------------------------------------------------
CREATE POLICY "members can view votes in their group"
ON public.goal_change_votes FOR SELECT USING (
    request_id IN (
        SELECT id FROM public.goal_change_requests
        WHERE group_id IN (
            SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
        )
    )
);

-- insert/update handled via cast_goal_vote rpc (SECURITY DEFINER)

------------------------------------------------------------
-- cardio_entries
------------------------------------------------------------
CREATE POLICY "users can view group cardio entries"
ON public.cardio_entries FOR SELECT USING (
    group_id IN (
        SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
    )
);

CREATE POLICY "users can insert own cardio entries"
ON public.cardio_entries FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "users can update own cardio entries"
ON public.cardio_entries FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY "users can delete own cardio entries"
ON public.cardio_entries FOR DELETE USING (user_id = auth.uid());

------------------------------------------------------------
-- gym_sessions
------------------------------------------------------------
CREATE POLICY "users can view group gym sessions"
ON public.gym_sessions FOR SELECT USING (
    group_id IN (
        SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
    )
);

CREATE POLICY "users can insert own gym sessions"
ON public.gym_sessions FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "users can delete own gym sessions"
ON public.gym_sessions FOR DELETE USING (user_id = auth.uid());
