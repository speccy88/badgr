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

### Terminal configuration group retention

A missing currently due configuration is **not** proof of exhaustion. Research retention now reconstructs each current exact hardware/runtime/workload and native launch configuration identity against its private lifecycle archive. It requires at least one valid completed guarded benchmark, all other supported configurations either guarded-completed, explicitly outside the configured memory ceiling, or terminal failures with confirmed owned-child cleanup. Untested configurations, transient headroom, future normal backoff, incomplete transfer or resource deferral, the narrowly allowed one-time global-swap retry, missing archive/cleanup evidence, and any active acquisition/runtime job hold the artifact. Old completion marker fields are no longer sufficient authority for deletion.

For a user-selected delete-after-test or keep-best policy, an exhausted group can be cleaned after an earlier successful test and a final terminal failure. A sweep checks before the next selection (when ordinary cooldown has expired) and after execution, while holding the automation and exclusive scheduler locks. Exact owned inode/device/size/modification time and content checksum are reverified immediately before deleting only that tracked model file. The chosen keep-best artifact is never removed by this sweep. Partial downloads, user-provided files, result records and archives are untouched. After reclamation the local disk/candidate preview is recalculated so another previously blocked compatible artifact can become eligible without waiting an unnecessary extra discovery cycle. Cycle archives report the deletion, byte count and guard/terminal proof, or the reason the file was retained.

Canonical fixture tests exercise a prior successful configuration followed by a failed final launch, waiting through its normal cooldown, confirmed cleanup, and actual verified owned-file removal. Parallel tests retain the file when cleanup is unconfirmed or the artifact is the selected keep-best. The tests do not simulate successful model quality for a failed runtime.

### Watchdog telemetry deadline diagnostics

Native memory telemetry comprises separate host-memory, host swap counters, owned-process memory, NVIDIA global and per-process memory, and runtime residency/SSD status probes (macOS uses its native pressure and physical-footprint probes). Every probe reports only a fixed categorical source name, elapsed time and fixed error category. The private watchdog archive retains source duration maxima, source failure counts, actual sample duration, original sample deadline, previous sample gap, scheduled loop delay, timer/monotonic deadline overrun, and the pending or failed probe sources at the last telemetry failure. No raw exception text, shell output, model logs, user paths or process command lines are included in this diagnostic projection.

The independent 200 ms sampling / 1400 ms overall sample deadline (and 900 ms native command timeout) and all allocation, swap-out, residency and temperature limits are unchanged. A delayed main-thread timer cannot accidentally legitimize a late successful probe: the watchdog additionally rejects a result that returns after the original monotonic deadline, or a native command result after its original per-source deadline. It signals only the exact live owned child object; no failed load is made automatically retryable. A delayed event loop is still a practical limitation: a main-thread JavaScript watchdog cannot execute a kill callback during a total event-loop stall. Delayed samples and loop gaps stop the owned workload immediately when execution resumes.

A telemetry-only Worker thread could collect observations while the main thread is busy, but cannot safely terminate the original owned child while the main thread is blocked if it only holds a numeric PID. Passing such a PID to an independent killer introduces reuse/ownership hazards. A future isolated supervisor would need to spawn and own the actual runtime child itself or use a verified kernel process handle with cross-platform ownership/cleanup tests and unchanged deadlines. This diagnostic change does **not** introduce an unverified worker/kill architecture. It is a reactive sampled guard, not a kernel hard allocation cap.

Controlled tests simulate a hung NVIDIA per-process query, a categorical native read error with sensitive raw exception text excluded from the trace, a late successful sample after deterministic event-loop blocking, and a missed loop interval. The original synthetic child is stopped in all safety-breach tests. These tests do not establish which source was responsible for earlier hardware failures recorded without the new instrumentation.

### Completed owned file reconciliation and optionally reclaiming all-failed models

After an interrupted file has been fully downloaded and its publisher digest verified, the completed exact owned canonical `.gguf` supersedes the now-removed `.resume` file. Future maximum-capacity selection can recover the header from the completed owned inode using the same bounded no-follow metadata reader, with source `gguf-owned-header`. Its metadata is only an admission estimate until revalidation: exact public pinned descriptor, owned path, inode/device/size/timestamps and full publisher SHA are checked again before dispatch. The independently guarded scheduled workflow still verifies the actual complete artifact and native fit. An exact owned reuse needs no second network request or redundant downloader checksum pass; the acquisition's full content fingerprint and the scheduler's independent full checksum remain mandatory. A stale provisional source or changed owned file cannot silently authorize a new download or inference.

