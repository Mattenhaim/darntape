# DarnTape Studio · The one-second reply

**[Open Studio](https://mattenhaim.github.io/darntape/studio/) or [jump to the one-second reply](https://mattenhaim.github.io/darntape/studio/?case=reply).** This companion runs on your device. The submitted version uses Custom API. The [Box replay](https://mattenhaim.github.io/darntape/box/) verifies the previously recorded run of the original matcher. The expanded matcher and optional history path have been tested locally only.

## A 30-second listening test

1. Open [the starting example](https://mattenhaim.github.io/darntape/studio/) or open **DarnTape-Studio.html** from the [offline kit](https://github.com/Mattenhaim/darntape/releases/download/studio-2026/DarnTape-Companion.zip). Choose **Mend & listen**. A missing laugh returns. Neither backup spans the gap on its own.
2. Choose **Shorten both**. Now the clips stop 0.4 s apart. Choose **Try a 1-second reply**. The agent checks 0.3 s against each end, then uses the middle once.
3. Choose **Add a conflict**, then **Review copies**. A contradictory edit should leave the disputed section alone.
4. To challenge the example, try a new gap or give it your own intact audio with **My audio → Try a clean file**. The local worker gets a damaged copy, chosen excerpts and optional gap times. It has no access to the reference signal.
5. To review a saved repair, open **My audio → Verify a case ZIP**. Toggle Backup 3 in `DarnTape-1s.zip`. The recording needs another second again.

## Build and check locally

Use Node.js 22.13 or later. The offline app and its tests have no npm dependencies. Run the commands from the extracted source directory.

```sh
node tools/studio.mjs
node tools/studio-case.mjs
node tools/check-studio.mjs dist/cases/DarnTape-1s.zip site/tapes/inbox.wav
node tools/verify-box.mjs
node --test tests/*.test.mjs
```

The first command creates `dist/DarnTape-Studio.html`. No cloud account, server or sign-in is needed for the bundled interface. If a viewer blocks local scripts, open the downloaded HTML in a full browser. The [engineering notes](docs/studio/) include an optional loopback hosting command, a local agent example and the experiments.

## Where the evidence lives

| Evidence | Scope |
| --- | --- |
| [Submitted project](https://github.com/Mattenhaim/darntape) | Original Custom API integration and [interactive site](https://mattenhaim.github.io/darntape/) |
| [Box run](docs/box/) | Separate earlier trial on an isolated Fly Sprite, with five synthetic recordings and 16 reproducible combinations |
| [Studio results](docs/studio/) | New joins, small requests, local replay and a separate non-exportable audition for re-encoded clips |
| [Optional agent](agent/studio.mjs) | Same existing provider adapter. Version and budget tests use in-memory Box responses. No updated cloud deployment is claimed. |

A match proves that a particular edit can be reconstructed. It cannot establish what anyone said. For real recordings, keep the originals and listen to the excerpts. A case ZIP includes audio. Do not post one containing private recordings.
