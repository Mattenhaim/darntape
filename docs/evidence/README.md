# Replaying a real Sprite run

[**Recompute in your browser**](https://mattenhaim.github.io/darntape/) · [Offline kit](https://github.com/Mattenhaim/darntape/releases/download/v1.1.0/DarnTape-offline.zip) · [Trial Sprite](https://darntape-camim.sprites.app/) · [Full job](https://darntape-camim.sprites.app/api/mend/15) · [Missing phone](https://darntape-camim.sprites.app/api/mend/11)

Choose **Fly Sprite run log → Check all 16 combinations**. The browser checks the five source files, replays the two saved edit lists and runs the matcher on each of the 16 possible selections. It compares the chosen sources, restored and missing sample counts, and complete SHA-256 hashes to the saved results below. This independent browser check works after the trial. Only the trial links above contact Fly.

On December 26, 2026, the production Sprite was launched from a bundle with exactly four WAVs. The 3.9-second phone excerpt was left out. A **Sprites Custom API** connection supplied it from a link-shared GitHub Gist at a pinned revision. Only synthetic material was used. When the agent had two repairs but the final words were still missing, it could request that excerpt. The player can also request the same clip for audition. Its verified bytes persist on the Sprite, so future reads can show cache hits.

## Two receipts

| Input | Matching samples | Still open | Decision |
| --- | ---: | ---: | --- |
| [No phone](run-11.json) | 78,400 | 33,600 | Keep 2.1 seconds of silence |
| [All four choices](run-15.json) | 112,000 | 0 | Output matches the withheld WAV |

Search the second receipt's journal for `old-phone.wav`. The first full HTTP scan reports a 124,844-byte read through `custom_api`. The other four reads are explicitly marked `folder`. Only the fixed synthetic clip is accepted. An untrusted reply, changed digest or disabled connector on a cold cache produces no online repair.

The [matrix](matrix.json) was computed from the public HTTP endpoint. Each bit in the mask selects one backup. Laptop is 1, Inbox is 2, Old phone is 4, and Party mix is 8. A mask of 11 excludes the phone. The unrelated recording adds zero samples in every comparison.

## Check without the cloud

From the repository root, run the following on Node 20+.

```sh
node tools/verify.mjs docs/evidence/run-11.json
node tools/verify.mjs docs/evidence/run-15.json
```

The verifier opens the supplied example WAVs, checks the named input hashes, applies the declared sample offsets and gains, and compares the new WAV to the receipt. The full demo result also has to match the previously published reference digest. The checks establish reproducibility. The provider labels come from the application logs. Fly.io has not independently signed them.

To repeat every live combination while the trial is available, run `node tools/check-deployment.mjs https://darntape-camim.sprites.app/`. This wakes the Sprite. The exported matrix, film and local player are independent of the service remaining online.