A previously interrupted acquisition-only record can be superseded for retention by the exact same fully acquired pinned descriptor, only if there is no archived actual runtime lifecycle for that transfer identity. This is not a successful benchmark and historical transfer records remain.

By default, a research group with no completed guarded benchmark is retained. The explicit option

```sh
badgr enhance automation-config --delete-terminal-failures true
```

applies only under **balanced research + delete-after-test**. It permits safe reclaim of an exact verified Badgr-owned model after all supported configurations have genuinely become terminal, even if all runtime attempts failed. All normal cooldowns, active jobs, available untested configurations, pending retry/deferred state, exact global-swap retry eligibility, and unconfirmed cleanup continue to block reclaim. The archive is checked for every actual lifecycle under each exact configuration identity; each failed runtime requires confirmed cleanup (a separately recorded passive prelaunch deferral is not a launched runtime). This option does not affect keep-best, user-provided files, partial downloads or origin archives.

Before removal, the private database records an exact terminal-retention intent with categorical failure stages, guard codes, clean-up evidence and source archive IDs, explicitly **no score** for an all-failed group. It then rehashes and verifies tracked inode identity immediately before unlink, and reports actual deletion separately. Incomplete performance observations and failed lifecycles never become completed benchmark scores.

#### File-cache advice assessment

