import test from "node:test";
import assert from "node:assert/strict";
import { cleanTranscript } from "../lib/cleaner.js";
import { extractVideoId } from "../lib/youtube.js";

test("extracts video IDs from standard YouTube URL formats", () => {
  assert.equal(extractVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("https://youtu.be/dQw4w9WgXcQ?t=42"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("https://youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("https://example.com/not-youtube"), null);
});

test("strips VTT headers, timestamps, stage cues, fillers, and CTA bloat", () => {
  const sample = `WEBVTT
Kind: captions
Language: en

00:00:01.000 --> 00:00:04.000
[Music]
Um, welcome back everyone.

00:00:04.000 --> 00:00:08.000
Today we are building a fast serverless transcript cleaner.
Today we are building a fast serverless transcript cleaner.

00:00:08.000 --> 00:00:12.000
Don't forget to like and subscribe! Thanks for watching.
`;

  const result = cleanTranscript(sample);
  assert.equal(result.ok, true);
  assert.match(result.transcript, /welcome back everyone/i);
  assert.match(result.transcript, /fast serverless transcript cleaner/i);
  assert.doesNotMatch(result.transcript, /WEBVTT|00:00:|\[Music\]|subscribe|Thanks for watching/i);
});
