# Nexus Books

Nexus Books is a digital reading room for book discovery, public-domain reading and audio, personal files, and a private reading shelf. The app makes provider and access information visible instead of treating every catalog result as a free ebook.

## Start the app

```sh
npm ci
npm run dev
```

The app is built for the GitHub Pages project path `/ebook/`.

## Current integrations

- **Open Library Search API** — broad title, author, ISBN, subject, and keyword discovery. Requests are made for a reader's search, not as a bulk metadata import.
- **Internet Archive Advanced Search** — additional catalog metadata. An item result does not imply its text is freely readable; links go to the Archive item record.
- **Project Gutenberg** — the reader loads selected public-domain editions from their text endpoint.
- **LibriVox** — volunteer-recorded public-domain audiobook discovery and direct chapter playback where the API returns a chapter URL.
- **Google Books** — optional Supabase Edge Function adapter. It stays off until you deploy it and configure your own Google Books key server-side.

These public catalogs do not require an “uncensored key.” Search has no genre allowlist. Availability still follows the source, local law, and the provider's reader or lending controls.

## Supabase account sync

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`; set `VITE_SUPABASE_URL` and the project's publishable/anon key.
3. Run `supabase db push` after linking the project. The migration enables row-level security on user-owned data.
4. Configure the Supabase Auth site URL and allowed redirect URLs for the live Pages URL.
5. Rebuild and deploy. Do not put a service-role key into any `VITE_*` variable.

Without Supabase the shelf stays in browser local storage, personal book files stay in IndexedDB, and discovery/audio still work.

## Google Books (optional)

Google's Books API requires a key or access token for public API requests. This project includes an authenticated Supabase Edge Function so the key can stay on the server. Follow `supabase/functions/README.md`; set `VITE_GOOGLE_BOOKS_ENABLED=true` only after the function is deployed. The function requires a signed-in session and an explicit allowed origin.

## GitHub Pages

The GitHub Actions workflow runs `npm ci`, tests, builds `dist`, and deploys it. Set the repository's Pages source to **GitHub Actions**. To enable Supabase in production, add the two `VITE_SUPABASE_*` values and `VITE_GOOGLE_BOOKS_ENABLED` as Actions variables, then use them in the build step. Google API keys belong in Supabase function secrets, never in repository files or the browser bundle.

## Limits in this release

- No Google OAuth, reviews, admin console, AI summaries, scheduled catalog updates, or cloud file-upload UI yet.
- User-uploaded EPUB/PDF/TXT files are private to that browser's IndexedDB in this build. The migration prepares a private Supabase Storage bucket, but no upload/sync UI is wired to it.
- Catalog coverage and availability can be incomplete. The app never claims a book can be read just because its metadata was found.

See `DEVELOPMENT_STATUS.md` for the delivered features and remaining setup.
