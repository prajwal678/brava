---
name: Brava Unified Build Plan
overview: A unified, strict-superset implementation plan for Brava — a minimal cross-platform fitness accountability app — merging all requirements from spec_a and spec_b, with open questions now resolved.
todos:
  - id: phase-1-foundation
    content: Scaffold Expo project, install deps, create Supabase project, run schema/RLS/functions SQL, set up supabase client + auth context + deep linking config
    status: completed
  - id: phase-2-auth
    content: Build login screen (email/password + magic link), create-group screen, join-group screen (with deep link handler), wire auth + group gate
    status: completed
  - id: phase-3-dashboard
    content: Build dashboard with MonthSelector, MemberCard, ProgressBar; call get_monthly_progress RPC (cascading fallback); support historical months
    status: completed
  - id: phase-4-activity
    content: Build Add Activity screen with CardioForm and GymCalendar tabs; wire Supabase inserts/deletes
    status: completed
  - id: phase-5-feed
    content: Build lightweight activity feed screen using get_recent_activity RPC
    status: completed
  - id: phase-6-quorum
    content: "Build goal change request flow: submit request UI, pending requests list, vote UI, auto-apply on quorum via cast_goal_vote RPC"
    status: completed
  - id: phase-7-offline
    content: Implement offline queue in AsyncStorage, replay on reconnect, handle gym session duplicate conflicts
    status: completed
  - id: phase-8-settings
    content: "Build admin settings screen: edit group defaults, view/regenerate/share invite link, manage pending goal requests"
    status: completed
  - id: phase-9-polish
    content: Validation, error handling, cross-platform testing, doc.md, deployment (Vercel + EAS Build)
    status: completed
isProject: false
---

# Brava — Unified Implementation Plan (v2)

All five open questions from v1 are now resolved inline. Key additions: quorum-based goal override, deep linking, create-group flow, profile auto-creation trigger, cascading month-to-month goal fallback.

---

## 1. Architecture (spec_a, spec_b, + answers)

- **Frontend**: React Native + Expo (Expo Router for file-based navigation) — single codebase for iOS, Android, Web.
- **State management**: React Context + hooks (spec_a). Minimal; no external state library.
- **UI library**: React Native Paper (spec_a). Lightweight, Material Design components.
- **Backend**: Supabase free tier only (spec_b, spec_a) — PostgreSQL, Supabase Auth, RLS.
- **Auth**: Email/password + magic link. Supabase free tier includes built-in SMTP — no external mail server needed. No OAuth providers (spec_b).
- **Deep linking**: Expo `scheme: "brava"` for native deep links (`brava://join?code=X`). Expo Router universal links for web (`https://<domain>/join?code=X`). Auth magic link callback via `brava://auth/callback`. (Answer 2)
- **Realtime**: Supabase Realtime optional for live dashboard updates (spec_a). Also useful for notifying members of new goal change requests.
- **Deployment**: Expo Web to Vercel/Netlify; EAS Build for iOS (TestFlight) and Android (Play Store) (spec_a).

---

## 2. Data Model (SQL)

### Key schema decisions

1. **Per-user monthly goals with cascading fallback** (Answer 5): goal targets resolve as: current month row -> previous month's row for same user -> group defaults. A `monthly_goals` row is only created when a user's override is approved via quorum.
2. **Quorum-based goal change** (Answer 1): users propose goal overrides via `goal_change_requests`; other members vote in `goal_change_votes`; on majority approval the override is auto-applied.
3. **Profile auto-creation** (Answer 4): a Supabase trigger auto-creates a `profiles` row on signup with only `id` and `email` populated. All other fields are nullable for incremental completion.

```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- profiles (auto-created on signup, fields nullable for deferred completion)
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    display_name TEXT,          -- nullable: user fills in later
    avatar_url TEXT,            -- nullable: optional
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- auto-create profile on auth.users insert (Answer 4)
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

-- groups (with embedded goal defaults + invite code)
CREATE TABLE public.groups (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    invite_code TEXT UNIQUE NOT NULL,
    default_cardio_target_km DECIMAL(6,2) NOT NULL DEFAULT 0,
    default_gym_target_sessions INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- auto-generate invite code (spec_a)
CREATE OR REPLACE FUNCTION generate_invite_code()
RETURNS TEXT AS $$
BEGIN
    RETURN upper(substring(md5(random()::text) from 1 for 8));
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION set_invite_code()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.invite_code IS NULL THEN
        NEW.invite_code := generate_invite_code();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_set_invite_code
BEFORE INSERT ON public.groups
FOR EACH ROW
EXECUTE FUNCTION set_invite_code();

-- group_members
CREATE TABLE public.group_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    joined_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(group_id, user_id)
);

-- monthly_goals (per-user, per-month — spec_b; rows created only on approved override)
CREATE TABLE public.monthly_goals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    month_start DATE NOT NULL,  -- always YYYY-MM-01
    cardio_target_km DECIMAL(6,2) NOT NULL DEFAULT 0,
    gym_target_sessions INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(group_id, user_id, month_start)
);

-- goal_change_requests (Answer 1: quorum-based override)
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

-- goal_change_votes (Answer 1)
CREATE TABLE public.goal_change_votes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    request_id UUID NOT NULL REFERENCES public.goal_change_requests(id) ON DELETE CASCADE,
    voter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    approve BOOLEAN NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(request_id, voter_id)
);

-- cardio_entries (multiple per day allowed)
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

-- gym_sessions (one per user per day)
CREATE TABLE public.gym_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    session_date DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, session_date)
);
```

