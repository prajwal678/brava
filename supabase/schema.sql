-- brava database schema
-- run this in the supabase sql editor to bootstrap the database

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

------------------------------------------------------------
-- profiles (auto-created on signup via trigger)
------------------------------------------------------------
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    display_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- auto-create profile row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email)
    VALUES (NEW.id, NEW.email);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();

------------------------------------------------------------
-- groups (with embedded goal defaults + invite code)
------------------------------------------------------------
CREATE TABLE public.groups (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    invite_code TEXT UNIQUE NOT NULL DEFAULT '',
    default_cardio_target_km DECIMAL(6,2) NOT NULL DEFAULT 0,
    default_gym_target_sessions INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- generate a short alphanumeric invite code
CREATE OR REPLACE FUNCTION generate_invite_code()
RETURNS TEXT AS $$
BEGIN
    RETURN upper(substring(md5(random()::text) FROM 1 FOR 8));
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION set_invite_code()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.invite_code IS NULL OR NEW.invite_code = '' THEN
        NEW.invite_code := generate_invite_code();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_set_invite_code
BEFORE INSERT ON public.groups
FOR EACH ROW
EXECUTE FUNCTION set_invite_code();

------------------------------------------------------------
-- group_members
------------------------------------------------------------
CREATE TABLE public.group_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    joined_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(group_id, user_id)
);

------------------------------------------------------------
-- monthly_goals (per-user, per-month; rows only on override)
------------------------------------------------------------
CREATE TABLE public.monthly_goals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    month_start DATE NOT NULL,
    cardio_target_km DECIMAL(6,2) NOT NULL DEFAULT 0,
    gym_target_sessions INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(group_id, user_id, month_start)
);

------------------------------------------------------------
-- goal_change_requests (quorum-based override)
------------------------------------------------------------
CREATE TABLE public.goal_change_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    month_start DATE NOT NULL,
    proposed_cardio_target_km DECIMAL(6,2) NOT NULL,
    proposed_gym_target_sessions INTEGER NOT NULL,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

------------------------------------------------------------
-- goal_change_votes
------------------------------------------------------------
CREATE TABLE public.goal_change_votes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    request_id UUID NOT NULL REFERENCES public.goal_change_requests(id) ON DELETE CASCADE,
    voter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    approve BOOLEAN NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(request_id, voter_id)
);

------------------------------------------------------------
-- cardio_entries (multiple per day allowed)
------------------------------------------------------------
CREATE TABLE public.cardio_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    activity_date DATE NOT NULL,
    distance_km DECIMAL(6,2) NOT NULL CHECK (distance_km > 0),
    strava_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

------------------------------------------------------------
-- gym_sessions (one per user per day)
------------------------------------------------------------
CREATE TABLE public.gym_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    session_date DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, session_date)
);

------------------------------------------------------------
-- indexes
------------------------------------------------------------
CREATE INDEX idx_group_members_user ON public.group_members(user_id);
CREATE INDEX idx_group_members_group ON public.group_members(group_id);
CREATE INDEX idx_cardio_user_date ON public.cardio_entries(user_id, activity_date DESC);
CREATE INDEX idx_cardio_group_date ON public.cardio_entries(group_id, activity_date DESC);
CREATE INDEX idx_gym_user_date ON public.gym_sessions(user_id, session_date DESC);
CREATE INDEX idx_gym_group_date ON public.gym_sessions(group_id, session_date DESC);
CREATE INDEX idx_monthly_goals_lookup ON public.monthly_goals(group_id, user_id, month_start DESC);
CREATE INDEX idx_goal_requests_group ON public.goal_change_requests(group_id, status);
CREATE INDEX idx_goal_votes_request ON public.goal_change_votes(request_id);
