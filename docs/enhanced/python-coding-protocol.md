# Tool-free Python coding capability (guarded implementation; activation restricted)

Existing Agentic Python grades the ability to inspect and modify a disposable
workspace with native tools, preserve files, satisfy hidden test groups, and
return its exact final response. A model that can write correct Python text but
cannot use the tool calling interface can earn zero there. Existing Agentic and
General scores, case hashes, and denominators are unchanged.

`badgr.python-coding.closed-book.v1` is a separate 12-case/36-hidden-group
measurement protocol (four each of basic, intermediate, advanced). Tasks cover
collections, numeric clipping, whitespace/text, sliding windows, CSV, balanced
brackets, requirements, graph paths, interval merging, a bug fix and aggregation.
The model gets only the exact task and fixed tool-free system prompt, not tests
or expected outputs. Exact generation settings are C4096, 768 max output tokens,
seed 68431, temperature 0, top-p 1, top-k 40, min-p 0, repeat penalty 1, thinking
and prompt caching off, independent turns, no tools/network. Protocol digest
covers the fixture, request protocol, judge script and settings. Changing any
of these creates a new protocol identity, not a revised old result.

## Judge and denominators

A candidate is the entire raw response, or exactly one unambiguous Python/py
fenced block. A raw module may start with a docstring, constant, class, import
or other valid Python syntax: only the isolated interpreter judges syntax and
the solve entrypoint. Explanatory prose surrounding one complete fenced block
is not a correctness penalty; `formatCompliant` separately reports envelope
compliance (not source syntax). No multi-block stitching, alternative picking,
code editing, model repair or host syntax/execution. Malformed/truncated/tool-call
answers from a verified actual model are measured failures, not unavailable
trials. Unfenced prose is sent intact to the isolated syntax judge, not searched
for a guessed source candidate.

The judge requires an exact pinned existing Podman image ID, verifies the real
rootless/cgroup-v2/no-network/non-root/no-capabilities/no-host-volume sandbox
using `PodmanSandbox.verify()`, and uses 256 MiB/1 CPU/64 PIDs. Each hidden group
has a fresh workspace and independent container invocation. The candidate is a
file fixture (not interpolated into shell or trusted code); the trusted harness
imports solve and passes one deterministic argument list. Expected outputs stay
on the host; only inputs are provided to the judge container. An unpredictable
positive marker and one complete JSON value on one line with a successful
subprocess exit are required, so exit 0 alone, extra output or alternative
answers never pass. Strict bounded structural comparison treats `2`/`2.0`/`2e0`
as numerically equal (exact decimal normalization without floating-point
rounding), but rejects booleans/strings as numeric answers, duplicate keys,
nonfinite values, extra lines/objects, malformed JSON and wrong array order.
Object key order is immaterial. The marker is not a malicious-code
security attestation; actual sandbox isolation remains mandatory. Each group is
bounded to 12 s, case judging to 45 s after the existing bounded verification;
cancellation/cleanup failure is not scored. A typed failed candidate subprocess with bounded nonnegative exit code
(0–255), coherent success flag (true iff exit 0), and bounded stdout/stderr
is measured; wrong output, syntax failure and actual nonzero normal exit
remain negative outcomes. A signalled/unknown exit, contradictory status,
malformed outer handler response or missing/unsafe state is unmeasured
infrastructure, not a model zero. The same closed disposition validator is
used during live grading and independent archive replay. Positive container
and workspace cleanup is still mandatory. Valid historical typed receipts,
fixture/protocol identity and denominators do not change.

A case passes strictly iff all three independently measured groups pass. Report
`strict.correct/attempted/measured/total=12` and `groups.passed/measured/total=36`.
An incomplete cohort or failed guard gets null fractions (not zero) and raw
measured counts. Even a complete source-only scorecard has
`comparisonEligible:false` and `publicationEligible:false`: the pure module
cannot authenticate caller-supplied native isolation or a physical lifecycle.
No old result is relabelled or merged with this denominator.

