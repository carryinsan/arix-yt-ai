import { extractVideoId, fetchPublicTranscript } from "../lib/youtube.js";
import { cleanTranscript } from "../lib/cleaner.js";

// Lightweight warm-instance cache to avoid duplicate upstream requests
const cache = new Map();
const MAX_CACHE_ENTRIES = 200;

function getCacheKey(videoId, lang, options) {
  return JSON.stringify([
    videoId,
    lang || "",
    Boolean(options?.removeFillers ?? true),
    Boolean(options?.removeCtaBloat ?? true),
    Boolean(options?.removeStageCues ?? true)
  ]);
}

function setCache(key, value) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }
  cache.set(key, value);
}

export default async function handler(req, res) {
  if (req.method !== "POST" && req.method !== "GET") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Method not allowed. Use GET or POST." });
  }

  const totalStart = performance.now();

  try {
    let url = "";
    let lang = "";
    let options = {};

    if (req.method === "GET") {
      url = String(req.query?.url || "");
      lang = String(req.query?.lang || "");
    } else {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      url = String(body.url || "");
      lang = body.lang ? String(body.lang) : "";
      options = body.options && typeof body.options === "object" ? body.options : {};
    }

    const videoId = extractVideoId(url);
    if (!videoId) {
      return res.status(400).json({ ok: false, error: "Provide a valid YouTube video URL or 11-character video ID." });
    }

    const cacheKey = getCacheKey(videoId, lang, options);
    const cached = cache.get(cacheKey);
    if (cached) {
      res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
      return res.status(200).json({
        ...cached,
        cached: true,
        stats: {
          ...cached.stats,
          totalLatencyMs: Number((performance.now() - totalStart).toFixed(2))
        }
      });
    }

    const fetched = await fetchPublicTranscript(videoId, lang || undefined);
    if (!fetched.ok) {
      return res.status(fetched.status || 502).json({
        ok: false,
        videoId,
        error: fetched.error
      });
    }

    const cleaned = cleanTranscript(fetched.rawText, options);
    const payload = {
      ok: true,
      videoId,
      cached: false,
      transcript: cleaned.transcript,
      stats: {
        ...cleaned.stats,
        segmentCount: fetched.segmentCount,
        totalLatencyMs: Number((performance.now() - totalStart).toFixed(2))
      }
    };

    setCache(cacheKey, payload);
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).json(payload);
  } catch {
    return res.status(400).json({ ok: false, error: "Invalid request payload." });
  }
}
