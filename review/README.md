# DarnTape companion pages

[Try Studio](https://mattenhaim.github.io/darntape/studio/?case=reply) · [Replay the Box run](https://mattenhaim.github.io/darntape/box/) · [Download both players](https://github.com/Mattenhaim/darntape/releases/download/studio-2026/DarnTape-Companion.zip)

Both players run in the browser. The Box player recomputes the edits and checks them against the [saved cloud results](../docs/box/). A viewer needs no credentials or live service. Studio's one-second reply is simulated from a synthetic recording. To see what the new matcher can do with other cuts, try **New gap**, or deliberately **Add a conflict** to make it abstain.

## Reproduce the public version

Use Node.js 22.13 or later from this branch's root. No package install is required.

```sh
node tools/verify-box.mjs
node tools/check-studio.mjs review/studio/DarnTape-1s.zip site/tapes/inbox.wav
node tools/companion.mjs
node --test tests/*.test.mjs
```

The build checks the Box evidence and the Studio case before assembling the two pages. It writes two portable players in `dist/` and thirteen static files in `dist/public/`. The portable players embed their own fonts and synthetic recordings. Open either HTML file in a browser. The portable Studio starts with overlapping clips. Select **Shorten both** for the same starting point as the online challenge.

The public site adds only `studio/` and `box/` alongside the [original player](https://mattenhaim.github.io/darntape/). For a local preview of the two films, their parent directory also needs the original `site/fonts/` and `site/logo.svg`. The existing root and its offline cache are independent of this build.

| Page | What to check |
| --- | --- |
| [One-second reply](https://mattenhaim.github.io/darntape/studio/?case=reply) | Choose **Try a 1-second reply**. Inspect the edits and compare the restored audio with the hidden original. |
| [Box replay](https://mattenhaim.github.io/darntape/box/) | Choose **Hear both versions**, then **Check all 16**. Compare the local hashes with the saved Fly runs for Box and Custom API. |
| [Studio film](https://mattenhaim.github.io/darntape/studio/watch/) and [Box film](https://mattenhaim.github.io/darntape/box/watch/) | Listen to the synthetic before/after examples with English or Chinese subtitles. MP4 downloads contain both tracks. |

The [one-second case](studio/DarnTape-1s.zip) contains the damaged example, the partial backups, the reply, the output and an edit record. Open it under **My audio → Verify a case ZIP**. The source archive and these examples contain only synthetic audio. Case files you make yourself can include private audio. Keep those local.