## Implemented scope and remaining physical validation

The direct Python lane has a dedicated native request, owned runtime proof,
strict sandbox, bounded scheduled workflow, archive writer and independently
replayed public schema. Those implementations are described below. The
natural autonomous path is gated by its explicit saved opt-in, fresh owned
opportunity, exact current native admission and complete-session budget. This
source correction neither changes admission nor launches a model. The separate
public Python registry only ranks complete verified 12-case/36-group
observations; no Agentic or General score is relabelled or merged.
An incomplete/unavailable direct Python result is not a measured zero.
The supported actual native closure is the exact Linux x64 CUDA path with
verified closed-book execution and pinned rootless Podman. Independent
fixture tests exercise adapters and archive regrading; they do not claim
physical model results, native Mac support, or standalone host Python use.

## Typed native request and guarded closure

The internal Python-only managed reference uses the same exact official b13688
Linux x64 CUDA capability and verified closed-book seccomp launcher as General,
but an exclusive `pythonCodingReference` mode and its own fixed native settings
(seed 68431, 768 output limit, C4096/F16/256 batch). It cannot use General,
Agentic, a generic chat request, borrowed backend, automatic fit or SSD offload.
`preparePythonNativeArtifact` creates an opaque in-process immutable receipt under
the actual armed prelaunch watchdog; checks actual canonical private managed
file, same UID/single link/owned metadata, full bounded SHA and authoritative
publisher catalog/header proof. Before native launch and subsequent checkpoints
it revalidates the same inode and catalog. Future scheduler integration must
supply exact current owned ledger and both lock authorization, not user JSON.

The watchdog brand verifies actual active owned process, inference phase,
current full CUDA residency telemetry, 8 GiB cap, reserves and absence of
breach. The separate SSE parser requires an exact alias, one indexed choice,
terminal `[DONE]`, native positive prompt/exact output counters, bounded UTF-8
and no unmodeled reasoning/delta schema or extra frames. Returned tool-shaped
answers are invalid coding outputs, never tool actions. Request/response
receipts bind exact protocol/config/case and post-load isolation plus fresh
pre/post guard checkpoints. `collectPythonCodingCohort` verifies current clean
source closure, actual loaded official mapped engine, hardware, pinned artifact
and system rootless Podman. `runPythonCodingCase` accepts only its in-process
bound cohort, denies concurrent/duplicate attempts, and rechecks guard and file
before and after native generation and judge. The internal guarded scheduled wrapper invokes these functions; the gated
natural opportunity dispatcher uses that same wrapper. No generic benchmark,
CLI bypass or borrowed runtime can activate them.

New Python judge-only system Podman methods require canonical root-owned
`/usr/bin/podman`, exact installed pinned image, verified rootless/cgroup limits,
no network/privilege/mount escape, and positive private receipts for each
container nonce (force-remove exit 0 and subsequent container-exists exit 1),
workspace nonce and absence (lstat ENOENT). Missing cleanup causes failure;
legacy Agentic sandbox behavior is unchanged. Raw marker/stdout/exit and exact
input/source/response digests remain private for independent archive regrading.
The independent finalizer validates the closed cohort, exact receipt/roster/groups,
source/artifact/runtime/guard/cleanup and actual independent scheduled lifecycle.
Replay also refuses reuse of either session-level before/after judge verification
nonce with any other session or case/group nonce anywhere in the cohort;
only then may it emit a sanitized separate Python score contribution. Source
validation alone does not claim actual physical verification.

## Internal scheduled lifecycle integration (source only)

