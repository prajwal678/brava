# Brava

## Goal
Design and implement a minimal, cross-platform goal-tracking app (iOS, Android, Web) for a small private friend group to track shared monthly fitness commitments.

---

## Core Use Case
A fixed group of N friends has a monthly pact where each person must complete:
* X km of cardio
* Y gym sessions per month

The app tracks progress per person and per month with manual entry only.

---

## Non-Goals (Explicit Exclusions)
* No Strava (or any other fitness API) integration
* No automatic activity ingestion
* No social feed, comments, reactions, or gamification
* No public users or discovery features
* No charts unless trivial to implement
* No file storage requirements

---

## Functional Requirements

### 1. Users & Group Management
* **Single private group** architecture
* Users join **only** via invite link or invite code
* No public profiles or discovery
* Each user belongs to exactly one group
* Authentication via Supabase Auth (email or magic link only)

### 2. Monthly Goals (Group-Level)
For each group, configurable settings:
* `monthly_cardio_target_km` (float)
* `monthly_gym_target_sessions` (integer)

Goals apply **equally to every member** for that month.

### 3. Cardio Entry (Manual Input)
Users can add cardio activities with:
* **Date** (date picker)
* **Distance** (km, float input)
* **Optional Strava URL** (plain text field, no validation/integration)

System requirements:
* Aggregate total cardio distance per user per month
* Allow multiple cardio entries per day per user
* Timezone-safe date handling

### 4. Gym Session Tracking (Simple Daily Marker)
Users can:
* Mark a day as having completed a gym session (boolean toggle)

System requirements:
* Count total gym sessions per user per month
* **One gym session maximum per user per day** (unique constraint)
* No additional metadata required

### 5. Dashboard (Current Month View)
Display for the current month:
* List of all group members
* For each member show:
  * Cardio: `{completed_km} / {target_km} km`
  * Gym: `{completed_sessions} / {target_sessions} sessions`
  * Simple progress indicators (percentage bars)

Keep UI extremely minimal - prioritize clarity over aesthetics.

### 6. Historical Data
* Month switcher to view past months' totals
* Same layout as current month dashboard
* Read-only view of historical data

---

## UX and Product Constraints
* **Minimal UI** - fewer screens over feature completeness
* **Fast entry** - optimize for speed of logging activities
* **Mobile-first** design philosophy
* Focus on: correctness, reliability, and simplicity
* **Offline-capable** entry with background sync when online

---

## Technical Stack & Architecture

### Backend
* **Database**: Supabase (PostgreSQL, free tier)
* **Authentication**: Supabase Auth (email/magic link)
* **Real-time**: Supabase Realtime (optional, for live updates)

### Frontend
* **Framework**: React Native + Expo
  * **Rationale**: 
    * Single codebase for iOS, Android, and Web
    * Expo simplifies deployment and OTA updates
    * Native performance with web fallback
    * Strong Supabase client library support
* **State Management**: React Context + hooks (keep simple)
* **UI Library**: React Native Paper or NativeBase (minimal components)

### Deployment
* **Web**: Expo Web → Static hosting (Vercel/Netlify)
* **iOS**: Expo EAS Build → TestFlight/App Store
* **Android**: Expo EAS Build → Play Store

---

## Data Model (Explicit Schema)

```sql
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table (managed by Supabase Auth, extended here)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Groups table
CREATE TABLE public.groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  invite_code TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Group members junction table
CREATE TABLE public.group_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(group_id, user_id)
);

-- Monthly goals (per group per month)
CREATE TABLE public.monthly_goals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  month_start DATE NOT NULL, -- First day of month (YYYY-MM-01)
  cardio_target_km DECIMAL(6,2) NOT NULL DEFAULT 0,
  gym_target_sessions INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(group_id, month_start)
);

-- Cardio entries (multiple per day allowed)
CREATE TABLE public.cardio_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  activity_date DATE NOT NULL,
  distance_km DECIMAL(6,2) NOT NULL CHECK (distance_km > 0),
  strava_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Gym sessions (one per user per day)
CREATE TABLE public.gym_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_date DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, session_date) -- Enforce one session per day
);

-- Indexes for performance
CREATE INDEX idx_group_members_user ON public.group_members(user_id);
CREATE INDEX idx_group_members_group ON public.group_members(group_id);
CREATE INDEX idx_cardio_user_date ON public.cardio_entries(user_id, activity_date DESC);
CREATE INDEX idx_gym_user_date ON public.gym_sessions(user_id, session_date DESC);
CREATE INDEX idx_monthly_goals_group_month ON public.monthly_goals(group_id, month_start DESC);

-- Generate unique invite codes
CREATE OR REPLACE FUNCTION generate_invite_code()
RETURNS TEXT AS $$
BEGIN
  RETURN upper(substring(md5(random()::text) from 1 for 8));
END;
$$ LANGUAGE plpgsql;

-- Auto-generate invite code on group creation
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
```