### Indexes (spec_a, spec_b)

```sql
CREATE INDEX idx_group_members_user ON public.group_members(user_id);
CREATE INDEX idx_group_members_group ON public.group_members(group_id);
CREATE INDEX idx_cardio_user_date ON public.cardio_entries(user_id, activity_date DESC);
CREATE INDEX idx_cardio_group_date ON public.cardio_entries(group_id, activity_date DESC);
CREATE INDEX idx_gym_user_date ON public.gym_sessions(user_id, session_date DESC);
CREATE INDEX idx_gym_group_date ON public.gym_sessions(group_id, session_date DESC);
CREATE INDEX idx_monthly_goals_lookup ON public.monthly_goals(group_id, user_id, month_start DESC);
CREATE INDEX idx_goal_requests_group ON public.goal_change_requests(group_id, status);
CREATE INDEX idx_goal_votes_request ON public.goal_change_votes(request_id);
```

### RPC Functions

`**get_monthly_progress**` — cascading fallback: current month goals -> previous month goals -> group defaults (Answer 5):

```sql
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
        AND ce.activity_date >= target_month
        AND ce.activity_date < (target_month + INTERVAL '1 month')
    LEFT JOIN public.gym_sessions gs
        ON gs.user_id = p.id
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
```

`**cast_goal_vote**` — vote on a goal change request; auto-resolves on quorum (Answer 1):

Quorum rule: strict majority of non-requester group members (> 50%) must approve.

