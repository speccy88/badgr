# Guarded LFM3-VL-2B image benchmark (opt-in protocol)

This is a separate image-to-text protocol, not a text Quick/domain/performance comparison. The current supported execution is the exactly pinned official LFM3-VL-2B Q4_K_M decoder, matching Q8_0 projector and Linux x64 CUDA b13688 release. Q5_K_M is catalogued in the fixture protocol but not admitted by the existing exact decoder fit implementation; do not substitute it. The following is an example local configuration, not an instruction to download, execute or publish.

    {
      "enabled": true,
      "benchmarkMode": "vision",
      "modelRoots": ["/authorized/model/root"],
      "fitPolicy": "safe-fit",
      "limits": {
        "maxMemoryBytes": 8589934592,
        "maxModelBytes": 8589934592,
        "maxCandidates": 1,
        "maxRuntimeMs": 900000,
        "maxJobMs": 900000
      },
      "benchmark": {
        "contextTokens": 4096,
        "maxTokens": 32,
        "seed": 42871,
        "requestTimeoutMs": 30000
      },
      "candidates": [
        {
          "id": "lfm3-vl-2b-q4-k-m-vision",
          "modelName": "LFM3-VL-2B Q4_K_M vision",
          "modelPath": "/authorized/model/root/LFM3-VL-2B-Q4_K_M.gguf",
          "revision": "1add221a5ea6c047fcf1eaaf2d247939d7cf8849",
          "sha256": "56dac2e192ff0d9ab8507f4f1aeb4aed0463449bbbefaac79497f041c95f21eb",
          "visionProjector": {
            "modelPath": "/authorized/model/root/mmproj-LFM3-VL-2B-Q8_0.gguf",
            "sha256": "c5c5b58d544a18da919172d2d0368090ea1a4a351b6feb7f8a326a264a5918ab"
          },
          "backend": {
            "kind": "llama.cpp-cuda",
            "binary": "/authorized/native/llama-server",
            "config": {}
          }
        }
      ]
    }

Use scheduled-run --config FILE --dry-run first; real execution uses the already implemented guarded scheduler lock/preflight/stabilization/watchdog and owned process cleanup. A dry run only validates/plans, never reads models or proves native vision support.

## Admission and identity
Exact official decoder/projector sizes and SHA, regular GGUF artifacts under the authorized roots, fresh metadata after verification, official b13688 executable/resolved libllama digests, same native single CUDA device, safe-fit advisory decoder memory plus explicit 203031872-byte projector and conservative 1 GiB image scratch in both device and host staging policies. Measured native sampled resource reserve/cap and no swap remain mandatory. No automatic downloads or remote media, no hybrid fallback, no SSD options, no image/video arbitrary user URLs. Decoder thread-count and flash-attention overrides are not admitted in this fixed protocol: use the exact pinned runtime defaults. The installed runtime must advertise a trace verbosity option and explicitly launch it at level 4. Native trace logs and actual model roster must positively report CUDA0 projector, image input and text output. Any unsupported projector graph, CPU/host output fallback, missing encode trace or ambiguous response model fails closed. Native runtime may reduce image token ceiling below requested upper bound based on microbatch; fixed images are <=384×256.

## Protocol and record
Eight deterministic original RGB PNGs (four same-prompt counterfactual pairs: count, spatial, OCR, chart); stable exact byte/hash/PNG encoding, one base64 image per request, fixed deterministic sampling, 32 output tokens, no tools or remote media. Every measured answer requires actual response alias and a newly observed pinned native mtmd encoding trace. End-to-end latency includes image preparation/inference; decoder timings are kept only when reported, not inferred image-encoding time. Stop-finished exact answer scoring; no complete aggregate if incomplete, aborted or guard failed. All data/scores are separate from text benchmark comparisons.

A private plan record kind vision-scorecard is written only after watchdog final sample and cleanup; linked scheduled-result records include guard evidence. A vision-finalization is created only for completed exact cohort and unchanged verified Git source closure before/after. Use vision-export --config FILE (containing only {"finalizationId":"<exact private record ID>"}) to print a separate public-safe vision-observation JSON; no upload/publish is implicit. It revalidates score, fixture identity, record digests, source finalization and no-spill measured lifecycle, excludes raw responses/local path/credentials. It does not update the generic text leaderboard.

## Limitations
Source-only implementation and deterministic tests are not evidence that RTX2060 supports every LFM3-VL projector op. First native guarded trial may correctly deny unsupported CUDA ops, unavailable placement evidence, insufficient host/VRAM or missing media log. No actual visual quality claimed prior to measured native results. LFM3's separate native vision encoder/projector may require more memory than advisory scratch; independent watchdog remains authoritative.

## Public leaderboard integration boundary

The independent public validator is public-leaderboard/vision-schema.mjs (validateVisionObservation, visionObservationDigest). It accepts only a complete, exact finalized observation of this protocol, validates pinned request and fixture digests, recomputes score/paired totals, rejects extra/secret-bearing keys, missing projector, swap or mismatched filename. It is not imported into the current text schema or text ranking.

After a real guarded native observation exists and its export passes this validator, a separate reviewed Pages change should:
1. Save canonical pretty JSON under a dedicated public-leaderboard/vision-contributions/<visionObservationDigest>.json, with the same bounded regular-file/digest-name checks as current text build. No synthetic fixture test data is ever committed as measured contribution.
2. Extend build.mjs to validate that separate directory and emit vision-results.json; preserve existing results.json and text build/validation unchanged. Use separate tests for malformed files, wrong fixture/digest, incomplete guard or zeroed/missing projector.
3. Add a Vision tab/table in the existing static site, displaying image-to-text protocol, device, exact decoder/projector, eight-case correct/attempted, paired contrast, actual image-inclusive latency and measured VRAM. Do not join, sort or compare these against text Quick/domain/throughput cohorts. Compare only exact protocol digest and matched hardware/config where appropriate.
4. Publish a real observation only after linkable exact source and watchdog lifecycle review. No actual model run or public result exists from these source tests.
