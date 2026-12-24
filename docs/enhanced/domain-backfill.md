# Optional retained domain-only backfill

The default is **off**. To opt in, configure automation with `--domain-study true --domain-study-policy all-completed --domain-resume true --domain-backfill true`. It works only on retained exact owned single-file GGUF artifacts with SSD optimization off. Existing ordinary runs and partial coverage resume remain unchanged.

The scheduler considers one additional bounded domain-only job after normal admission. It requires a completed ordinary Quick lifecycle with confirmed cleanup, no guard breach, no global swapout and verified capacity telemetry; exact prior launch profile, hardware and engine version; matching completed attempt and current pinned publisher revision/SHA in the canonical owned cache; current fit, retention and job budget. Low old Quick quality is not a rejection. The planner refuses any existing dedicated domain trial/batch/report for that artifact/protocol, incomplete archive evidence, expired retention, insufficient balanced time or a prior backfill reservation. It never calls a downloader.

A reservation is persisted before launch and independently checked under the live automation lock. The normal scheduler verifies the artifact checksum, fresh preflight, thermal/stabilization, watchdog, exact current running engine/source fingerprints and sandbox. It runs only balanced domain fixtures, not Quick, performance, promotion or judge. The new independent coverage cohort is linked to immutable historical guard and Quick records by digest. No old score, timing, executable fingerprint or source commit is copied into the new cohort. The prior engine version is a compatibility requirement, not proof of identical old binary. Public conversion audits the linked historical baseline and new cohort's own source, full guard, measured trials and finalization; publication remains subject to existing coverage verification. A partially completed initial one-shot is not automatically rerun by this lane; missing cells remain honest. Ordinary exact-cohort resume is unchanged.

Archives lacking strict guarded lifecycle or exact launch evidence, and previously deleted or user-imported artifacts, are not eligible. To address missing retained artifacts later, a separate explicit reacquisition policy should operate on immutable publisher revision, exact canonical path, filename, size and SHA, with bounded budget and current disk/host/GPU admission. It must authorize only a never-measured domain protocol, reconcile acquisition/cleanup reservations across crashes, hold existing cache locks, preserve all historical scores, apply the existing ownership/eviction rules, and record new independent source/runtime/guard evidence. No such download or retention extension is implemented here.

## Historical reacquisition: explicit opt-in (Linux only)

`src/enhanced/domain-reacquisition.js` is a standalone read-only selector and immutable transfer-intent contract. The automation dispatcher invokes this contract only on Linux with explicit `--domain-backfill-reacquire true` (or the corresponding web/TUI preference), retained backfill enabled, all-completed resumable domain policy, ordinary agent workload, SSD cache off and existing public download permission. Default is refusal. The planner itself does not perform transport or benchmarking. No physical benchmark has been conducted for this implementation; tests use synthetic fixtures.

The planner prioritizes retained domain work, then considers bounded historical complete guarded Quick lifecycles only. SHA, old owned publisher pin, exact current public descriptor, hardware/runtime profile, exact still-supported launch configuration, current independently admissible fit and host loading, unchanged memory ceiling and absence of any prior dedicated domain protocol are required. Historical Quick performance only prioritizes selection (highest observed strict score, then observed correctness throughput, then smaller transfer); it is not part of the new domain score. Missing, ambiguous, partial, unresolved or previously attempted artifacts are rejected. The canonical destination is calculated with the existing downloader in dry-run mode; verify the old destination path is absent, managed root and every existing artifact ancestor are owned by the invoking UID and not group/world-writable (before any early missing-child return), no symlink parent and no files (including lock or partial) in its artifact directory. A complete, older cache-eviction intent/completion is required if such a record exists. Fresh actual free space, existing pending transfer reservations, the existing hard 2 GiB floor, per-cycle transfer allowance and a conservative explicit download-time allowance must all fit. No evictions are performed here.

The executor enforces the following transaction and maintenance rules:

