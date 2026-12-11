import { extractVideoId, fetchPublicTranscript } from "../lib/youtube.js";
import { cleanTranscript } from "../lib/cleaner.js";

const MAX_URLS_PER_BATCH = 10;
const CONCURRENCY = 3;

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await worker(items[current], current);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed. Use POST." });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { urls, lang, options } = body;

    if (!Array.isArray(urls) || urls.length === 0) {
      return res.status(400).json({ ok: false, error: "Provide a non-empty 'urls' array." });
    }

    if (urls.length > MAX_URLS_PER_BATCH) {
      return res.status(413).json({
        ok: false,
        error: `Batch limit is ${MAX_URLS_PER_BATCH} URLs per request to respect serverless timeouts and upstream rate limits.`
      });
    }

    const start = performance.now();

    const results = await mapWithConcurrency(urls, CONCURRENCY, async (rawUrl) => {
      const videoId = extractVideoId(String(rawUrl || ""));
      if (!videoId) {
        return { url: rawUrl, ok: false, error: "Invalid YouTube URL or video ID." };
      }

      const fetched = await fetchPublicTranscript(videoId, lang || undefined);
      if (!fetched.ok) {
        return { url: rawUrl, videoId, ok: false, error: fetched.error };
      }

      const cleaned = cleanTranscript(fetched.rawText, options);
      return {
        url: rawUrl,
        videoId,
        ok: true,
        transcript: cleaned.transcript,
        stats: {
          ...cleaned.stats,
          segmentCount: fetched.segmentCount
        }
      };
    });

    const succeeded = results.filter((r) => r.ok).length;

    return res.status(200).json({
      ok: true,
      summary: {
        total: results.length,
        succeeded,
        failed: results.length - succeeded,
        totalLatencyMs: Number((performance.now() - start).toFixed(2))
      },
      results
    });
  } catch {
    return res.status(400).json({ ok: false, error: "Invalid JSON payload." });
  }
}
