# Private provider configuration

The Google Books adapter runs in a Supabase Edge Function. It reads the API key from the function environment, so the secret never enters a Vite bundle or GitHub Pages artifact. The function requires a valid signed-in Supabase session (`verify_jwt = true`).

Set `GOOGLE_BOOKS_API_KEY` and `NEXUS_ALLOWED_ORIGIN=https://dhruv021108.github.io` as Supabase function secrets, then deploy `google-books`. In the frontend build environment, set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_GOOGLE_BOOKS_ENABLED=true`. The anon/publishable key is browser-visible by design; protect user data with the included RLS migration. Never use a service-role key in the frontend.

Deploy with the Supabase CLI from this directory:

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set GOOGLE_BOOKS_API_KEY=YOUR_KEY NEXUS_ALLOWED_ORIGIN=https://dhruv021108.github.io
supabase db push
supabase functions deploy google-books
```

The app remains usable without Supabase or Google Books. Open Library, Internet Archive metadata, Project Gutenberg editions, and LibriVox discovery remain available without private API credentials.
