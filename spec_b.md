# Project: Brava

## Goal

Design and implement a **minimal, cross-platform fitness accountability app** (iOS, Android, Web) for a **private friend group** to track monthly fitness commitments.

The app must be **simple, reliable, and fast to use**.

---

## Core product model

A fixed private group of **N friends** makes a monthly pact:

Each person must complete:

- **X km of cardio**
- **Y gym sessions**

The app tracks progress per user and per month.

---

## Non-goals (hard constraints)

- No Strava or fitness API integrations
- No automatic activity import
- No social feed features (likes, comments, reactions, challenges, leaderboards, etc.)
- No public profiles
- No multiple groups per user
- No gamification
- No over-engineering

---

## Platform & stack (fixed)

### Frontend
- **React Native with Expo**
- Single codebase for:
  - iOS
  - Android
  - Web

### Backend
- **Supabase (free tier only)**
  - Supabase Auth
  - PostgreSQL
  - Row Level Security

### Auth
- Supabase Auth
- Email + magic link (or email/password)
- No OAuth providers

---

## Core functional requirements

### 1. Users & group

- One private group only.
- Users join via:
  - invite code or invite link.
- Each user belongs to **exactly one group**.
- One group admin role.

---

### 2. Monthly goals

Goals are:

- per user
- per month

Each user has:

- `cardio_target_km`
- `gym_target_sessions`

Goals reset every month but **history must be preserved**.

Defaults may be inherited from group-level defaults, but the stored model must be:

- user + month specific.

---

### 3. Activity logging

There are exactly two activity types.

#### A. Cardio entry (manual)

Fields:

- date
- distance in km (float)
- optional Strava URL (plain text only)

Rules:

- multiple cardio entries per day are allowed
- aggregation is by month

---

#### B. Gym session

- date
- simple confirmation (checkbox / toggle)

Rules:

- at most **one gym session per user per day**

No other metadata.

---

### 4. Dashboard / overview

For a selected month (default: current month):

For all group members, show:

- name
- cardio completed / cardio target
- gym sessions completed / gym target
- simple visual progress indicator (bar or percentage)

---

### 5. Activity feed (very lightweight)

- show recent entries from all members
- only:
  - who
  - type (cardio / gym)
  - date
  - distance (if cardio)

No comments or interactions.

---

### 6. History

- user can switch month
- see historical progress and totals

---

### 7. Offline support

- allow creating entries while offline
- sync when network is available
- conflicts must be handled safely (no duplicate gym sessions per day)

---

## UX and design constraints

- mobile-first
- minimal UI
- few screens
- optimize for speed of entry
- charts only if trivial
- correctness over visual polish

---

## Data model (must be explicit)

You must design and justify tables for at least:

- users (Supabase auth users, referenced properly)
- groups
- group_members
- monthly_goals
- cardio_entries
- gym_sessions

Important constraints:

- gym session must be unique for:
  - (user_id, date)
- cardio entries may be many per day
- foreign keys everywhere
- proper indexes for:
  - user_id
  - group_id
  - date
  - month
- clear month representation (e.g. `month_start_date`)

Do **not** collapse everything into a single generic activities table if it complicates constraints.

---

## Logic & correctness requirements

- Month boundaries must be **timezone safe**.
- All aggregations (totals per user per month) must be done using:
  - SQL views and/or
  - Supabase RPC
  - not only client-side logic.
- Group goals must be editable only by group admin.
- A user may only modify their own cardio entries and gym sessions.

---

## Security / RLS (mandatory)

Define full RLS policies so that:

- users can only read data belonging to their group
- users can only insert/update/delete their own cardio and gym rows
- users can only read other members’ data within the same group
- only group admin can:
  - create or update monthly goals for other users
  - modify group defaults

---

## API usage pattern

Use the Supabase client directly from the app.

Explicitly describe:

- how data is fetched for the dashboard
- how monthly aggregation is queried
- how offline entries are queued and synced

---

## Required deliverables (Plan mode output)

Produce all of the following:

### 1. Architecture

- concrete framework choice (Expo + navigation + state solution)
- brief justification

---

### 2. Database schema (SQL)

- full table definitions
- indexes
- unique constraints
- foreign keys
- recommended views / RPC functions for aggregation

---

### 3. RLS policies (SQL)

- full policies for each table

---

### 4. Frontend structure

Provide a concrete file / folder structure, for example:

- `/app`
- `/components`
- `/screens`
- `/services/supabase`
- `/hooks`
- `/types`

---

### 5. Key UI screens and components

At minimum:

- Auth / join group
- Dashboard
- Add cardio entry
- Add gym session
- Activity feed
- Month selector

---

### 6. Data flow

For:

- adding a cardio entry
- marking a gym day
- loading dashboard data

Describe exact request → DB → aggregation → UI flow.

---

### 7. Step-by-step implementation plan

From empty project to working MVP.

---

## Hard scope boundary

Do **not** add:

- streaks
- leaderboards
- reminders
- notifications
- achievements
- analytics dashboards
- social features

Deliver only the MVP described above.
