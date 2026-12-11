/**
 * Zero-dependency, deterministic YouTube transcript cleaner.
 * Strips timestamps, stage cues, duplicate rolling lines, optional verbal fillers,
 * and common YouTube CTA/sponsor boilerplate.
 */

const DEFAULT_OPTIONS = {
  removeFillers: true,
  removeCtaBloat: true,
  removeStageCues: true,
  paragraphSentences: 4
};

const HTML_ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " "
};

const CTA_PATTERNS = [
  /\b(?:don'?t forget to|make sure to|be sure to|please)?\s*(?:like|hit that like|smash that like|subscribe|hit the bell|ring the bell|turn on notifications)\b[^.!?]*[.!?]?/gi,
  /\bthis video is sponsored by\b[^.!?]*[.!?]?/gi,
  /\bcheck out the link(?:s)? in the description\b[^.!?]*[.!?]?/gi,
  /\bthanks? for watching\b[^.!?]*[.!?]?/gi,
  /\bsee you in the next (?:video|one|episode)\b[^.!?]*[.!?]?/gi
];

function decodeEntities(text) {
  let out = text;
  // Handle double-encoded entities occasionally returned in YouTube XML captions
  for (let i = 0; i < 2; i++) {
    out = out.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (m) => HTML_ENTITIES[m] || m);
  }
  return out;
}

function isTimestampOrMetaLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^(WEBVTT|Kind:|Language:|NOTE\b|STYLE\b|REGION\b)/i.test(trimmed)) return true;
  if (/^\d+$/.test(trimmed)) return true;
  if (/^\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\s*-->\s*\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?.*$/.test(trimmed)) {
    return true;
  }
  if (/^\[?\(?\d{1,2}:\d{2}(?::\d{2})?\)?\]?$/.test(trimmed)) {
    return true;
  }
  return false;
}

export function cleanTranscript(rawInput, userOptions = {}) {
  const start = performance.now();

  if (typeof rawInput !== "string") {
    return { ok: false, error: "Input must be a string." };
  }

  const opts = { ...DEFAULT_OPTIONS, ...userOptions };
  const originalChars = rawInput.length;

  let text = rawInput.replace(/\r\n?/g, "\n");
  text = decodeEntities(text);
  text = text.replace(/<\d{1,2}:\d{2}:\d{2}\.\d{3}>/g, "");
  text = text.replace(/<\/?[a-z][^>]*>/gi, "");

  const rawLines = text.split("\n");
  const cleanedLines = [];
  let prevNormalized = "";

  for (let line of rawLines) {
    if (isTimestampOrMetaLine(line)) continue;

    line = line.replace(/^\s*\[?\(?\d{1,2}:\d{2}(?::\d{2})?\)?\]?\s*[-–:]?\s*/, "");
    line = line.replace(/^\s*>>\s*/, "");

    if (opts.removeStageCues) {
      line = line.replace(/\[[^\]]{1,40}\]/g, " ");
      line = line.replace(/\((?:music|applause|laughter|cheering|sighs?|inaudible|crosstalk|beep)\)/gi, " ");
    }

    line = line.replace(/\s+/g, " ").trim();
    if (!line) continue;

    const norm = line.toLowerCase();
    if (norm === prevNormalized) continue;
    if (prevNormalized && norm.startsWith(prevNormalized) && cleanedLines.length > 0) {
      cleanedLines[cleanedLines.length - 1] = line;
      prevNormalized = norm;
      continue;
    }

    cleanedLines.push(line);
    prevNormalized = norm;
  }

  let merged = cleanedLines.join(" ");

  if (opts.removeCtaBloat) {
    for (const pattern of CTA_PATTERNS) {
      merged = merged.replace(pattern, " ");
    }
  }

  if (opts.removeFillers) {
    merged = merged.replace(/\b(?:um+|uh+|erm+|hmm+|ah+)\b[,.]?/gi, " ");
    merged = merged.replace(/\b(?:you know|i mean|sort of|kind of)\b,\s*/gi, " ");
  }

  merged = merged
    .replace(/\s+([.,!?;:])/g, "$1")
    .replace(/([.,!?;:])(?=[A-Za-z])/g, "$1 ")
    .replace(/\s{2,}/g, " ")
    .trim();

  const sentencesPerPara = Number(opts.paragraphSentences) || 0;
  let formatted = merged;
  if (sentencesPerPara > 0 && merged.length > 0) {
    const sentences = merged.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [merged];
    const paragraphs = [];
    for (let i = 0; i < sentences.length; i += sentencesPerPara) {
      paragraphs.push(
        sentences
          .slice(i, i + sentencesPerPara)
          .map((s) => s.trim())
          .filter(Boolean)
          .join(" ")
      );
    }
    formatted = paragraphs.join("\n\n");
  }

  const cleanedChars = formatted.length;
  const wordCount = formatted ? formatted.split(/\s+/).filter(Boolean).length : 0;
  const reductionPct =
    originalChars > 0 ? Math.max(0, Math.round(((originalChars - cleanedChars) / originalChars) * 100)) : 0;
  const latencyMs = Number((performance.now() - start).toFixed(2));

  return {
    ok: true,
    transcript: formatted,
    stats: {
      originalChars,
      cleanedChars,
      wordCount,
      reductionPct,
      latencyMs
    }
  };
}