Linux's descriptor-scoped [`posix_fadvise(POSIX_FADV_DONTNEED)`](https://man7.org/linux/man-pages/man2/posix_fadvise.2.html) is advisory; the kernel may discard eligible cached pages, ignores partial-page requests and may not free dirty pages immediately. It is not a memory guarantee and later model loading may read those pages again. The POSIX advice option is not required on every platform ([POSIX specification](https://man7.org/linux/man-pages/man3/posix_fadvise.3p.html)); Apple's [file-system guidance](https://developer.apple.com/library/archive/documentation/Performance/Conceptual/FileSystem/Articles/FilePerformance.html) describes a different per-file caching control. The [Node filesystem API](https://nodejs.org/api/fs.html) does not expose a portable cache-advice method. A verified native descriptor-specific helper and physical comparison would be needed before using file-cache advice; reopening by an untrusted path or issuing global cache clear/swap commands is not acceptable. No cache-advice behavior is enabled here. Removing one redundant complete file scan on exact owned reuse is a concrete, portable reduction in file I/O without weakening checksum or watchdog constraints.

### Host-loading pressure as a discovery prior (experimental)

Balanced research on Linux/CUDA learns a local, 30-day, bounded archive-backed
ranking preference. The source requires a Badgr-owned single public immutable
artifact with a previously verified publisher SHA and recorded byte count, an
exact configuration/launch identity, matching detected hardware and runtime
version, current memory ceiling and the linked scheduled lifecycle with confirmed
owned-child cleanup. Historical runtime identification is version and configured
binary path, not an executable binary digest; this is a local diagnostic prior,
not transferable proof of identical binaries or physical machines. A host with
the same hardware fingerprint after an in-place binary replacement is not
distinguishable if that binary reports an unchanged version. Do not use these
observations as capacity calibration or import them into another host's state.

A completed strict full-GPU lifecycle without guard breaches, with zero sampled
swap and observed reserves, establishes a successful loading observation. Failed
pre-residency loading with an explicit global swap-out violation or diagnosed
Linux host-memory probe over its monotonic deadline and confirmed owned-child
termination is a pressure observation. A timeout does **not** prove lack of
memory, and global swap is not proof that the model itself caused pressure.
Telemetry deadlines by themselves never influence cross-artifact size or family
ranking. The v2 policy requires at least two distinct matched failed
configurations of the exact same immutable artifact, including at least one
explicit load-phase global swap guard breach with independently recorded
baseline and positive observed counter delta. At least one guarded success is
also required. A timeout-only archive remains diagnostic, even if counters
rose elsewhere or a different artifact had a confirmed swap breach. The
corroborated group is a weak local ranking prior, not causal memory proof.
Counts of telemetry deadlines, confirmed global swap, and distinct corroborated
configurations are archived separately. No score is assigned to a failure.

The researcher prefers existing owned/resumable work first. Among new admitted
candidates, the observed successful size envelope and nearby/intermediate
sizes receive a preference; another quantization or family remains eligible.
Repeated exact failures merit lower priority, with a weaker related-family
hint. In maximum-capacity mode, one lane in four qualifying guarded-success or corroborated
configuration observations prefers candidate sizes above the success envelope, rather than
permanently narrowing to small models. Safe-fit uses a conservative preference;
neither mode imposes a new hard byte cutoff. AI and adaptive policy may reorder
within the deterministic priority tiers but cannot override admission or
acquisition progress. Manual selection remains available. The private cycle
archive includes categorical observation IDs, sizes, scope and selected reason.
No prompts, raw diagnostics or secrets are supplied to the ranking heuristic.

Legacy transfer-only state reconciliation: an older base-scope attempt
may lack a partial descriptor even though the private cycle archive recorded
an interrupted exact immutable download. Only the old base-scope key,
no scheduled lifecycle at that key, a matching timestamped old cycle and
public pinned catalog descriptor, exact subsequent resumed and downloaded
byte totals, and a linked later configuration lifecycle confirming the same
artifact SHA and cleanup can prove that obsolete transfer superseded.
Catalog rotation may omit the model from the later catalog; its restored
candidate ID and independently verified complete artifact are required.
The proof (cycle/catalog/lifecycle IDs and byte counts) is archived before
normal exact owned-file checksum/inode verification and any deletion.
Missing or ambiguous records retain the artifact. No state history is erased.

### Strict discrete-GPU loading mode: why no DirectIO profile is exposed

For PrismML commit `03ec60072cdd32a03ae931969af62e57bfb0c8dc`, the
installed help advertises `--load-mode dio` as an optional direct-I/O mode.
The [exact loader source](https://github.com/PrismML-Eng/llama.cpp/blob/03ec60072cdd32a03ae931969af62e57bfb0c8dc/src/llama-model-loader.cpp#L570-L571)
disables mmap in that mode. The
[exact placement code](https://github.com/PrismML-Eng/llama.cpp/blob/03ec60072cdd32a03ae931969af62e57bfb0c8dc/src/llama-model.cpp#L1714-L1716)
assigns the input layer to the CPU, with the mapped-buffer path conditional
on mmap and backend support
([allocation logic](https://github.com/PrismML-Eng/llama.cpp/blob/03ec60072cdd32a03ae931969af62e57bfb0c8dc/src/llama-model.cpp#L1947-L1980)).
Direct I/O can therefore turn the normally mapped CPU-side tensor into an
ordinary host allocation; the existing strict CUDA residency gate rejects
that allocation. GPU staging in this mode is conditional, not a guarantee
that every tensor is placed on the GPU. A reported requested mode is also not
proof that the underlying filesystem honored DirectIO. No production model
was loaded in this investigation, and no RAM or speed improvement is claimed.
Default loading remains unchanged; locking pages, lazy disk tensors,
CPU/MoE spill and arbitrary tensor placement overrides are not exposed as
automatic research alternatives under strict discrete-GPU mode.

Acquisition and independent artifact checksums stream weights in bounded
chunks (1 MiB for the principal fingerprint and scheduler verifier), not
whole-model JavaScript buffers. Those separate integrity checks remain
necessary; normal filesystem page caching can still affect host pressure.
Local GGUF metadata reads now grow through bounded prefixes only until all
metadata is parsed, avoiding repeated unconditional 64 MiB reads at each
maximum-capacity preflight. They retain neither the full artifact nor
tensor buffers and do not clear global OS cache, alter swap or relax
watchdog requirements.

Windows filesystem security: resumable headers no longer depend on POSIX
UID and O_NOFOLLOW when running on Windows. A local drive path requires
read-only PowerShell SID/DACL and no-reparse-point checks for the managed
directory chain and artifact, stable regular single-link file identity,
and matching pre/open/post metadata. Untrusted principals may not alter
the managed path or replace its ancestors. Hosted research keyfiles
additionally require no read permission for untrusted principals; chmod
0600 alone is not a Windows permission guarantee. SYSTEM and local
Administrators are treated as privileged equivalents of root. Unknown ACLs,
reparse points, ambiguous identity, and missing PowerShell fail closed.
The existing POSIX ownership/mode/no-follow checks and publisher SHA
verification remain unchanged. Windows-specific behavior must pass native
CI before being called verified.

Windows uses lossless BigInt NTFS file identities and native nanosecond
timestamps, serialized as decimal strings when archived. Numeric inode IDs
above JavaScript's safe range are never rounded or used as ownership proof.
Only canonical local-drive extended-length path prefixes are normalized;
UNC/device and alternate-data-stream paths are rejected in protected path
comparisons. Legacy Windows ownership entries without exact identity are
retained rather than automatically reclaimed.

An absolute Windows keyfile name may resolve through an equivalent DOS
short-name or ancestor alias. The key reader does not trust the textual alias:
it requires the nominated final entry to be a regular non-link file with
the same exact native identity as the canonical local-drive target, verifies
the canonical ACL/reparse chain, opens only that canonical target, and
rechecks identity, resolution and ACL after reading. Final symbolic links
remain denied.
