# DarnTape Studio · The one-second reply

**How little of a family voicemail would you have to ask someone to send again?**

[**Try the one-second reply →**](https://mattenhaim.github.io/darntape/studio/?case=reply) · [Watch 17 seconds](https://mattenhaim.github.io/darntape/studio/watch/) · [Replay the Box run](https://mattenhaim.github.io/darntape/box/) · [Offline kit](https://github.com/Mattenhaim/darntape/releases/download/studio-2026/DarnTape-Companion.zip)

Two copies stop 0.4 seconds apart. Choose **Try a 1-second reply** to hear how 0.3 seconds at each end can confirm a join and bring back a 2.7-second passage. Then choose **Add a conflict**. If two plausible copies disagree, the agent leaves the gap for you to review.

This is an optional companion to [the same Hack-mas entry](https://github.com/Mattenhaim/darntape). Studio runs in your browser. The reply comes from a synthetic reference recording. The separate Box test below ran on a Fly Sprite with the original matcher. The submitted version uses Custom API.

[Try more cases](00-STUDIO.md) · [Inspect the tests](docs/studio/) · [Build the public pages](review/) · [中文演示](https://mattenhaim.github.io/darntape/studio/?case=reply#zh)

## One last line from Box

[**Hear what the fifth file added →**](https://mattenhaim.github.io/darntape/box/) · [Watch 28 seconds](https://mattenhaim.github.io/darntape/box/watch/) · [Examine the saved run](docs/box/snapshot.json)

**A personal audio archivist on Fly Sprites, tested with the official Box connector.**

Mom left a Christmas voicemail with a laugh and a punchline. Seven seconds disappeared. DarnTape found her laugh in an inbox backup, rejected a party recording and figured out just how little of the old phone recording it still needed.

**[Hear the difference in 10 seconds](https://github.com/Mattenhaim/darntape/raw/refs/heads/box-proof/docs/box/before-after.wav)** · [Watch the 28-second film](https://github.com/Mattenhaim/darntape/raw/refs/heads/box-proof/docs/box/DarnTape-Box.mp4) · [Download the offline player · EN / 中文](https://github.com/Mattenhaim/darntape/raw/refs/heads/box-proof/docs/box/DarnTape-Box.zip)

[![Two waveforms from the same private Box folder. Four files recover 4.9 seconds. One last read recovers the remaining 2.1 seconds.](docs/box/recovery.png)](docs/box/)

**Try it offline.** Unzip the [player](https://github.com/Mattenhaim/darntape/raw/refs/heads/box-proof/docs/box/DarnTape-Box.zip), open `DarnTape-Box.html` and choose **Hear both versions**. Then try **Check all 16**. No account or live Sprite needed.

**What ran on Fly.** The private Sprite started with [nine files and zero WAVs](docs/box/bundle.json). It listed one private Box folder, read four synthetic recordings and left the last gap silent. Only then did it fetch a 3.9-second file from Box. The extra audio covered a 2.1-second gap with enough context to check both edges. All 112,000 missing samples came from copies of the same take.

**Verify it.** Run `node tools/verify-box.mjs` in this branch with Node.js 20+. It checks the [upload](docs/box/box-run.tar.gz), replays the [two edit lists](docs/box/snapshot.json) and compares every backup choice against both saved cloud runs. [Read the method and limits](docs/box/) · [Inspect the agent](agent/box-recovery.mjs) · [Review the Box adapter](agent/providers.mjs).

This branch documents an additional run of the same Hack-mas project. The [submitted version](https://github.com/Mattenhaim/darntape/tree/main) uses Custom API. Its [interactive demo](https://mattenhaim.github.io/darntape/) continues to use the original evidence. The Box player replays the separate run locally. The temporary Box grant was withdrawn after testing.

---

## Original DarnTape demo

**Can you bring back Mom’s laugh without cloning her voice?**

[**Try DarnTape in your browser →**](https://mattenhaim.github.io/darntape/) · [40-second film](https://mattenhaim.github.io/darntape/watch/) · [Download offline kit](https://github.com/Mattenhaim/darntape/releases/download/v1.1.0/DarnTape-offline.zip) · [中文](https://mattenhaim.github.io/darntape/#zh)

**For Hack-mas judges** — Open the [interactive demo](https://mattenhaim.github.io/darntape/) and click **Mend 3 gaps**. Click **Matches saved Fly run** to compare your result with the [Sprite evidence](docs/evidence/). The demo computes the repair on your device, even if the [trial Sprite](https://darntape-camim.sprites.app/) is unavailable. No login or install.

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
