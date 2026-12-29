# Between

Between is a small reading room for discovering public domain books and audiobooks.

## Run locally

Open `index.html` in a modern browser. The app uses browser `fetch` calls, so serving this folder from a local static server is recommended if direct file access is blocked.

## Sources

- Open Library Search API supplies book discovery and cover metadata. It does not require an API key.
- Project Gutenberg supplies public domain reading text for supported classics.
- LibriVox supplies public domain audiobook catalog information and chapter audio. It does not require an API key.

The app stores the reader's shelf in that browser's local storage. No account or backend is included.

## GitHub Pages

This is a static site. Put `index.html` at the root of a GitHub repository, then enable Pages for the `main` branch and `/ (root)` in the repository's Pages settings.