1. Recheck under active automation and schedule locks, independently re-plan from current encoder/runtime/source, verify actual space/path absence, preserve every current ordinary admission guard, and ensure retained domain work still takes priority.
2. Persist the exact immutable intent archive and private ledger under the locks before any network I/O. The returned transfer contract is intentionally non-resumable with exact publisher SHA, bytes, path, bounded timeout and the existing reserve. Reconcile interrupted intent as unresolved; never infer cleanup or try again. Ordinary acquisition must block any same-artifact reservation in reserved/acquiring/acquired/unresolved state, including interrupted partials; an imported/local alias is also checked by its independently fingerprinted SHA before any attempt is recorded, including under manual force.
3. Independently reopen and fingerprint the actually obtained single-link regular file, matching canonical destination and full publisher digest, and refuse reused, changed, symlinked or partial files. Preserve the old ownership record as immutable evidence and atomically attach a new owned record only after this transfer proof. Existing best and user/imported files are never overwritten.
4. Acquire a separate domain-only reservation, re-run current preflight, exact guard/watchdog/stabilization, collect independent current running runtime/manifest/source/sandbox proof and use existing exclusive coverage-only workflow; never replay Quick, performance, held-out or judge. Link the new independent cohort to the old guarded baseline and require current coverage finalization. No fabricated score or rebasing old source.
5. On final confirmed cleanup, settle once; for a non-retained artifact require existing strict owned-retention unlink only after valid new domain evidence and a durable new deletion intent. Preserve best and user files, keep uncertain or failed guard evidence and ownership unchanged; never delete merely for convenience. A crash, unresolved transfer/runtime or finalization error remains blocked, not a new opportunity. For a previously measured partial cohort, the first-coverage lane refuses reacquisition; a future exact-cohort missing-case resume selector would require its own finalized-chain proof. Non-retained historical candidates additionally require the existing explicit evict-reacquirable policy and strict header/hash unlink proof. If strict deletion evidence is unavailable after acquisition, the runtime is not started and unresolved bytes are retained for explicit recovery.

The new job is separate from ordinary attempt history and score. Interrupted or orphan intents remain blocked even after disabling the option; resolve them manually only after checking actual bytes, runtime and cleanup. A finalized settled archive with intact domain chain is required to unblock ordinary use. Other platforms defer rather than infer independent engine or ownership proof. This opt-in has not been activated on live hardware.

## Fair historical scheduling

When historical backfill is explicitly enabled, the first and every third subsequent enabled natural cycle (ordinals 1, 4, 7, …) offers one exclusive historical domain-only opportunity before ordinary acquisition or optional cache/retention reclaim. The other two cycles are ordinary-first. Manual model runs and dry-runs never advance the cadence; disabling and re-enabling does not reset it. An immutable private ordinal record is persisted before selecting; a matching state pointer and predecessor digest are required. If a single archive survives an interrupted pointer write, its opportunity is consumed rather than replayed. Unverifiable cadence evidence falls back to ordinary work, not a prioritized load. The actual outcome is recorded separately as retained slot, guarded reacquisition slot, unresolved slot, or ordinary fallback; these are scheduling categories, not scores.

The current exact retained coverage selector has priority. Only if it finds no admissible work does the existing explicitly enabled immutable reacquisition planner run under both locks, all current fit/host/disk/time/source/retention and acquisition intent checks unchanged. If no historical plan passes, ordinary discovery proceeds immediately. If a historical reservation succeeds, ordinary acquisition is skipped for that cycle—even when the configured candidate maximum exceeds one—so one genuinely admitted historical candidate has the bounded cycle time and no second candidate can monopolize it. If an acquisition intent is interrupted, the cycle is consumed and no second ordinary workload runs; unresolved ownership remains blocked. Ordinary terminal/pressure retention is skipped during a historical reserved cycle or transfer dispatch, and any later ordinary unlink rechecks the live domain ledger and intent, not the cycle-start snapshot. This is necessary even for an artifact whose old ordinary configuration group was already complete. Normal cycles may still use existing post-ordinary coverage reuse and only a remaining acquisition slot for a new historical transfer. This policy never forces a model, reopens a failed historical config, overrides a memory guard, or repeats an already observed domain protocol.

### Running engine fingerprint bounds

Linux coverage proof hashes the complete running executable and each mapped
libllama/libggml shared library, in 1 MiB streaming chunks. The maximum is
2 GiB per file, 3 GiB in total, and 30 seconds for coverage identity collection
(including the existing runner/source proof). Missing, empty, oversize, changed,
deleted, unreadable, or inode-mismatched files fail closed. No full file is
buffered and the owned-process watchdog remains active throughout; cancellation
aborts hashing. This supports large compiled CUDA fatbinaries without omitting
them from the proof. It is not an increase in the benchmark RAM/VRAM cap.

