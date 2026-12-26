# The one-second reply

DarnTape Studio is an offline exploration of a personal archivist that asks for only the part of a voice note it still needs. It is part of the same DarnTape project. The cloud results in this source tree predate the Studio additions. All Studio tests were run locally.

## Why the original matcher needed help

The [original matcher](../../site/mender.js) checks for two similar outer edges at one offset in one recording. That still works well when a single backup spans a dropout. The new test removes 43,200 samples from the synthetic inbox recording. The left copy ends inside the missing sentence. The right one starts inside it. In the overlapping example, no individual copy can satisfy both original checks.

The [extended matcher](../../studio/join.js) first runs the unchanged original method. For an unresolved gap with suitable context, it looks for a unique outer anchor in each partial. It requires at least 240 ms of sufficiently varied, sample-identical overlap and checks for conflicting placements. The splice falls at the midpoint of the overlap. A silence of 150 ms or longer within a proposed join is left as it was and excluded from the recovery count.

For two disjoint endpoints it expands each margin in 100 ms steps until the requested section has a distinctive edge. This bounded rule saves audio in the examples. It makes no claim to find the shortest possible interval. It can fall back to requesting a longer copy. A third piece must match the two independently located ends and the common timeline. The agent does not trust the proposed start time as proof.

| Controlled example | Observed result |
| --- | --- |
| Two overlapping segments of `inbox.wav` | Original method restores 0 s. Studio restores 2.7 s with 7,400 common samples and zero changes outside the gap. |
| Withhold B | Request 3.5–6.4 s. Supplying those 2.9 s restores the sentence. The original context window was 4.6 s. |
| Shorten both | A ends at 3.4 s and B starts at 3.8 s. Ask for 3.1–4.1 s. The two 4,800-sample checks yield cuts at 3.250 and 3.950 s. |
| Disagreeing interior | The same anchors and overlap support two different interiors. The original damaged audio is preserved and the listener can audition both. |

Reference WAV SHA-256 for the local example is `8b6edef2522a16a3dea2d83624b59c6b93ed7574b4471c9bbb2b3973d3a5ee3d`. It differs from the full 20-second Box recording because this experiment uses only the shorter original inbox attachment.

## Tests beyond the opening story

Windows SAPI generated 16 short messages locally across four installed synthetic voices in Mandarin, Japanese and English. Their PCM is omitted from the distributable package. The generation script contains the phrases and voice selection. Each message was reused across eight additional gap placements per experiment. These are controlled crops, with **marked gap boundaries** on an already decoded PCM grid. They do not measure real-world dropout detection or independent recordings.

* [Two overlapping copies](new-positions.json) — The first seed was for development. On the 128 other positions the earlier one-copy method had zero complete PCM matches, by design. The new method produced 111 identical output signals. Twenty-seven were fully credited. Another 84 left possible pauses intact. The remaining 17 were unchanged. No edits occurred outside the requested gap. The 506 controls combined a missing donor, an altered overlap, an unrelated file and, where it differed, an alternative interior. All preserved the input. Of 122 altered alternatives, 105 resulted in review and the others in abstention.
* [Missing middle](requests.json) — Another 128 positions on the same messages used disjoint backups. In 108 cases the agent asked only for a short middle. When supplied with the exact requested slice, all 108 normalized WAVs matched. Eighty-three retained possible pauses. The sum of requested durations for these 108 eligible cases was 105.0 s, compared with 325.9 s for full context windows. The other 20 called for a longer window and are excluded from that saving. The initial run without the reply did not change any primary. None of the 324 bad-edge or conflicting-reply controls caused an edit.
* [Format trials](formats.json) — One synthetic message, with its damaged PCM held fixed. Separately downscaled, resampled and MP3 copies cannot pass the two-piece exact checks. A full copy can result in an approximate single-copy edit. With exactly two incomplete backups and one unresolved gap, the private player can offer a separate listening preview if both ends and the shared sound correlate. That suggestion never enters a repair, case ZIP or card. Reversed copies failed both routes. FFmpeg decoding can differ from a browser.

The exact match counts describe only these fixtures. The same hardware regenerated all 16 source WAVs byte for byte. Different installed voice packs may vary. Local timing measurements cover the solve call only and depend on hardware.

## Reproduce

See [the quick start](../../00-STUDIO.md). Test environment used Node 24.20.0. A current Chromium-based browser was exercised on loopback. To view the exact standalone page over loopback if a local viewer blocks JavaScript, run the following after building, then open [the local page](http://127.0.0.1:8085/DarnTape-Studio.html). Only use the generated demonstration folder for this purpose. Stop the local process with Ctrl+C.

```sh
python -m http.server 8085 --bind 127.0.0.1 --directory dist
```

Optional local benchmarks on Windows with the matching SAPI voices available use the following commands. The format trial requires an installed FFmpeg with an MP3 encoder. The reports store numeric identifiers only.

```powershell
.\tools\bench-voices.ps1
node tools/compare-joins.mjs dist/voice-bench dist/positions.json
node tools/compare-requests.mjs dist/voice-bench dist/requests.json
node tools/format-trials.mjs dist/formats.json
```

The optional 17-second explanatory clip uses FFmpeg and `@napi-rs/canvas` 1.2.1. With those already available, run `node tools/studio-film.mjs dist/clip`. The soundtrack is built from the three computed PCM excerpts. A lossy video track is a listening aid. Use the normalized WAVs in the case archive for sample comparisons.

## Agent behavior

The optional candidate CLI uses the existing folder and Sprites Box providers. The following example runs entirely locally. Use an unused output directory.

```sh
node agent/studio.mjs --folder site/tapes --target mom.wav --copy laptop.wav --copy inbox.wav --copy party.wav --reserve old-phone.wav --out dist/agent-test
node tools/check-studio.mjs dist/agent-test/case.zip
```

The agent reads only chosen files after listing the selected folder. It tries working copies, then an optional reserve if a gap remains. A dispute stops further reads. By default version history is off. The Box-specific version path requires both an explicit selected filename and a provider with version access. It can read one earlier non-trashed version if an open request remains. A budget is checked before each read. The byte limit controls file inputs only, never platform billing. No live Box connection, version access or additional Sprite is required to reproduce the local tests.

[Agent tests](../../tests/studio-agent.test.mjs) exercise the original Box adapter and in-memory transport with GET-only fixtures. They cover skipped unrelated files, access denial, byte limits, successful and unnecessary history lookups, disputed content and one second of reserve audio. This verifies the code path in a fixture. The separate [historical Box experiment](../box/) used the earlier cloud bundle and did not exercise this optional version path.

## Verification limits

The [worker](../../studio/worker.js) receives tight copies of the damaged signal, selected clips, any explicit ranges and a flag enabling private audition. The UI constructs a blinded challenge and holds the intact audio outside the worker. This separation prevents accidental reference leakage in normal use. It does not turn a client-controlled page into an independent attestation service.

The [case verifier](../../studio/archive.js) accepts only the canonical uncompressed export, rebuilds every stated edit and repeats the matching decision. It never extracts untrusted filenames. An archive cannot independently prove its own claimed original. Supply an independently retained original to the CLI for that comparison. A single copy with a modified middle and authentic edges can still pass the alignment checks. The test suite includes this counterexample.

All comparisons use 16 kHz mono normalized audio. The app expects dropouts of preserved duration. Deleted time, speed drift and new readings of the same sentence are outside the intended use. A locally saved case contains the audible recording and selected sources. Keep it private.
