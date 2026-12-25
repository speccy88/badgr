# Code-owned engine research: admission review (not executable)

The pure research planner treats inference performance and objective quality as separate
workloads. An inference screen carries `correct: null`, never a guessed zero. Its
performance frontier compares throughput, TTFT and guarded memory in the same
workload; it cannot open a quality promotion or claim a best overall model.

The private admission review adapter is deliberately dormant. It reads an existing
private local SQLite archive read-only, with bounded decoded rows and archive
integrity comparison. It does not create a policy or import a caller-provided
archive object. One exact explicit opt-in row must match the current verified Git
source closure, saved settings, absolute installed engine hash and remaining
time window. A missing/ambiguous row returns unverified before native probing.
There is no CLI for creation or execution of that opt-in. A pure synthetic
reconstruction is exported for tests; its output has no launch authority.

This first supported review shape is Linux, llama.cpp CPU/CUDA, an existing
inference workload with safe-fit and SSD optimizations off. It does not switch
maximum-capacity settings to safe-fit. No other installed engine, borrowed endpoint,
unverified cleanup, special configuration, unsupported artifact, or missing
metadata is substituted. It conservatively excludes any old ordinary attempt under
the same exact current workload scope. The cached discovery row binds exact query
and exact immutable descriptor; workload scope is derived from current settings
and hardware, not fabricated as an archived catalog field.

Only one already-owned regular single-link canonical managed GGUF is selected
deterministically using independent fit estimates. A fresh full SHA-256, publisher
pin/path/length and bounded complete header, same inode metadata, explicit native
metadata probe, and current independent host/device memory and disk reserve are
required. Existing acquisition code is consulted only in dry-run for its exact
canonical path, never for a network transfer. Current process metadata inspection
does not constitute guard admission. No model bytes are acquired or executed.

The result uses the actual existing scheduled inference fixture descriptor
(three cases, one repetition, one warmup, 128 output tokens; runtime-warmed does
not imply a proven cold or warmed KV cache). It invokes the same existing
managed scheduler dry-run, whose executed count is zero. The review reservation
digest binds source, exact archived rows, installed executable/capability,
hardware, local artifact inode, workload and selection. It is not the actual
engine-observation reservation and does not append a measurement.

An optional opaque in-process review-only ticket records the exact current
outer lock identity. A later rehearsal requires the independently held existing
schedule lock too, and revalidates current private bytes, source and archive
references, canonical file inode, and expiry. A forged object or copied serialized
ticket fails. Neither ticket nor review can authorize a child, change retention
or create an observation. The actual bridge explicitly refuses execution even
with generic execute=true. The private review does not alter the ordinary scheduler
or any global cleanup policy.

## Remaining integration requirements

* Code-owned natural selection and policy opening, not caller JSON authority.
* Under both existing locks, reconstruct actual selected owned artifact and
  exact runtime closure, then bind a new durable engine-observation reservation
  to the actual schedule/automation identity before any child can start.
* Revalidate exact effective runtime and configuration evidence before inference,
  with independent existing memory watchdog, source/hardware identity and
  ownership checks; no execution on proof failure and no alternate fallback.
* Capture real request/response/sample proof and finalize only from the exact
  linked lifecycle and positive cleanup. Never retrospectively attach a prior
  performance record to a new reservation.
* Apple Silicon unified-memory admission requires exact external-volume evidence
  for the artifact root, actual Metal/MLX runtime mapped identity, the configured
  maximum-capacity policy and the existing official guard. A legacy observation
  remains legacy, not a typed native observation without that evidence.

No user hardware or live runner is required for the synthetic tests.

## Apple Silicon review only

A separate typed Metal policy binds the exact owner-selected external volume
root and UUID. The source-only native helper requires Apple arm64, an actual
mounted external device, exact UUID/mountpoint, and explicit ownership-enabled
diskutil metadata. An unknown plist schema or disabled filesystem ownership
fails closed; no alternate disk or internal SSD use. Canonical directories
from the mount to the private home and managed artifact are same-device,
owner-controlled, nonsymlink paths; the GGUF is single-link and publisher-pinned.
The full hash and bounded header read use the same anchored open file; path,
inode, timestamps, directory anchors and volume identity are rechecked. The
source-only cloud tests use synthetic volume and local evidence, never a real
Mac volume or model.

Pure Apple Silicon review retains exact saved maximum-capacity (or safe-fit)
and configured memory ceiling. It uses the actual corresponding fit reserves
and independent detected unified-memory evidence; it does not invent a
safe-fit fallback. As currently designed the reviewed platform bridge's
minimum reserves exceed ordinary maximum-capacity reserves. This is exposed
as an explicit bridge incompatibility; no execution, generic override or
silent larger reserve. Even safe-fit can only produce the private metadata
review until actual mapped runtime/native identity and archive linkage are
independently proven. No opaque execution/review ticket is issued for Metal.
The current ordinary Metal guard and existing legacy observations are unchanged.

## Successor scope

The bounded Linux explicit execution authorization and append-only settlement
lane are described in [Guarded engine execution](engine-execution.md).
The generic managed planner remains preview-only; the separate code-owned
workflow must independently reconstruct the private evidence and obtain a
live opaque ticket. Apple Silicon candidate review remains read-only.