An earlier guarded domain-only launch stopped at the old 512 MiB proof limit;
the installed selected CUDA library was 861,379,736 bytes. The precise mapped
offending pathname was not retained after cleanup, so that diagnosis is likely,
not proven. An unresolved historical acquisition is still unresolved and is not
automatically retried or retroactively scored by this correction.

### Explicit retained quarantine for the known fingerprint failure

A fully verified historical acquisition that failed at the old runtime proof
before any domain observation remains unresolved. The default is to stop future
historical reacquisitions. An operator may separately review this specific
no-score case, after confirming the service is idle and with authorization to
retain the artifact indefinitely:

```sh
badgr enhance domain-quarantine --home PRIVATE_HOME --config review.json --dry-run
```

The private JSON must contain the exact `planId`, `lifecycleId` and `cycleId`
from the archive. The tool obtains both normal locks, checks the exact linked
immutable publisher/ownership/coverage reservation, one unique failed lifecycle
with the original "Unverified runtime file" error, no observations, no memory
breach, verified full CUDA residency, and confirmed clean process exit. It
recomputes the complete model SHA and exact canonical file identity under a
bounded private read. The first call only reports a review digest. The operator
must review the evidence and place that exact digest in `confirmDigest` in a
second invocation (without `--dry-run`). Revalidation occurs again, then an
append-only quarantine record and atomic private ledger update are written.
Interruption before ledger update leaves the global block intact.

A quarantined artifact is **retained, never retried or deleted by automation**,
irrespective of the retention preference. It has no domain score. Only
unrelated, independently admitted historical acquisitions are unblocked; if
proof is missing, ambiguous or changed, normal global blocking continues.
Never manually edit archive/state records or use this action for guard failures,
incomplete downloads, unknown cleanup, or a different failure reason.

Native managed llama.cpp backends internally use a generic HTTP transport
label. Coverage/Quick proof identity now derives the explicit CPU, CUDA or
Metal runtime from the managed backend's actual acceleration setting, after
the owned load and watchdog checks, and compares it exactly with the requested
native runtime. CUDA still requires strict full-residency proof; a generic
transport label is not interchangeable with a native runtime. Historical
configuration proof comparisons remain exact. Future mismatches record only
the fixed differing field names, not raw launch arguments or private paths.
Old no-score failures are not relabelled, replayed or turned into measurements.

The retained quarantine reviewer also recognizes the exact legacy
"Backfill historical configuration mismatch" error **only** when the private
reservation's complete source-proof digest is the independently reconstructed
digest of the affected commit `910345baface60f6164bd2f5cc3818a1655c0d80`
(`1d7cb2d3de571563ebd3504a75881aa6673490031aa64baf2909d9bf5afd18a5`).
For that case it additionally verifies the original guarded baseline and
Quick archive digests, artifact SHA, current/old normalized hardware, engine
version, CUDA runtime kind and physical memory ceiling. This is a known
source-level adapter identity fault, not a successful domain study. The
failed manifest was not retained, so no exact mismatched field is asserted.
No other source digest or generic configuration error qualifies. The same
private full-SHA review, confirmation digest, no active or uncertain runtime,
append-only record, retained artifact/no retry/no deletion constraints apply.

Historical ownership proof is intentionally expensive and fail-closed. Catalog
and cache-victim filtering now computes one immutable read-only proof per
planning phase, after cheap ownership checks for individual rows, instead of
rereading the entire private archive for every catalog entry. This snapshot is
not action authority. Every actual ordinary acquisition, fingerprinted alias,
retention intent/unlink and cache-eviction unlink independently rechecks the
current ledger/archive. Retention refreshes its snapshot after mutation.
Interrupted or malformed evidence still blocks; archived scores, storage
reserve and retention rules are unchanged.

### Separately authorized retirement of one already-settled quarantine

A retained quarantine's original `allowDeletion:false` remains immutable and
does not authorize ordinary eviction. The optional operator-only retirement
review can release a solely Badgr-owned unusable cache copy **only after a new,
explicit user authorization naming that exact copy**. Do not manufacture an
authorization receipt: an operator must bind a digest of the separately
verified authorization to the specific plan/quarantine and use it in the
private JSON configuration. No scheduled/automatic code calls this command.

