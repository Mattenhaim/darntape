# DarnTape

A personal audio archivist for Fly.io Hack-mas 2026.

Mom left a 20-second Christmas message. Seven seconds disappeared, including her laugh. Can you get them back without inventing a single sample of her voice?

DarnTape checks the sound on **both sides** of each dropout against overlapping copies. It recovers a segment only when it can point to a source. If the copies disagree it leaves the gap for review. The supplied fictional message was made with OpenAI Sound. The recovery engine does no speech generation.

## Try the agent

Use Node.js 20 or later. There are no runtime dependencies.

```sh
npm test
node agent/cli.mjs --demo --exclude old-phone.wav
node agent/cli.mjs --demo
```

The first run leaves 2.1 seconds open. The second finds the old phone backup and recovers the rest. Each run writes a WAV and a sample-by-sample edit list in a new content-addressed directory under `archive`. No complete reference recording ships with the demo. The output can be checked against the SHA-256 digest of the withheld clean WAV.

The archive adapters are designed for official Fly Sprites 2 connectors. The public demo uses only checksum-pinned example tapes. Personal recordings stay separate.
