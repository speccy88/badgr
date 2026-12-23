# Bounded configuration research

Automation can optionally explore native runtime configurations, not just unique model files. The default is **off** (unchanged baseline behavior).

Enable balanced exploration from Automation settings in the browser or terminal UI, or from the CLI:

```sh
badgr enhance automation-config --research-mode balanced --research-knobs all \
  --max-research-configs 4 --promotion-mode heldout --promotion-cases 8 \
  --promotion-min-strict 0.75 --promotion-min-correct-per-minute 1 \
  --max-job-minutes 15 --interval-hours 0.01 --max-candidates 1 \
  --retention keep-best --ssd-mode off
badgr enhance automation-preview
badgr enhance automation-run --force
```

Enable automation separately with `--enabled true` and, only if desired, verified downloads with `--allow-downloads true`. The watch process is foreground and opt-in (`badgr enhance automation-watch`); interrupt it to stop. No permanent jobs are installed. A short interval increases discovery frequency, not concurrency; errors retain backoff.

* The installed executable's help is checked for the configuration options. Baseline, explicit flash attention, quantized K/V cache and smaller batch/microbatch choices are bounded and deterministic. Choose `all`, `cache`, `flash` or `batch`; a maximum of six configurations is allowed. Unknown runtime versions or missing advertised options do not trigger guessed flags.
* Each configuration is independently screened against model shape, existing fit policy, context, memory cap and relevant cache/batch estimates. The managed scheduler still verifies strict GPU residency, thermal, device memory and process cleanup. Research mode cannot be combined with SSD optimization, and does not enable spill.
* Artifact checksum, runtime/hardware/benchmark scope, binary, engine version, exact launch configuration and fit policy distinguish runs. A prior baseline is reused only when the associated archive actually records the matching baseline configuration; completed identical research runs are skipped. Research does not automatically retry identical failed configurations.
* Managed model files are retained through an unfinished configuration group under delete-after-test or keep-best. Deletion is limited to verified owned artifacts, never preexisting user files. Completed archives are not deleted. Failed/incomplete groups are preserved conservatively rather than risking deletion during retry.
* Quick agent screening is four cases. Optional held-out promotion uses a disjoint subset of the standard suite, requires both configurable quick score and correct tasks/minute thresholds, and only begins with sufficient remaining time. The cycle/job cap can still stop it; incomplete results are not ranked as complete held-out tests. The default eight-case subset is labeled screening, not the entire standard suite.
* Quick ranking prioritizes strict success then correct tasks/minute among matched workloads. Held-out ranking is separate, groups exact case IDs, suite, seed, budget and framework, and only compares fully completed matched subsets. A single measured configuration is not a comparative win. Historical 27-case runs cannot be directly compared with quick four-case or held-out eight-case measurements.
* Inference-only mode has a separate workload identity and no quality claim; held-out promotion requires agent mode.

The configuration planner and dispatch/dedup/retention logic have controlled synthetic regression tests. Actual option support, performance, quality and memory behavior depend on the installed runtime, model and hardware; consult archived physical results rather than inferring gains from the configuration names.

### Interrupted acquisitions and rotating searches

A bounded rotating catalog search retains exact public immutable descriptors for verified Badgr-owned files and interrupted transfers. An older eligible owned artifact or a regular guarded GGUF partial with matching canonical artifact directory, pinned revision and publisher SHA is preferred over a new download, independently of optional hosted advice. Previous incomplete transfer backoff still applies; no completed identity is retried. The downloader rechecks canonical paths, Range response, final checksum, exact size and disk reserve. An abandoned or invalid partial is not executable. Existing user files are never deleted. To accommodate multi-gigabyte downloads over a slower connection, use a cycle budget such as 45 minutes and a separate maximum benchmark job of 15 minutes; the downloader retains its own timeout and safety checks.

### Incomplete acquisition disk reserve

The default cap is two structurally checked incomplete downloads. Select 1–8 with `badgr enhance automation-config --max-pending-downloads N`, or the corresponding Automation preference. Existing partials remain intact when the count is above the new limit; they are not purged.

The scheduler reads available bytes on the actual managed filesystem. A canonical exact immutable prefix already occupies disk, so only the bytes **remaining** in that transfer are reserved, in addition to the 2 GiB filesystem floor. A fully acquired owned artifact has no additional download cost. Existing resumable candidates that can finish are preferred by remaining byte count. New downloads may start only below the incomplete limit and if their entire expected transfer fits after reserving the outstanding bytes of viable pending transfers. A currently incompatible prefix still counts toward the incomplete cap; it is not deleted. If total pending bytes exceed available capacity, an individually finishable existing transfer may complete while new downloads wait. Retention and checksum-proven ownership rules for completed files are unchanged.