```sh
badgr enhance domain-retire-quarantine --home PRIVATE_HOME --config review.json --dry-run
```

The private `review.json` contains one exact `planId`, `quarantineId` and
`authorizationReceipt` (64-hex digest). Without the receipt, review cannot
produce an executable confirmation digest. With the receipt, the command
independently checks the original immutable quarantine and healthy no-score
lifecycle, no active or unresolved work, no best or tied/advanced result,
strictly stronger archived comparable benchmarks, absence of independent advanced
reports or finalized cohorts, current anonymous pinned
public publisher metadata (this proves current public immutable metadata, not
a guaranteed future download), and complete original SHA/ownership under both
private locks. It does not download weights. The output digest binds the exact
copy, reviewed evidence and authorization. The canonical one-record
supplementary judge placeholder `unscored / quick-screening-threshold-not-met`
does not represent an independent benchmark: the scheduler emits it before
any judge case is generated. Only an exact closed-schema placeholder linked
to the unique completed guarded ordinary Quick lifecycle is exempt; richer,
scored, ambiguous or independently linked judge evidence remains protected.
Add that exact `confirmDigest` to
the configuration for a separate explicit apply; never pass a list of files.

Apply revalidates the same evidence, current metadata and the 2 GiB reserve.
It archives a new narrowly scoped retirement intent before unlink, atomically
blocks further historical work, re-verifies the exact private file, unlinks
only that path, syncs the directory and proves actual absence and observed free
space. A distinct completion and atomic retired ledger preserve the original
quarantine, all archived scores and the permanent exact-SHA exclusion. No
future automatic retry, reacquisition or ordinary deletion authority is granted.
If intent or completion is absent, duplicated, interrupted or ambiguous,
retain any surviving bytes and block all subsequent benchmark/acquisition/eviction work until explicit review.
Do not manually edit the ledger, retry unlink, infer a deletion or recreate
missing bytes. An explicit separate reconciliation is required. Reassess real
disk capacity before reviewing another copy.

### Separately authorized failed ordinary cohort retirement

This is not the historical-domain quarantine operator, not normal retention,
and not an automatic cache-pressure override. It is deliberately limited to
one independently acquired, immutable, regular Linux cache artifact with an
exact, fully exhausted balanced native CUDA configuration roster. Each native
configuration must have an independently linked failed lifecycle with confirmed
owned-child cleanup. Pending retries, partial transfers, unknown or incomplete
cleanup, active/staged/held/best work, other configurations, and independent
finalized or comparable results are protected. No user files or second copy may
be selected.

Run a private, locked review with `failed-cohort-retire --config FILE --dry-run`.
The JSON accepts one exact `sha` and a separate 64-hex `authorizationReceipt`
that represents the operator's explicit authorization for that copy. Without
that receipt the command cannot provide a confirmation digest. With it, the
review binds current clean runner source, native settings/executable identity,
exact prior ownership, anonymous immutable publisher metadata, full file SHA,
the complete bounded history and a digest of every linked raw observation.
A failed lifecycle may contain performance, Quick, or incomplete domain
observations: these are preserved, not described as nonexistent. A partial
coverage batch must have all exact linked trial references and a unique
finalization-unavailable receipt, with no finalized cohort. The exact reviewed
pre-native-adapter-label public runner closure may retain its original
`llama.cpp` transport label only when the independent historical CUDA
engine, hardware, launch, residency, manifest and raw trial proof all match.
No generic alias is inferred for unknown runner sources; the original
manifest and trial labels are never rewritten. Direct partial
domain reports remain incomplete and their measured counts remain visible.
No guarded measurement or completed cohort is manufactured.

Only the separately authorized exact `confirmDigest` may trigger the one-copy
operator command. It acquires both automation and schedule locks, independently
rechecks current plan, source, exact receipt, archive, file identity, publisher
metadata and hard 2 GiB disk reserve; a new immutable intent precedes any
unlink. It verifies full SHA again, replays archive evidence at the final
boundary, unlinks that single private path, syncs its directory and confirms
actual absence and recovered free bytes. The original attempts, raw reports,
trial records and all prior history remain untouched. A distinct completion
and permanent SHA tombstone block that exact artifact from any future ordinary
or historical acquisition/retry; an interrupted or ambiguous intent blocks
all automatic work until explicit reconciliation. There is no bulk mode,
force switch, or automatic retry.
