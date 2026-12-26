# DarnTape

**Can you bring back Mom’s laugh without cloning her voice?**

[**Try DarnTape in your browser →**](https://mattenhaim.github.io/darntape/) · [40-second film](https://mattenhaim.github.io/darntape/watch/) · [Download offline kit](https://github.com/Mattenhaim/darntape/releases/download/v1.1.0/DarnTape-offline.zip) · [中文](https://mattenhaim.github.io/darntape/#zh)

**For Hack-mas judges** — Open the [interactive demo](https://mattenhaim.github.io/darntape/) and click **Mend 3 gaps**. Click **Matches saved Fly run** to compare your result with the [Sprite evidence](docs/evidence/). The demo computes the repair on your device, even if the [trial Sprite](https://darntape-camim.sprites.app/) is unavailable. No login or install.

> **More to try from this Hack-mas entry**
>
> [**Try the one-second reply**](https://mattenhaim.github.io/darntape/studio/?case=reply) · [17 s film](https://mattenhaim.github.io/darntape/studio/watch/) — In your browser, bridge two broken copies and bring back a 2.7-second passage.
>
> [**Replay the Fly Sprite + Box run**](https://mattenhaim.github.io/darntape/box/) · [28 s film](https://mattenhaim.github.io/darntape/box/watch/) — Hear how a fifth file brought the total from 4.9 to 7 seconds. Check all 16 combinations against the [saved Box evidence](https://github.com/Mattenhaim/darntape/tree/box-proof/docs/box).
>
> The submitted version uses Custom API. The Box run was a separate test. [Studio source](https://github.com/Mattenhaim/darntape/tree/studio) · [Offline companion](https://github.com/Mattenhaim/darntape/releases/tag/studio-2026)

Mom wore the sweater you knitted her to a Christmas party. Dad laughed so hard he spilled his coffee. Then he called from work with a request. **The last line is missing.**

DarnTape is a personal audio archivist for Fly.io Hack-mas 2026. It finds overlapping copies of a broken recording, checks both sides of each gap and returns an edit list you can listen to. If it runs out of evidence, it works out how little of the original you need to ask someone for. The story and voice are fictional. The repair process generates no speech.

[![A holiday sweater with an audio waveform and three colored lights](site/watch/cover.jpg)](https://mattenhaim.github.io/darntape/watch/)

## A listening test in four clicks

1. Uncheck **Old phone**. Leave the party mix on. It's a decoy.
2. Choose **Mend 3 gaps**. You get 4.9 seconds back. Inspect the open gap to see the agent ask for just 3.9 seconds from the same take, including enough sound around the missing line to test it.
3. Check **Old phone** again. The last 2.1 seconds come back. Choose **Inspect** on the second repair and compare the silence, the repaired laugh and its source in `inbox.wav`.
4. Turn on **Sweater mode**. The waveform becomes a knitted stripe. A light comes on for each supported repair. Save a playable HTML card for someone you trust.

Click **Fly Sprite run log** before repairing, or **Matches saved Fly run** afterwards. Choose **Check all 16 combinations** to recompute every selection and check the source choices, recovered sample counts and complete WAV hashes. Two full edit lists can also be downloaded and replayed independently. **Use my files** processes your personal WAVs in the browser. The web service accepts only predefined demo choices.

## If a link is unavailable

The [offline kit](https://github.com/Mattenhaim/darntape/releases/download/v1.1.0/DarnTape-offline.zip) includes a standalone player, the captioned film and the original application records. Unzip and open **DarnTape.html** in a current browser. The [MP4](https://github.com/Mattenhaim/darntape/releases/download/v1.1.0/DarnTape-demo.mp4) also downloads separately.

The [Pages app](https://mattenhaim.github.io/darntape/) includes the matcher and all five synthetic audio files in one document. When the footer says **offline ready**, a verified copy of that document is available for a return visit in the same browser. Browser storage can be cleared. Save the ZIP for a durable copy.

## What the agent decides

**Live on Fly.** The production bundle has four WAVs. It omits the phone excerpt. A [Sprites Custom API connector](https://docs.fly.io/sprites/api/connectors/create-a-custom-api-connector) fetches one pinned, synthetic 3.9-second reply from a link-shared GitHub Gist. The agent reads that excerpt when the primary search leaves a gap. The player also requests a preview so you can listen before running a repair. A verified disk cache covers later previews and scans. No GitHub account token is granted to the Sprite.

A deterministic search policy opens working copies in increasing order of cost. A remaining gap can trigger another search in a reserve copy, or an opt-in check of previous Box versions in a private scan. A contradiction prompts a listening comparison. A missing match preserves the gap. The agent checks its output by replaying the edits, writes a receipt and remembers the last recovery count for the next CLI run.

In the demo, three excerpts supply **112,000 samples** at 16 kHz. The complete reference WAV is excluded from the source set. A successful recovery exactly matches its [published SHA-256](site/tapes/digests.json). That is a property of this controlled example. With your recordings, an edit list proves how the output was assembled. Matching edges cannot authenticate the words between them.

## Reproduce it

Use Node.js 20 or later. The project has no npm dependencies.

```sh
npm test
node tools/verify.mjs docs/evidence/run-15.json
node agent/cli.mjs --demo --exclude old-phone.wav
node agent/cli.mjs --demo
npm start
```

Open [localhost](http://127.0.0.1:8080/). Each CLI run prints its ID, outcome and recovered duration. The second run reports a 2.1-second gain if the previous run used the same input. Look under `archive/<id>/` for the WAV and receipt.

```sh
node tools/verify.mjs archive/RUN_ID/receipt.json site/tapes archive/RUN_ID/mended.wav
node tools/portable.mjs dist/DarnTape.html
npm run pages
```

Replace `RUN_ID` with the identifier printed by the CLI. The verifier reads the original copies and applies the recorded sample offsets independently of the matching engine. The portable player embeds the tapes, evidence, fonts and worker. The Pages build writes to `dist/pages` and adds an offline cache scoped to the public player. The Sprite service remains a separate deployment.

## Under the hood

The [live deployment audit](docs/evidence/) includes [all 16 combinations](docs/evidence/matrix.json) and two independent replay fixtures. The [first run with all copies](docs/evidence/run-15.json) records a 124,844-byte read via `custom_api`. The [run without the phone](docs/evidence/run-11.json) has 33,600 open samples. The checked-in copies let you reproduce both after the trial ends.

| Area | Where to look |
| --- | --- |
| Deployment and connectors | [Run on Sprites](docs/sprite.md) · [Custom API](agent/reply.mjs) · [Other adapters](agent/providers.mjs) |
| Decisions and limits | [Method](docs/method.md) · [Agent](agent/archivist.mjs) · [Matcher](site/mender.js) |
| Checks | [Edit-list verifier](tools/verify.mjs) · [16-combination deployment test](tools/check-deployment.mjs) |
| Keepsake | [Knitting and offline card](site/sweater.js) · [Film with captions](site/watch/) |

DarnTape works with dropouts that preserve the original timeline. A clipped excerpt from the same take can help. An unrelated reading, a time-compressed edit or a deleted stretch with no time left in the file usually cannot.

The sample voice was created with OpenAI Sound. The film contains a damaged preview and the recovered audio. The cassette, sweater and interface are original project artwork. Bundled typefaces include their [license files](site/fonts/).