---

## Row-Level Security (RLS) Policies

```sql
-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cardio_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_sessions ENABLE ROW LEVEL SECURITY;

-- Profiles: Users can read all profiles in their group, update only their own
CREATE POLICY "Users can view profiles in their group"
ON public.profiles FOR SELECT
USING (
  id IN (
    SELECT gm.user_id 
    FROM public.group_members gm
    WHERE gm.group_id IN (
      SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
    )
  )
);

CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE
USING (id = auth.uid());

-- Groups: Users can read their own group
CREATE POLICY "Users can view their group"
ON public.groups FOR SELECT
USING (
  id IN (
    SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
  )
);

-- Group members: Users can view members in their group
CREATE POLICY "Users can view group members"
ON public.group_members FOR SELECT
USING (
  group_id IN (
    SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
  )
);

-- Group members: Users can insert themselves when joining via invite
CREATE POLICY "Users can join group with invite"
ON public.group_members FOR INSERT
WITH CHECK (user_id = auth.uid());

-- Monthly goals: Users can view goals for their group
CREATE POLICY "Users can view their group goals"
ON public.monthly_goals FOR SELECT
USING (
  group_id IN (
    SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
  )
);

-- Monthly goals: Only group admins can modify goals
CREATE POLICY "Admins can manage group goals"
ON public.monthly_goals FOR ALL
USING (
  group_id IN (
    SELECT group_id FROM public.group_members 
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);

-- Cardio entries: Users can view entries from their group
CREATE POLICY "Users can view group cardio entries"
ON public.cardio_entries FOR SELECT
USING (
  user_id IN (
    SELECT gm.user_id FROM public.group_members gm
    WHERE gm.group_id IN (
      SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
    )
  )
);

-- Cardio entries: Users can only insert/update/delete their own
CREATE POLICY "Users can manage own cardio entries"
ON public.cardio_entries FOR ALL
USING (user_id = auth.uid());

-- Gym sessions: Users can view sessions from their group
CREATE POLICY "Users can view group gym sessions"
ON public.gym_sessions FOR SELECT
USING (
  user_id IN (
    SELECT gm.user_id FROM public.group_members gm
    WHERE gm.group_id IN (
      SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
    )
  )
);

-- Gym sessions: Users can only manage their own
CREATE POLICY "Users can manage own gym sessions"
ON public.gym_sessions FOR ALL
USING (user_id = auth.uid());
```

---

## Database Functions & Views

```sql
-- Function to get user's group monthly progress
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
    p.id as user_id,
    p.display_name,
    COALESCE(SUM(ce.distance_km), 0) as cardio_completed,
    mg.cardio_target_km as cardio_target,
    COUNT(DISTINCT gs.session_date)::INTEGER as gym_completed,
    mg.gym_target_sessions as gym_target
  FROM public.profiles p
  INNER JOIN public.group_members gm ON p.id = gm.user_id
  LEFT JOIN public.cardio_entries ce ON p.id = ce.user_id 
    AND DATE_TRUNC('month', ce.activity_date) = target_month
  LEFT JOIN public.gym_sessions gs ON p.id = gs.user_id 
    AND DATE_TRUNC('month', gs.session_date) = target_month
  CROSS JOIN public.monthly_goals mg
  WHERE gm.group_id = target_group_id
    AND mg.group_id = target_group_id
    AND mg.month_start = target_month
  GROUP BY p.id, p.display_name, mg.cardio_target_km, mg.gym_target_sessions
  ORDER BY p.display_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

---

## API Access Patterns (Supabase Client Usage)

### Authentication
```typescript
// Sign up
await supabase.auth.signUp({ email, password });

// Sign in
await supabase.auth.signInWithPassword({ email, password });

// Magic link
await supabase.auth.signInWithOtp({ email });
```

### Join Group via Invite Code
```typescript
// Find group by invite code
const { data: group } = await supabase
  .from('groups')
  .select('id')
  .eq('invite_code', inviteCode)
  .single();

// Add user to group
await supabase
  .from('group_members')
  .insert({ group_id: group.id, user_id: userId });
```

### Add Cardio Entry
```typescript
await supabase
  .from('cardio_entries')
  .insert({
    user_id: userId,
    activity_date: date,
    distance_km: distance,
    strava_url: stravaUrl || null
  });
```

### Toggle Gym Session
```typescript
// Check if exists
const { data: existing } = await supabase
  .from('gym_sessions')
  .select('id')
  .eq('user_id', userId)
  .eq('session_date', date)
  .maybeSingle();

