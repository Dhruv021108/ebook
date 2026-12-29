# Development status

Updated 2026-12-29.

## Working in this build

- React + TypeScript + Vite application with responsive dark and light themes.
- Home, discovery, recently indexed, audiobook, comics/manga, personal library, reading statistics, and settings views.
- Broad discovery against Open Library and Internet Archive metadata, with source-specific access labels and no genre allowlist.
- LibriVox catalog discovery and chapter playback, speed controls, chapter controls, and sleep timer.
- Local library, favorites, statuses, progress, JSON export, and local EPUB/PDF/TXT uploads stored in browser IndexedDB.
- EPUB.js reader, PDF.js page viewer, Project Gutenberg text reader, reading themes, font sizing, bookmarks, and local note export.
- Optional Supabase email auth and RLS-protected library sync; optional Google Books Edge Function keeps its key server-side.
- GitHub Pages build workflow and installable PWA shell.

## Needs account setup before use

- Supabase project, auth email settings, RLS migration, publishable key, and site URL for account login and cross-device sync.
- A Google Books API key stored as a Supabase function secret and function deployment for Google Books search.
- Private file uploads are stored in IndexedDB in this build; the private Storage bucket/policies are included for a later cloud upload UI.

## Not implemented yet

- Google OAuth, administrator dashboard, reviews/ratings, public reading lists, scheduled refresh jobs, full-text sync of highlights, background media-session controls, remote cloud file upload, and AI assistant.
- Open Library and Internet Archive availability data is provider-reported and can be incomplete; a catalog listing is never treated as permission to read or download a full book.
