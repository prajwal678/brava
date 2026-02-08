# Brava

Private fitness accountability app for a friend group. Tracks monthly cardio km and gym sessions.

## Prerequisites

- Node.js >= 18
- A [Supabase](https://supabase.com) project (free tier)

## Supabase setup

1. Create a project at [supabase.com](https://supabase.com).
2. Open the SQL Editor and run these files **in order**:
   - `supabase/schema.sql`
   - `supabase/rls.sql`
   - `supabase/functions.sql`
3. In **Authentication > URL Configuration**, add these redirect URLs:
   - `brava://auth/callback` (native)
   - `http://localhost:8081/auth/callback` (web dev; change port if different)
4. (Optional) In **Authentication > Providers > Email**, turn off **Confirm email** so users can sign in right after sign up. If you leave it on, they must click the confirmation link in the email first.
5. Copy your project URL and anon key from **Settings > API**.

## Local setup

```bash
cp .env.example .env
# fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY

npm install
npx expo start
```

Press `w` for web, `i` for iOS simulator, `a` for Android emulator.

## Build

```bash
npx expo export --platform web   # static web build → dist/
npx eas build --platform ios     # iOS via EAS
npx eas build --platform android # Android via EAS
```

## Project structure

```
app/          # screens (Expo Router)
src/          # hooks, contexts, components, services, types
supabase/     # schema, RLS policies, RPC functions
doc.md        # full architecture docs
```