```sql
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
    -- fetch pending request
    SELECT * INTO v_request
    FROM public.goal_change_requests
    WHERE id = p_request_id AND status = 'pending';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'request not found or already resolved';
    END IF;

    -- requester cannot vote on own request
    IF auth.uid() = v_request.requester_id THEN
        RAISE EXCEPTION 'cannot vote on your own request';
    END IF;

    -- upsert vote (allows changing vote)
    INSERT INTO public.goal_change_votes (request_id, voter_id, approve)
    VALUES (p_request_id, auth.uid(), p_approve)
    ON CONFLICT (request_id, voter_id)
    DO UPDATE SET approve = EXCLUDED.approve, created_at = NOW();

    -- count votes
    SELECT
        COUNT(*) FILTER (WHERE approve = TRUE),
        COUNT(*) FILTER (WHERE approve = FALSE)
    INTO v_approve_count, v_reject_count
    FROM public.goal_change_votes
    WHERE request_id = p_request_id;

    -- total non-requester members
    SELECT COUNT(*) INTO v_total_others
    FROM public.group_members
    WHERE group_id = v_request.group_id
      AND user_id != v_request.requester_id;

    v_quorum := CEIL(v_total_others::DECIMAL / 2);

    -- check approval quorum
    IF v_approve_count >= v_quorum THEN
        UPDATE public.goal_change_requests
        SET status = 'approved', resolved_at = NOW()
        WHERE id = p_request_id;

        -- apply override into monthly_goals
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

    -- check rejection (impossible to reach quorum)
    ELSIF v_reject_count > (v_total_others - v_quorum) THEN
        UPDATE public.goal_change_requests
        SET status = 'rejected', resolved_at = NOW()
        WHERE id = p_request_id;

        RETURN 'rejected';
    END IF;

    RETURN 'pending';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

`**get_recent_activity**` — lightweight activity feed (spec_b section 5):

```sql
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
```

---

## 3. RLS Policies (spec_a, spec_b)

Full policies on all tables including the new quorum tables. Key rules:

- Users read only data from their own group.
- Users INSERT/UPDATE/DELETE only their own cardio/gym rows.
- Admin can modify group defaults and directly set monthly goals (spec_b).
- Any member can submit a goal change request for themselves.
- Any non-requester group member can vote on pending requests.
- Profiles are auto-created by trigger; users can only UPDATE their own row.

New RLS additions beyond v1:

- `goal_change_requests`: SELECT for group members, INSERT for self (requester_id = auth.uid()), no direct UPDATE by users (resolved via `cast_goal_vote` RPC which runs as SECURITY DEFINER).
- `goal_change_votes`: SELECT for group members, INSERT/UPDATE managed via `cast_goal_vote` RPC.
- `profiles`: INSERT policy relaxed for the trigger (runs as SECURITY DEFINER so bypasses RLS). Users can UPDATE own row only.

Detailed policy SQL will be placed in `[supabase/rls.sql](supabase/rls.sql)`.

---

## 4. Frontend Structure

```
brava/
  app/
    _layout.tsx                  # root layout, auth gate
    (auth)/
      _layout.tsx
      login.tsx                  # email/password + magic link
      create-group.tsx           # new: create group as admin (Answer 3)
      join-group.tsx             # invite code entry OR deep link handler
    (main)/
      _layout.tsx                # bottom tab navigator
      index.tsx                  # dashboard
      add.tsx                    # add activity (cardio/gym tabs)
      feed.tsx                   # lightweight activity feed
      settings.tsx               # admin: group defaults, invite link
      goal-requests.tsx          # new: view/vote on pending goal change requests
      request-goal-change.tsx    # new: submit own goal override proposal
  src/
    lib/
      supabase.ts                # supabase client init + AsyncStorage
      linking.ts                 # new: deep link config (brava:// + universal links)
    types/
      index.ts                   # shared TS types
    hooks/
      useAuth.ts                 # auth state, sign in/up/out
      useGroup.ts                # group membership, create/join group
      useMonthlyProgress.ts      # dashboard data via RPC
      useActivityFeed.ts         # recent activity via RPC
      useGoalRequests.ts         # new: fetch/submit/vote on goal change requests
      useOfflineQueue.ts         # offline entry queue + sync
    services/
      offlineQueue.ts            # AsyncStorage queue, retry logic
      shareInvite.ts             # new: native Share API for invite link
    components/
      ProgressBar.tsx
      MemberCard.tsx
      MonthSelector.tsx
      CardioForm.tsx
      GymCalendar.tsx
      ActivityItem.tsx
      GoalRequestCard.tsx        # new: shows request + vote buttons
      VoteIndicator.tsx          # new: shows vote tally / quorum status
    contexts/
      AuthContext.tsx
      GroupContext.tsx
  supabase/
    schema.sql
    rls.sql
    functions.sql
    seed.sql                     # optional dev seed data
  doc.md
  app.json                       # includes scheme: "brava" for deep linking
  package.json
  tsconfig.json
```

---

## 5. Key UI Screens (updated superset)

- **Login** (spec_a, spec_b) — email/password form, magic link option, sign-up toggle. Supabase built-in SMTP handles magic link emails; no external mail server.
- **Create Group** (Answer 3) — shown post-login if user has no group. Name input, submit creates group + adds user as admin with role `'admin'`. Displays generated invite code/link.
- **Join Group** (spec_a, spec_b, Answer 2) — invite code text input OR auto-populated from deep link query param `?code=X`. Handles both `brava://join?code=X` and `https://<domain>/join?code=X`.
- **Dashboard** (spec_a, spec_b) — month selector, list of all members with `cardio km / target` and `gym sessions / target`, progress bars. Targets resolved via cascading fallback (Answer 5). Badge/indicator if there are pending goal change requests.
- **Add Activity** (spec_a, spec_b) — two tabs: Cardio (date picker, distance input, optional Strava URL), Gym (calendar with toggleable days).
- **Activity Feed** (spec_b) — chronological list of recent entries from all members: who, type, date, distance.
- **Request Goal Change** (Answer 1) — form to propose new personal cardio/gym targets for a given month. Creates a `goal_change_requests` row.
- **Goal Requests** (Answer 1) — list of pending requests with vote tally and approve/reject buttons. Shows resolved requests as history.
- **Settings** (spec_a, admin-only) — edit group default targets, view invite code, share invite link via native share sheet, regenerate invite code.

---

## 6. Data Flows (spec_b requirement)

### Adding a cardio entry

