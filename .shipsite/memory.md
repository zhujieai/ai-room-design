# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2026-12-14 · R2 is not enabled on the owner's Cloudflare account (API has no route, error 10042) and OPENAI_API_KEY is not added yet: POST /api/render answers 503 openai_not_connected (checked before storage) / r2_not_connected, and  — why: The render pipeline needs R2 (PHOTOS bucket, 24h purge) + the OpenAI key; bucket names planned: ai-room-design-preview / ai-room-design-production. Once the owner enables R2 in the dashboard, add [[r2_buckets]] PHOTOS binding under [env.preview] and [env.produ (from run_0bb95301-220)

## Lessons
_(none yet)_