if (existing) {
  // Remove
  await supabase.from('gym_sessions').delete().eq('id', existing.id);
} else {
  // Add
  await supabase.from('gym_sessions').insert({ user_id: userId, session_date: date });
}
```

### Get Monthly Progress
```typescript
const { data } = await supabase.rpc('get_monthly_progress', {
  target_group_id: groupId,
  target_month: '2025-02-01' // First day of month
});
```

---

## Screen Flow (Minimal)

### 1. **Auth Screen**
- Email/password or magic link input
- "Join Group" button (if not in group)

### 2. **Join Group Screen**
- Input invite code
- Submit to join

### 3. **Dashboard (Main Screen)**
- Month selector (current/previous months)
- List of all members with progress bars:
  - `Name: cardio km / target km | gym sessions / target`
- "Add Activity" floating button

### 4. **Add Activity Screen**
- Tab selector: "Cardio" | "Gym"
- **Cardio tab:**
  - Date picker
  - Distance input (km)
  - Optional Strava URL
  - Submit button
- **Gym tab:**
  - Calendar view with toggleable days
  - Tap day to mark/unmark gym session

### 5. **Settings Screen** (Admin only)
- Edit monthly cardio target
- Edit monthly gym target
- View/regenerate invite code

---

## Step-by-Step Implementation Plan

### Phase 1: Foundation (Days 1-2)
1. **Set up Expo project**
   ```bash
   npx create-expo-app fitness-tracker
   cd fitness-tracker
   npx expo install @supabase/supabase-js @react-native-async-storage/async-storage
   ```

2. **Configure Supabase**
   - Create Supabase project
   - Run database schema SQL
   - Apply RLS policies
   - Create database function (`get_monthly_progress`)
   - Configure auth settings (enable email/magic link)

3. **Set up Supabase client**
   - Create `lib/supabase.ts` with initialized client
   - Configure AsyncStorage for session persistence

4. **Create basic navigation**
   - Install React Navigation
   - Set up stack navigator: Auth → Dashboard

### Phase 2: Authentication (Day 3)
5. **Build Auth Screen**
   - Email/password form
   - Sign up / Sign in logic
   - Handle auth state changes

6. **Build Join Group Screen**
   - Invite code input
   - Validate and join group
   - Error handling

### Phase 3: Core Features (Days 4-6)
7. **Build Dashboard Screen**
   - Fetch user's group
   - Month selector component
   - Call `get_monthly_progress` RPC
   - Display member list with progress
   - Implement progress bar component

8. **Build Add Activity Screen**
   - Tab navigation (Cardio/Gym)
   - Cardio form with validation
   - Gym calendar with toggle logic
   - Submit handlers with offline queue

9. **Implement offline support**
   - Queue failed requests in AsyncStorage
   - Retry on reconnection
   - Optimistic UI updates

### Phase 4: Admin & Settings (Day 7)
10. **Build Settings Screen**
    - Check if user is admin
    - Edit monthly goals form
    - Display/regenerate invite code
    - Update `monthly_goals` table

11. **Create monthly goals initialization**
    - Auto-create current month goals if missing
    - Background job or app init logic

### Phase 5: Polish & Testing (Days 8-9)
12. **Error handling & validation**
    - Form validation
    - Network error messages
    - Empty states

13. **UI refinement**
    - Consistent spacing/typography
    - Loading states
    - Success/error toasts

14. **Cross-platform testing**
    - Test on iOS simulator
    - Test on Android emulator
    - Test web build

### Phase 6: Deployment (Day 10)
15. **Deploy web version**
    - `npx expo export:web`
    - Deploy to Vercel/Netlify

16. **Build mobile apps**
    - Configure EAS Build
    - Create iOS build → TestFlight
    - Create Android build → Internal testing

17. **Documentation**
    - Write README with setup instructions
    - Document invite code sharing process
    - Create user guide

---

## Technical Considerations

### Timezone Handling
- Store all dates in UTC
- Convert to user's local timezone for display
- Use `DATE_TRUNC('month', ...)` in SQL for reliable month boundaries

### Data Consistency
- Use database constraints (UNIQUE, CHECK, NOT NULL)
- Validate on both client and server (RLS policies)
- Use transactions for related operations

### Performance Optimization
- Use indexes on frequently queried columns
- Leverage Supabase RPC for complex queries (avoid N+1)
- Implement pagination if group grows large (unlikely for friend groups)

### Security
- Never expose admin functions to non-admin users
- Validate invite codes server-side
- Use RLS policies as source of truth (never trust client)

---

## Success Metrics
- Users can add activities in <10 seconds
- Dashboard loads in <2 seconds
- Zero data loss (offline sync works)
- Works reliably on all three platforms

---

## Constraints Reminder
- **Do not over-engineer**
- **Do not add features beyond this scope**
- **Prioritize working > perfect**
- **Keep UI minimal and functional**
