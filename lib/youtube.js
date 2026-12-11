/**
 * Standard YouTube URL parser and public caption fetcher.
 * Uses the standard youtube-transcript package without bot-evasion or sign-in bypasses.
 */

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function extractVideoId(input) {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (VIDEO_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();

    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && VIDEO_ID_REGEX.test(id) ? id : null;
    }

    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      const v = url.searchParams.get("v");
      if (v && VIDEO_ID_REGEX.test(v)) return v;

      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length >= 2 && ["shorts", "embed", "live", "v"].includes(parts[0])) {
        return VIDEO_ID_REGEX.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export async function fetchPublicTranscript(videoId, lang) {
  const { YoutubeTranscript } = await import("youtube-transcript");

  try {
    const config = lang ? { lang } : undefined;
    const segments = await YoutubeTranscript.fetchTranscript(videoId, config);

    if (!Array.isArray(segments) || segments.length === 0) {
      return {
        ok: false,
        status: 404,
        error: "No public captions were found for this video."
      };
    }

    const rawText = segments
      .map((seg) => (typeof seg?.text === "string" ? seg.text : ""))
      .filter(Boolean)
      .join("\n");

    return { ok: true, rawText, segmentCount: segments.length };
  } catch (err) {
    const msg = String(err?.message || err || "");

    if (/disabled|unavailable|could not find|no transcript/i.test(msg)) {
      return {
        ok: false,
        status: 404,
        error: "Captions are disabled or unavailable for this video."
      };
    }

    if (/too many requests|429|captcha|sign in|bot/i.test(msg)) {
      return {
        ok: false,
        status: 429,
        error: "YouTube rate-limited or blocked this server IP. Try again later or use the official YouTube Data API v3 for authorized videos."
      };
    }

    return {
      ok: false,
      status: 502,
      error: "Unable to fetch captions from YouTube right now."
    };
  }
}