```mermaid
sequenceDiagram
    participant User
    participant App
    participant OfflineQueue as OfflineQueue_AsyncStorage
    participant Supabase

    User->>App: submit cardio form
    App->>App: validate input
    alt online
        App->>Supabase: INSERT cardio_entries
        Supabase-->>App: success
        App->>Supabase: call get_monthly_progress RPC
        Supabase-->>App: updated totals
        App->>User: update dashboard
    else offline
        App->>OfflineQueue: queue INSERT
        App->>User: optimistic UI update
        Note over OfflineQueue,Supabase: on reconnect replay queue
    end
```



### Marking a gym day

```mermaid
sequenceDiagram
    participant User
    participant App
    participant Supabase

    User->>App: tap day on calendar
    App->>Supabase: SELECT gym_sessions WHERE user_id AND session_date
    alt exists
        App->>Supabase: DELETE row
    else not exists
        App->>Supabase: INSERT gym_sessions
    end
    Note over App: UNIQUE(user_id, session_date) prevents duplicates on sync
    App->>User: toggle UI state
```



### Loading dashboard (with cascading goal fallback)

```mermaid
sequenceDiagram
    participant App
    participant Supabase
    participant PostgreSQL as PG_get_monthly_progress

    App->>App: determine group_id from GroupContext
    App->>Supabase: RPC get_monthly_progress(group_id, month_start)
    Supabase->>PostgreSQL: execute function
    Note over PostgreSQL: for each user resolve target via COALESCE: current month row then previous month row then group defaults
    PostgreSQL-->>Supabase: per-user rows
    Supabase-->>App: cardio/gym completed vs target
    App->>App: render MemberCard list with ProgressBar
```



### Requesting a goal change (Answer 1 — new)

```mermaid
sequenceDiagram
    participant Requester
    participant App
    participant Supabase
    participant OtherMembers as OtherMembers

    Requester->>App: submit goal change form
    App->>Supabase: INSERT goal_change_requests
    Supabase-->>App: request created
    Note over App: optional Realtime broadcast notifies others
    OtherMembers->>App: open Goal Requests screen
    App->>Supabase: SELECT pending requests for group
    Supabase-->>App: list of pending requests with vote counts
    OtherMembers->>App: tap approve or reject
    App->>Supabase: RPC cast_goal_vote(request_id, approve)
    Supabase->>Supabase: count votes and check quorum
    alt quorum reached for approval
        Supabase->>Supabase: UPSERT monthly_goals for requester
        Supabase-->>App: status approved
    else quorum impossible
        Supabase-->>App: status rejected
    else still pending
        Supabase-->>App: status pending
    end
    App->>OtherMembers: update UI
```



---

## 7. Deep Linking Configuration (Answer 2)

**Native deep links** — `app.json`:

```json
{
  "expo": {
    "scheme": "brava",
    "plugins": [["expo-router", {}]]
  }
}
```

**Supported link patterns**:

- `brava://join?code=ABCD1234` — native app deep link to join-group screen
- `https://<domain>/join?code=ABCD1234` — universal link / web route
- `brava://auth/callback` — Supabase magic link auth redirect

**Invite sharing** — uses React Native's `Share` API to open the system share sheet (WhatsApp, iMessage, Telegram, etc.). The shared payload is the universal link. No custom mail server or notification service needed.

```typescript
// services/shareInvite.ts
import { Share } from 'react-native';

export async function shareInviteLink(code: string, domain: string) {
    const url = `https://${domain}/join?code=${code}`;
    await Share.share({
        message: `Join my Brava fitness group: ${url}`,
        url,
    });
}
```

---

## 8. Offline Support (spec_a, spec_b)

- Queue failed writes in AsyncStorage (key: `offline_queue`).
- On `NetInfo` connectivity change to online, replay queue in order.
- Gym session sync: use `INSERT ... ON CONFLICT (user_id, session_date) DO NOTHING` pattern (or catch unique violation) to safely handle duplicates (spec_b: "conflicts must be handled safely").
- Optimistic UI: immediately reflect entries in local state before server confirmation.
- Queue entries store: `{ table, operation, payload, created_at }`.
- Goal change requests and votes are **not** queued offline — they require server-side quorum logic.

---

## 9. Step-by-Step Implementation Plan

### Phase 1: Foundation (Days 1-2)

- Scaffold Expo project with Expo Router.
- Install deps: `@supabase/supabase-js`, `@react-native-async-storage/async-storage`, `react-native-paper`, `@react-native-community/netinfo`, `react-native-calendars`, `expo-linking`.
- Create Supabase project, run `schema.sql` (includes profile trigger), `rls.sql`, `functions.sql`.
- Set up `src/lib/supabase.ts` with AsyncStorage session persistence.
- Configure `app.json` with `scheme: "brava"` and set up `src/lib/linking.ts`.
- Configure Supabase auth redirect URL to `brava://auth/callback`.
- Create `AuthContext`, `GroupContext`, and root layout with auth + group membership gate.