Before downloading, the scheduler rechecks the canonical prefix and current filesystem free bytes. The downloader enforces the reserved floor, total artifact cap and separate cycle **new network bytes** cap. Interrupted immutable acquisitions persist their descriptor before network access, and resource/cycle budget failures preserve a structurally recognizable exact prefix for later checksum verification. No partial is used as model weights. A blocked cycle records the reason, outstanding prefix/remaining byte totals and normal retry time. If no other work can safely run, it waits for that time rather than busy-looping or bypassing backoff. No additional deletion or automatic cleanup of user files is performed.

Regression tests use fictional model sizes, simulated disk pressure and actual small test streams, including two pending large acquisitions with only 5 GiB free. These validate planning and exact Range/resume behavior, not measured disk capacity on a user's machine.

### Passive memory stabilization before owned runtime launch

A verified local artifact is hashed and its native fit is checked before launch. Because a download or checksum pass can cause transient host memory pressure, scheduling now waits for a continuously quiet resource window (10 seconds by default, sampled every second, bounded to a maximum 60 seconds and the remaining job budget). It requires unchanged real host swap-out counters, unchanged macOS page-out counters and valid pressure/footprint accounting, host and dedicated GPU reserves, and successful thermal checks. A final full native preflight and sandbox verification are followed by another resource sample. The independent watchdog starts from that exact last counter baseline: a swap-out between the final sample and runtime launch is still a violation. The active runtime watchdog, no-spill constraints, process identity and kill/cleanup requirements are unchanged. No OS cache is cleared, no swap settings are changed and no unrelated process is terminated.

Adjust these bounded preferences with `--stabilization-seconds 10 --stabilization-wait-seconds 60` or the web/terminal automation menu. A persistent pressure condition records a categorical **prelaunch** deferral with no runtime started, preserves verified owned weights, and permits only a normally due exact owned retry. This is not a benchmark quality failure or a performance measurement.

A separate narrowly audited exception permits one additional normally due guarded attempt for a previously failed exact owned CUDA artifact, only when its archive proves the sole observed breach was host-global swap-outs despite full strict GPU residency, zero observed owned-process swap, configured host/GPU reserves and ceilings maintained, owned child kill accepted and confirmed cleanup, and no completed benchmark. Up to one incomplete 3-trial performance run (fewer than three completed trials, no comparable score) is allowed; completed performance or agent runs, uncertain identity, any other guard breach, or a second failed runtime attempt do not qualify. The retry must pass the new stabilization and all ordinary watchdog checks. No model file is deleted because of this exception. An isolated performance observation remains incomplete and cannot be ranked as a completed benchmark.

### Recover provisional GGUF metadata from exact interrupted acquisitions

A pinned remote artifact may already have a large local prefix even if a subsequent bounded Hub Range probe is too short to finish the metadata header. For maximum-capacity screening, Badgr can recover the metadata KV header from that exact canonical managed `.resume-<publisher-sha256>` file. It does not treat the partial as an installed model or as publisher-checksum-verified data.

The read is passive and bounded (progressively 4, 16, up to 64 MiB, never beyond the actual prefix or expected artifact size). The descriptor must be public, immutable and single-file; the managed root and parent directories must be real owned non-writable-by-others directories, the file must be a single-link owned regular inode, and there must be no active acquisition lock. The reader uses a no-follow file descriptor and checks identity before and after the metadata read. Platforms without required ownership/no-follow primitives fail closed. This is metadata-only parsing, not tensor loading or model execution.

A completed valid header supplies provisional architecture, native context, vocabulary and attention dimensions. Conflicts with existing pinned metadata, malformed/split headers, missing required shape or an incomplete bounded header remain blocked for later reprobe. The acquired inode must still match immediately before transfer. Provenance is explicitly `gguf-resumable-prefix` with `publisherShaVerified: false`; even a complete header does not prove artifact integrity. The downloader still validates exact Range, final bytes and full publisher SHA-256, and the scheduled workflow independently reads complete actual GGUF metadata, verifies the local checksum, enforces fit and full native residency, and applies the unchanged stabilization/watchdog. Nothing is deleted by the header reader.

Tests use fictional GGUF prefixes, bounded reads, changed inode/content, symlinked parents, hardlinks, active locks and an actual interrupted-transfer/rotated-catalog flow with a mocked benchmark backend. They verify selection becomes eligible from a complete provisional header while final full checksum is still required; they are not measurements on a physical user device.
