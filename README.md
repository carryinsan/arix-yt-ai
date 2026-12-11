# CleanScript — YouTube Link to Bloat-Free Transcript (Vercel)

A zero-API-key Vercel project where users paste a YouTube video link and receive a clean, bloat-free transcript.

## Features
- **Link-only input** — supports `youtube.com/watch?v=...`, `youtu.be/...`, `/shorts/...`, `/embed/...`, and raw 11-character video IDs.
- **Zero external API keys** — fetches publicly available captions via `youtube-transcript` and cleans them deterministically in Node.js.
- **Bloat removal** — strips timestamps, `[Music]`/`[Applause]` cues, HTML entities, duplicate rolling caption lines, verbal fillers, and common CTA/sponsor boilerplate.
- **Edge & warm caching** — caches cleaned responses via `Cache-Control` and a lightweight in-memory map for fast repeat lookups.
- **Endpoints**:
  - `POST /api/transcript` (`{ "url": "https://www.youtube.com/watch?v=..." }`) or `GET /api/transcript?url=...`
  - `POST /api/batch` (`{ "urls": ["..."] }`, up to 10 URLs per request with bounded concurrency and per-item error isolation)

## Deploy to Vercel
1. Push all files from this archive directly to a GitHub repository.
2. Import the repository in [Vercel](https://vercel.com/new) and deploy (no environment variables required).

## Important Operational Note
This project uses standard public caption fetching without bot-blocker bypasses or sign-in circumvention. Because YouTube enforces rate limits and bot checks on cloud datacenter IPs (including Vercel), high-volume parallel requests may receive `429` responses. For high-throughput or guaranteed production access to captions on videos you own or manage, use the official **YouTube Data API v3** (`captions.download`) with OAuth 2.0.