### Phase 2: Auth + Group Creation + Group Join (Days 3-4)

- Build login screen (email/password + magic link).
- Build **create-group screen** (Answer 3): name input -> creates group -> user becomes admin -> shows invite code/link with share button.
- Build join-group screen: manual invite code input + deep link auto-population from `?code=` param.
- Post-login routing: if user has no group -> show create-or-join choice. If user has group -> go to main tabs.

### Phase 3: Dashboard + Month Selector (Days 4-5)

- Build `useMonthlyProgress` hook calling `get_monthly_progress` RPC (cascading fallback).
- Build `MonthSelector`, `MemberCard`, `ProgressBar` components.
- Assemble dashboard screen with pull-to-refresh.
- Historical month navigation (read-only past months).

### Phase 4: Activity Logging (Days 5-6)

- Build `CardioForm` component (date picker, distance, Strava URL).
- Build `GymCalendar` component (calendar with toggle markers).
- Build Add Activity screen with tab switching.
- Wire Supabase inserts/deletes.

### Phase 5: Activity Feed (Day 6)

- Build `useActivityFeed` hook calling `get_recent_activity` RPC.
- Build `ActivityItem` component and feed screen.

### Phase 6: Quorum Goal Override (Days 7-8) — new

- Build `request-goal-change.tsx` screen: form with proposed cardio/gym targets + month picker.
- Build `goal-requests.tsx` screen: list pending requests with vote tally, approve/reject buttons.
- Build `GoalRequestCard` and `VoteIndicator` components.
- Wire `useGoalRequests` hook: fetch pending requests, submit new request, call `cast_goal_vote` RPC.
- Optional: subscribe to Supabase Realtime on `goal_change_requests` table for live updates.

### Phase 7: Offline Support (Day 8)

- Implement `offlineQueue.ts` service (AsyncStorage queue, replay logic).
- Integrate `useOfflineQueue` hook into cardio/gym submission flows.
- Handle gym session duplicate conflicts on sync.

### Phase 8: Settings + Admin (Day 9)

- Build settings screen (admin check via `group_members.role`).
- Edit group default targets (admin only).
- View invite code + share invite link via native Share API.
- Regenerate invite code.
- Admin can also view/manage all pending goal change requests.

### Phase 9: Polish + Testing (Days 10-11)

- Form validation, error toasts, loading skeletons, empty states.
- Deep link testing: verify `brava://join?code=X` and universal links work on iOS/Android/Web.
- Profile completion prompt (display_name) on first dashboard load if still null.
- Cross-platform testing (iOS simulator, Android emulator, web).
- `doc.md` creation with architecture, API, testing guide.
- Deploy: Expo Web to Vercel; EAS Build for mobile.

---

## Conflicts and Resolutions (unchanged from v1)

1. **Monthly goals granularity** — spec_a: group-level; spec_b: per-user per-month. **Resolution**: per-user per-month `monthly_goals` table with group defaults as final fallback and previous month as intermediate fallback (Answer 5).
2. **Activity feed** — spec_a excludes "social feed"; spec_b requires lightweight read-only log. **Resolution**: include the feed; it has no interactions, so it does not violate spec_a's exclusion of social features.
3. `**cardio_entries` / `gym_sessions` denormalization** — added `group_id` FK for simpler RLS and indexing.

---

## Open Questions — Resolved

1. **Per-user goal self-editing** — Resolved: users *can* propose their own target override, but it requires **majority quorum** of other group members to approve. Implemented via `goal_change_requests` + `goal_change_votes` tables and `cast_goal_vote` RPC. Admin can still directly set goals for any user.
2. **Invite link format** — Resolved: Supabase free tier has built-in SMTP, so magic link auth works with no external mail server. Invite sharing uses deep linking (`brava://join?code=X` + `https://<domain>/join?code=X`) and the native Share API (share sheet). No mail server needed.
3. **Group creation flow** — Resolved: in-app **Create Group** screen for the initial admin, shown post-login when user has no group membership.
4. **Profile creation trigger** — Resolved: Supabase `AFTER INSERT ON auth.users` trigger auto-creates a `profiles` row with `id` and `email`. All other fields (`display_name`, `avatar_url`) are nullable for deferred completion.
5. **Monthly goal initialization** — Resolved: **no auto-creation** of monthly_goals rows. The `get_monthly_progress` function uses a cascading `COALESCE`: current month row -> previous month row -> `groups.default_*` columns. A `monthly_goals` row is only written when a quorum-approved override or admin edit occurs.