`runPythonScheduledWorkflow` is an internal guarded natural-selection
workflow, not a public CLI dispatcher. It accepts only a recent exact archived
natural selection (the existing code-owned automatic decision/static native/
owned local proof), current same-process automation lock and private owned file/
settings. The unforgeable in-process ticket builds fixed C4096/F16/max-768
settings with exact selected alias and native/sandbox; explicit caller model,
force, arbitrary config, generic fallback, borrowed runtime, downloads and
ordinary or dual mode crossover are refused. It clips the requested absolute
cutoff to saved runtime and max-job minutes, 8 GiB memory and the existing
2 GiB disk/host and 768 MiB GPU reserves. Other active/uncertain coverage,
practical/historical/dual/staged/retirement ownership blocks it. The explicit
default-off natural opportunity orchestration described in
[its separate guide](python-natural-opportunity.md) calls this wrapper only
with fresh admission and a complete 43-minute window plus 5-second handoff.

Under the existing scheduler lock, the ticket revalidates both owner tokens,
private exact state/settings, clean current source and archived selection,
installed native executable and libraries. It durably appends a deterministic
session intent (artifact + revision + exact hardware/native/protocol/config)
before the existing guard and early schedule job marker. Any intent, previous
profile, aborted preflight, partial or infrastructure session bars automatic
replay. The ordinary/dual native modes retain their existing behavior. Existing
actual local-file checksum/fit/prelaunch stabilization and watchdog are all
required. The Python-only full artifact receipt is created while watchdog is
armed and revalidated before launch; the real native writer additionally
proves the loaded mapped engine, source closure, hardware, artifact and pinned
sandbox exactly match the selected evidence before reserving any case.

A single session attempts at most 12 exact cases with deterministic durable
case reservations. It stops before a next case if insufficient remaining
budget. A 180 s conservative per-case window includes generation, sandbox
verification, test groups and cleanup; 180 s separate reserve is required for
post-session native/source/sandbox proof, cleanup and finalization, plus a
240 s load/pre-writer collection reserve before native load. The minimum
initial session budget is 600 s (not 12 times the worst-case window). Current
guard cancellation propagates into strict Python-only Podman verification;
its cleanup remains mandatory. There is no
retry or continuation of old partial cohorts. If budget allows a partial
sealed batch, its real observed counts are preserved, but it is never ranked.
Infrastructure failure/late cancellation never invents case results, and
unsealed raw records are retained. The existing lifecycle takes its final
watchdog sample, requires positive owned child exit and exact PID absence,
re-verifies both locks/ownership and clean current source after cleanup, then
links the sealed batch/session/process/artifact digests in its immutable
`scheduled-result`. Only the independent replay finalizer can append validated
Python results. No public export or live hardware run occurs in this change.

## Python-only cleanup settlement (cross-work replay)

The separate `python-session-safety.js` replay validates the exact deterministic
session intent, original selected evidence, scheduler candidate/profile/job
key, durable terminal scheduler snapshot, actual lifecycle and immutable bounded
categorical history. The existing strict Python internal executor records a
code-owned witness at executor entry, native launch entry, child spawn and actual
exit plus exact PID absence. A no-child result requires the observed terminal
preflight with no executor, or an exact failed executor-before-native-factory
lifecycle; absence alone never suffices. A positively cleaned child can settle
categorically even after partial/error observations, but these records do not
become scores or permit retry. Unsettled, malformed, orphan or late history is
held by the read-only verifier regardless of cutoff or preference. Cleanup
settlement itself may finish after cutoff, still under both exact locks and
verified source/state; it cannot launch or extend the runtime window.

Production `store.pythonSessionEvidence()` returns only bounded categorical
IDs, immutable digests and scope fields, not private generated code or sandbox
output. New Python ticket/session checks use the verifier and refuse unrelated
or ambiguous unresolved Python sessions. The reviewed [cross-work safety gates](python-cross-work-safety.md) also
replay owned Python session evidence at existing ordinary and managed
retention boundaries, including opt-out. The natural dispatcher remains
default-off and this source-only correction adds no activation or deletion
authority, manual clear, or retry route. The tests use temporary SQLite and controlled synthetic
scheduler witnesses, not real inference, containers or user files.
