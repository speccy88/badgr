# Quality-aware autonomous catalog exploration

The automatic cycle is still full-residency, bounded, and fail closed. New candidates are scored only after compatibility, checksum, immutable revision, pipeline, model size, download, disk and other safety gates. This is an exploration order for unmeasured artifacts, not an intelligence rating.

- Catalog lanes rotate deterministic general/instruct/chat/reasoning/coder/tool/agent/MoE and capacity-derived parameter-band search words with separate modification and download orderings. An explicit operator query remains binding. No models or publishers are manually selected by the algorithm. At most two lanes are visited per cycle, with their page-size × pages × lanes bounded by the configured repository detail limit. Per-lane opaque cursors persist in the latest private catalog. A cursor advances only when all relevant listed repositories were processed, and an invalid cursor resets instead of permanently blocking discovery. Exhaustion returns to the front on the next rotation to discover new releases. No persistent worker or schedule is installed by this change.
- Header probes prioritize weight sizes near a guarded hardware-aware target, rather than probing only the smallest quantizations. Header Range lengths are bounded to a combined 128 MiB maximum per cycle, never more than 8 MiB per probe; incomplete headers still cannot bypass the maximum-capacity metadata gate. The target is a search heuristic, not an admission rule.
- Candidate priority combines model-capacity/precision priors, relative capacity, estimated utilization near available device memory, modest instruction/tool/reasoning declarations, recency, a capped popularity hint, mild base-model diversity, and shrunk observed family outcomes only within the same workload scope. Repository labels and self-declared capabilities remain uncertain metadata. Failed identical attempts are deferred and their backoff is still enforced by the execution loop.
- Exact publisher-checksummed remote duplicates (or independently verified local checksums) are represented by one automatic candidate. Mutable local files, similar names, quant labels, and equal sizes do not establish identity; the execution loop still hashes the file. The disk preflight holds the default 2 GiB reserve and the downloader checks real free space and resumable bytes. GPU/host guard ceilings are unchanged.
- Balanced configuration research, when available, may consider only explicitly supported native runtime flags and independently re-evaluates fit for the proposed K/V or batch configuration. Base model compatibility must pass the chosen configuration's gate. This does not permit partial GPU offload or bypass runtime memory/thermal safety.
- Actual benchmark quality is the only basis for claiming an improvement. A fast or large unmeasured model is not necessarily more capable.

## Diagnostic guarded-fit review

`exactGuardedFitReview` reviews **only** independently verified identical artifact SHA, runtime binary SHA/version, hardware fingerprint, and exact launch configuration (including context), with at least two independent completed lifecycle reports and full CUDA residency, successful cleanup, no memory breach, host swap pressure, or reserve violation. It returns an observed sampled peak and conservative padded diagnostic, never an admission override. It does not assume an old memory measurement applies to a new context, cache type, executable, hardware setting, quantization, or benchmark. The current strict GPU watchdog and fit reserves remain mandatory. The prior max-capacity model is not automatically admitted from an old peak.

Tests: `node --test packages/badgr-local/tests/enhanced-node/exploration.node-test.js`; the existing automation and discovery suites should pass unchanged apart from the renamed screening-policy version.

### Public quality hints and diversity (advisory only)

The optional hosted adviser receives at most sixteen already eligible immutable
public candidates. Exact artifact SHA aliases are deduplicated for that request;
one representative per single declared base-model/repository is offered first,
then alternative quantizations round-robin. This changes the adviser shortlist,
not deterministic discovery/admission, retention, memory or disk policy. Acquired,
resumed, installed, blocked and ineligible slots are not reordered. A failed or
unavailable adviser still returns the original candidate order.

Size, popularity and declared tool/reasoning/chat-template capabilities are not
quality measurements. Missing declarations are unknown. The adviser prioritizes
matched local strict task success and useful task throughput, considering model
capacity only as a feasibility hint. Hub structured `model-index` (including
already fetched declared-base metadata) and `evalResults` supply bounded hints
for known reasoning, coding, instruction and agent benchmarks. Each hint carries
public repo/revision, source format, candidate/base subject, metric, raw score,
and available recognized config/split and dataset revision. Neither publisher
claims nor raw scores of unknown normalization are validated for the quantized
artifact or comparable with Badgr's tasks. No prose, notes, external URLs,
verification tokens, prompt traces, usernames or private paths are copied.

At most four distinct shortlist repositories lacking direct evidence get an
additional pinned HF model-info expansion per adviser request: parallel,
2.5-second timeout each, 256 KiB per response, no credentials/retries/redirects.
Missing, private, gated, mismatched-revision, unrecognized or unavailable
metadata remains unknown. No model weights are retrieved. No public score is a
hard admission gate, local result, or proof of ability. Further public-source
protocol information is documented by Hugging Face:
[model cards](https://huggingface.co/docs/hub/model-cards#evaluation-results),
[eval results](https://huggingface.co/docs/hub/eval-results), and
[leaderboard data](https://huggingface.co/docs/hub/en/leaderboard-data-guide).
