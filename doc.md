# Brava — Documentation

## Architecture overview

Brava is a minimal cross-platform fitness accountability app for a private friend group. Stack:

- **Frontend**: React Native + Expo (Expo Router, file-based routing), React Native Paper UI.
- **Backend**: Supabase free tier — PostgreSQL, Supabase Auth, RLS, RPC functions.
- **Auth**: email/password + magic link (built-in Supabase SMTP). No OAuth.
- **Offline**: AsyncStorage queue with automatic replay on reconnect.

```
app/                     # expo router screens
  _layout.tsx            # root layout (providers, auth gate)
  index.tsx              # redirect gate: auth -> group -> main
  (auth)/                # unauthenticated stack
    login.tsx
    join-group.tsx
  (main)/                # bottom tab navigator
    index.tsx            # dashboard
    add.tsx              # log cardio / gym
    feed.tsx             # activity feed
    goal-requests.tsx    # quorum-based goal change
    settings.tsx         # admin: group defaults, invite
src/
  lib/supabase.ts        # supabase client + AsyncStorage session
  lib/linking.ts         # deep link helpers
  types/index.ts         # shared typescript types
  contexts/              # AuthContext, GroupContext
  hooks/                 # useMonthlyProgress, useActivityFeed, useGoalRequests, useOfflineQueue
  services/              # offlineQueue, shareInvite
  components/            # MemberCard, ProgressBar, MonthSelector, CardioForm, GymCalendar, GoalRequestCard, VoteIndicator, ActivityItem
supabase/
  schema.sql             # tables, triggers, indexes
  rls.sql                # row-level security policies
  functions.sql          # RPC: get_monthly_progress, cast_goal_vote, get_recent_activity
```

## Component responsibilities

| Component | Responsibility |
|-----------|----------------|
| `AuthContext` | Session management, sign in/up/out, profile fetch |
| `GroupContext` | Group membership, create/join group, admin check |
| `useMonthlyProgress` | Calls `get_monthly_progress` RPC, returns per-user progress |
| `useActivityFeed` | Calls `get_recent_activity` RPC |
| `useGoalRequests` | Fetch/submit/vote on goal change requests |
| `useOfflineQueue` | NetInfo listener, replays queued operations on reconnect |
| `offlineQueue.ts` | AsyncStorage FIFO queue: enqueue, replay, clear |

## Public APIs (Supabase RPC)

### `get_monthly_progress(target_group_id, target_month)`
Returns per-user progress for a given group and month. Targets resolved via cascading fallback: current month override -> previous month override -> group defaults.

### `cast_goal_vote(p_request_id, p_approve)`
Vote on a goal change request. Auto-resolves when strict majority (>50%) of non-requester members approve. On approval, upserts into `monthly_goals`.

### `get_recent_activity(target_group_id, limit_count)`
Returns recent cardio entries and gym sessions for the activity feed.

## Data flow

### Adding a cardio entry
1. User submits form (date, distance, optional Strava URL).
2. If online: INSERT into `cardio_entries` via Supabase client.
3. If offline: enqueue in AsyncStorage. Replayed on reconnect.
4. Dashboard refreshes via `get_monthly_progress` RPC.

### Toggling a gym session
1. User taps calendar day.
2. If session exists for (user, date): DELETE. Otherwise: INSERT.
3. `UNIQUE(user_id, session_date)` prevents duplicates on offline sync.

### Loading the dashboard
1. App determines `group_id` from `GroupContext`.
2. Calls `get_monthly_progress(group_id, month_start)` RPC.
3. Renders `MemberCard` list with `ProgressBar` components.

### Quorum-based goal override
1. User submits a `goal_change_requests` row with proposed targets.
2. Other members vote via `cast_goal_vote` RPC.
3. On majority approval, the RPC upserts into `monthly_goals`.

## Deployment

### Web
```bash
npx expo export --platform web
# deploy dist/ to Vercel or Netlify
```

### iOS / Android
```bash
npx eas build --platform ios
npx eas build --platform android
```

## Configuration

| Env variable | Purpose |
|-------------|---------|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous API key |

Copy `.env.example` to `.env` and fill in values from the Supabase dashboard.

### Supabase setup
1. Create a Supabase project (free tier).
2. Run `supabase/schema.sql` in the SQL editor.
3. Run `supabase/rls.sql`.
4. Run `supabase/functions.sql`.
5. Enable email auth in Authentication > Providers.
6. Set auth redirect URL to `brava://auth/callback`.

## Testing guide

1. `npx expo start` — run dev server.
2. Press `w` for web, `i` for iOS simulator, `a` for Android emulator.
3. Create an account, create a group, share the invite code.
4. Log cardio and gym entries, verify dashboard updates.
5. Test offline: enable airplane mode, log an entry, re-enable network, verify sync.
6. Test quorum: with 3+ users, submit a goal change request, vote from other accounts.

## What to change where

| Change | File(s) |
|--------|---------|
| Add a new activity type | `src/types/index.ts`, `supabase/schema.sql`, new form component, update `get_monthly_progress` and `get_recent_activity` |
| Change auth method | `src/contexts/AuthContext.tsx`, `app/(auth)/login.tsx` |
| Change goal fallback logic | `supabase/functions.sql` → `get_monthly_progress` |
| Change quorum threshold | `supabase/functions.sql` → `cast_goal_vote` (the `v_quorum` calculation) |
| Add a new tab screen | `app/(main)/`, update `app/(main)/_layout.tsx` |
| Modify RLS policies | `supabase/rls.sql` |
| Adjust UI theme colors | `app/_layout.tsx` → `theme` object |
