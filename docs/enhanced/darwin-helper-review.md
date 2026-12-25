# Native macOS helper: review-only SDK build

This development lane does not authorize native engines or model inference.
The libproc helper can be built from the current **clean, verified source
checkout** using Apple's installed native arm64 macOS SDK. It does not install
Xcode, packages or engines, run a model, or execute the resulting helper.
The external destination must already be a private, owner-controlled
directory on the explicitly pinned external volume (with ownership enabled).

Read-only review:

```sh
node packages/badgr-local/bin/badgr-local.js enhance darwin-helper-review \
  --home /Volumes/External/private-badgr-home \
  --volume-root /Volumes/External --volume-uuid EXACT-VOLUME-UUID --dry-run
```

After separate explicit operator authorization, at a suitable idle time,
replace `--dry-run` with `--build-helper --authorize`. This requests a
bounded compile of only the repository's reviewed C source, using system
`xcrun` and native Apple clang. No arbitrary compiler commands or flags
are accepted. It requires an existing canonical external private home,
verified mount identity and 4 GiB free-space reserve. On success it writes
a new exclusive private build directory and a `build-review.json` receipt
there. The receipt binds current Git source, selected compiler and direct
SDK headers, build flags, external volume proof, and the actual bounded
thin arm64 Mach-O binary fingerprint. It is **not** full SDK/transitive
dependency attestation, a runtime measurement, or native execution consent.
No internal-storage fallback is requested. A compiler failure may retain
its own private incomplete directory; no success receipt is returned.

The hosted Darwin libproc fixture proves only limited owned-process mapped
engine-file observations. Real model execution would still need a separate
code-owned guarded workflow, verified actual runtime mapping and workload,
and positive lifecycle/cleanup evidence. Until that exists and is reviewed,
the native path stays disabled, including MLX.

## Dormant guarded ready/post mapping witness

`darwin-review-witness.js` creates an opaque in-memory observation only
for an actual fresh managed Metal adapter on native arm64 macOS. It does
not construct or launch a model. It creates its own watchdog using the
production native telemetry sampler and real managed runtime statistics,
the selected positive memory ceiling, the existing 200 ms / 1400 ms
sample interval/deadline and conservative bridge reserves (at least 2 GiB
host and 768 MiB device-equivalent policy). It guards the exact owned
child and takes matching ready and post mapping snapshots, checking
independent memory/pressure counters at both boundaries. Caller reports,
borrowed endpoints, changed mapped scope and aborts do not issue a
receipt. The current 8 GiB test setting is not a blanket hardware limit.

The guarded witness resolves only an opaque actual helper build object from
the same process, claimed once into an unforgeable review lease, never a serialized JSON receipt or caller path/hash. It
rechecks the originally held external device/directory identities, volume, source and binary identity before each
native helper invocation. A separate durable authorization is not yet
implemented. The receipt remains private and **non-admitting**. Even
success does not verify full dyld/transitive closure, durable helper receipt,
model/workload, final process cleanup or publication. A future
code-owned executor must verify these separately under both existing
locks and perform sole owned cleanup, including on witness failure.
No production scheduler call site or native launch is added here.

Ready/post consistency additionally requires the exact native PID, parent,
original real/effective/saved UID, start second/microsecond and executable
identity to match through a private lifetime digest, not raw identity
fields. A second actual opaque-lease resolution after each mapping scan
rechecks original external directory/volume, clean source and helper hash,
and the independent memory watchdog checks again before accepting the
observation. Late missing/changed evidence rejects. These remain sampled
proof boundaries, not an adversarial same-UID path-race defense, complete
runtime closure, or launch authorization.
