# What counts as a repair?

The unit of work is a dropout in **one recording**. The call still lasts 20 seconds, but several ranges have gone flat. A file with the middle deleted and the remaining words moved together has a different timeline. This version does not solve that problem.

## The test in the player

| Position in the original | Missing | Matching copy | Samples |
| --- | ---: | --- | ---: |
| 2.8–5.0 s | 2.2 s | Laptop | 35,200 |
| 8.5–11.2 s | 2.7 s | Inbox, including the laugh | 43,200 |
| 14.0–16.1 s | 2.1 s | Old phone | 33,600 |
| **Total** | **7.0 s** | | **112,000** |

The party mix is a decoy. The complete original WAV is held out of the input set. Its [digest](../site/tapes/digests.json) is used only **after** the edit list has been applied. The working recordings are synthetic. The film, of course, plays the result.

## Decisions

1. Decode WAV to a shared mono 16 kHz PCM16 timeline. Detect runs of at least 150 ms of exact zero, or accept explicit ranges in the browser. Digital silence can also be intentional. Listen to the comparison before keeping it.
2. Look for a usable 160 ms anchor up to 1.5 seconds from each side, without crossing a neighboring gap. Quiet boundaries and dropouts at the ends can remain unresolved.
3. Search the copies. A sparse comparison of 48 positions proposes offsets. Compare all samples between each anchor and the gap by normalized dot product. Both sides must score at least 0.93 **at one offset**. Check the inferred gains for consistency. A quieter excerpt can work. A shifted performance or clock drift usually fails.
4. Reject silent, clipped or damaged inserts and ambiguous repeated context. Compare overlapping candidate interiors in 80 ms blocks. When plausible sources disagree, preserve the original and let the listener compare them in **Inspect**. The scores measure waveform similarity.
5. Keep the best supported copy among those examined. Write only the declared intervals on the decoded timeline, with the measured gain and PCM16 rounding. The original file remains untouched. Reconstruct the result again from the edit list before returning a receipt.
6. For an unmatched gap, calculate a short excerpt covering both anchors. For example, when the old phone is missing, 12.5–16.4 s covers everything required to check 14.0–16.1 s. A text file gives the time range without a filename, address or voice sample. You decide whether to send it.

An edited insert can share both edges. The detector can also miss genuine copies, especially after time stretches, strong processing, speed changes or codec damage. Other copies may remain unchecked because of the read budget or a completed earlier search. The verification result means the declared samples reproduce the file. It cannot establish the speaker’s identity or intent.

## The agent's search policy

The Sprite opens a source listing, checks the target, then tries the smaller working copies first. It checks the rest of the current tier for contradictions. If evidence is missing, it can open a reserve source, and optionally consult older Box versions in a private scan. A conflict goes to human review. Missing evidence produces a time range to look for. A changed target starts a different comparison.

Every CLI scan writes to a directory named by its receipt. Reruns of the same edit reuse that directory. A small index in the output folder remembers the previous recovery count for the same source, target name and mode. The terminal reports the difference only when the primary file’s hash also matches. A user can bring a newly found copy and rerun the job after the Sprite has slept.

For personal WAVs, **Use my files** runs inside the tab. The only audio bytes requested by the public site are fixed examples. There is no open upload, arbitrary folder parameter, public shell or arbitrary URL fetcher. Private CLI receipts include source filenames and fingerprints. A gift card includes the rendered audio. Keep both private unless sharing is appropriate.

## Independent replay

The verifier imports the WAV codec only. It checks each named file in a directory you choose against the receipt, then copies each interval and measures the result independently of the matcher.

```sh
node tools/verify.mjs path/to/receipt.json path/to/source-wavs path/to/mended.wav
```

For an example receipt, omit the last two arguments to use the packaged synthetic tapes. Intervals use zero-based sample positions with the end excluded. Patch source 0 refers to the **first backup**, index 1 in `inputs`. A source sample is at `target sample + offset`. A null patch keeps the existing signal. SHA-256 covers the complete exported WAV, including its header.

## Practical limits

- Mono or stereo uncompressed PCM WAV. Input rates from 8 to 192 kHz. Output is a voice-oriented mono preview at 16 kHz.
- Files 0.35–120 seconds, up to eight usable backups and 12 marked ranges. Individual WAVs up to 12 MiB and the group up to 48 MiB.
- A private remote scan accepts at most 128 items in the dedicated folder. It can examine up to eight previous versions if the provider and account expose them and the scan has room.
- The browser accepts personal files only through a user selection. The desktop CLI can read folders directly. Tests use fabricated recordings and simulated gateways unless explicitly called against a running deployment.
