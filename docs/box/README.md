# A Box folder, one phone clip and a missing punchline

The family kept four imperfect copies of the same Christmas voicemail and one unrelated recording. A Fly Sprite started with code and checksums. Its only source for the five synthetic WAVs was the official Box connector.

[**Listen to the difference in 10 seconds**](https://github.com/Mattenhaim/darntape/raw/refs/heads/box-proof/docs/box/before-after.wav) · [28-second film](https://github.com/Mattenhaim/darntape/raw/refs/heads/box-proof/docs/box/DarnTape-Box.mp4) · [English / 中文 offline player](https://github.com/Mattenhaim/darntape/raw/refs/heads/box-proof/docs/box/DarnTape-Box.zip)

![Two 20-second waveforms. The old phone fills the last 2.1 seconds of missing audio.](recovery.png)

## What the agent did

1. It listed a single private Box folder. It downloaded the damaged message, a party recording, a laptop copy and an inbox attachment. It rejected the party take. The other two backups recovered 78,400 samples, including Mom’s laugh.
2. It left 33,600 samples silent. To test a potential repair it needed both sides of that gap. It computed a window from 12.5 to 16.4 seconds. The old phone already held a separate file of precisely that length in the folder.
3. It reused four verified files from its temporary cache and downloaded just that fifth file. The last repair uses 2.1 seconds from the 3.9-second excerpt. The rest provides context. The result matches the SHA-256 of the original recording held out of the experiment.

The file download is a normal Box content request for a pre-cut excerpt. DarnTape computes the window. It never asks Box to trim media. The ten-second listening test adds familiar context by playing 11.2–16.2 seconds twice, first with the gap and then with the repair.

| Read order | WAV | Bytes | Contribution |
| --- | --- | ---: | --- |
| 1 | `mom.wav` | 640,044 | 20 seconds with three dropouts |
| 2 | `party.wav` | 187,202 | Rejected by the two-sided comparison |
| 3 | `laptop.wav` | 244,546 | 2.2 seconds from the sweater story |
| 4 | `inbox.wav` | 247,914 | 2.7 seconds including a laugh |
| 5 | `old-phone.wav` | 124,844 | 2.1 seconds with Dad’s request |

The [agent log](snapshot.json) covers 19:37:43.335–19:37:48.379 UTC on 26 December 2026. The Sprites gateway returned HTTP 200 for one listing and five downloads. The audio totals 1,444,550 bytes. This measures connector responses observed by the agent. Box may perform other operations behind the gateway.

## Check the result without an account

Download the [player ZIP](https://github.com/Mattenhaim/darntape/raw/refs/heads/box-proof/docs/box/DarnTape-Box.zip), extract it and open **DarnTape-Box.html**. Select **Hear both versions**. Expand the source list to audition the rejected recording or the phone file. **Check all 16** reruns the matcher for every subset of the four backups. The comparison checks the donor chosen for each gap, the count of recovered and missing samples, and the SHA-256 of the entire output WAV. The browser needs no internet access or credentials.

For a source-level check, clone the `box-proof` branch and run the following commands with Node.js 20 or newer. No npm install is required.

```sh
git clone --branch box-proof --single-branch https://github.com/Mattenhaim/darntape.git
cd darntape
node tools/verify-box.mjs
node --test
node tools/box-player.mjs
```

The [verifier](../../tools/verify-box.mjs) checks the [actual upload](box-run.tar.gz) against a fixed allowlist of nine files and the [per-file hashes](bundle.json). It inspects the archive in memory without extracting paths. An [independent replay](../../tools/verify.mjs) applies the saved sample ranges without calling the matcher. The verifier then runs the matcher separately, with a local provider, and checks all results against both the [Box snapshot](snapshot.json) and the [previous Custom API run](../evidence/matrix.json).

The two main passes used masks 11 and 15. Bit values 1, 2, 4 and 8 select laptop, inbox, phone and party respectively. The other fourteen selections reused the same verified bytes in the private cache. The sixteen combinations do not represent sixteen sets of network requests.

## What the records establish

- [Snapshot](snapshot.json) contains the request outcomes, timestamps, file hashes, two edit lists and 16 results. [Session](session.json) records selected checks by the external test controller. The recorded times and host are self-reported. Neither provider signed these logs.
- The tested Sprite was private. Its grant required a unique name prefix and label. The policy allowed one listing and five content paths. The code only issued GET requests through the Box gateway. The underlying Box account authorization was broader, so this experiment used a dedicated account with synthetic fixtures.
- The grant was withdrawn and the disposable Sprite removed. No shared folder links or credentials are needed for the replay. The test left the submitted Custom API service and Pages demo alone.
- The original [source manifest](https://github.com/Mattenhaim/darntape/blob/0a8521ef3398dffe9631db44a8d6212f65744f4f/site/tapes/digests.json) predates this run. A match validates the controlled example. In private recordings matching edges alone cannot establish the authenticity of the words between them.

## Optional live reproduction

A live run requires your own authorized Box account, Fly account, private Sprite and sufficient compute credit. Review the [Fly pricing terms](https://fly.io/pricing/) first. Offline checks above do not create any cloud resources.

1. Copy only the five WAVs in [site/tapes](../../site/tapes) into an otherwise empty, private Box subfolder. Keep the exact file names and contents. Never use a folder containing personal or work documents.
2. Follow [Sprites connector setup](https://docs.fly.io/sprites/sprites-2/connectors) to connect Box. Scope access to a unique private Sprite name prefix and label. Leave broad access off. Permit `/2.0/folders/FOLDER_ID/items` and five exact `/2.0/files/FILE_ID/content` paths, one per file. No upload or version history paths are required.
3. Use a verified, clean copy of the [nine-file archive](box-run.tar.gz) in a fresh directory on that Sprite. Keep folder IDs private. The [runner](../../tools/box-run.mjs) uses `sprite-env connectors find box` internally and refuses a local WAV in the demo tape directory with `--require-empty`. It has no local or Custom API fallback.

```sh
# On the private Sprite after transferring the verified archive
umask 077
mkdir box-replay
cd box-replay
tar -xzf ../box-run.tar.gz
DARN_BOX_FOLDER=YOUR_NUMERIC_SUBFOLDER_ID node tools/box-run.mjs --require-empty > run.json
```

Revoke the grant and remove any disposable resources after your run. Keep raw account records private. The output uses only published synthetic names. The [two-pass agent](../../agent/box-recovery.mjs) cleans its per-run cache in a `finally` block. The dedicated replay intentionally expects the five example WAVs. For the general personal archive workflow see the [CLI](../../agent/cli.mjs) and [Box adapter](../../agent/providers.mjs).

## Rebuild the review media

- `node tools/box-player.mjs` writes a single HTML player into `dist`.
- `python tools/box-kit.py` builds the download ZIP with Python 3.10+ and Node.js, using the checked-in film, comparison WAV and snapshot.
- The optional [film renderer](../../tools/box-film.mjs) uses FFmpeg with libx264 and `@napi-rs/canvas@1.2.1`. Install that one package in a disposable checkout, then run `node tools/box-film.mjs`. The preview, film, caption tracks and comparison WAV are written to `dist/story`. The film animates the saved results. Its audio comes exclusively from the two WAV replays. Check the lossless WAVs when verifying samples.

[Back to the project](../../README.md) · [Original demo](https://mattenhaim.github.io/darntape/)
