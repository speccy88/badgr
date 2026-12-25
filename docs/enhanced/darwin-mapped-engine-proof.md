# Experimental Darwin mapped engine provenance

This source-only native proof module is a **non-admitting** bridge candidate
for the existing guarded llama.cpp Metal adapter. It does not install or
launch engines, load model weights, mutate another process, acquire task
ports, read process memory, alter privileges or invoke any untrusted
command. It is not called by current Mac or ordinary automation. Positive
evidence still has `approvedNative:false`, `comparisonEligible:false`,
and `completeNativeAttestation:false`.

## Actual read-only native evidence

The small C helper uses standard public macOS SDK declarations from
`libproc.h`, `sys/proc_info.h` and `mach/vm_prot.h`; no hard-coded ABI
offsets. It reads the exact PID's BSD process identity, executable path,
and bounded executable-region/vnode metadata. The direct, unprivileged
owned ChildProcess identity must match kernel PID, parent, UID/real/saved
UID, start time and executable before and after enumeration. Region
addresses and inodes are exact uint64 strings; nonmonotonic, incomplete,
writable executable, malformed, oversized and invalid identity evidence
fails closed. The helper accepts terminal EINVAL only following a positive
bounded region enumeration. Other native errors are categorical refusals.

The collector requires the explicit canonical owned executable, reviewed
pinned helper binary, and a closed expected engine file SHA-256 manifest.
It uses the real native path and child ownership, held no-follow file
descriptors, native inode/device identity, bounded streaming checksums,
before/after file identity, fixed subprocess environment, 10-second
per-probe and 30-second total deadline. The helper and child's identity and
mapping set must be unchanged throughout the read. Only read-only
observation occurs; no root, debugger, task-port entitlement or target
process mutation.

## Scope and honest limitations

Linux's existing engine fingerprint hashes the owned executable and actual
mapped `libllama`/`libggml` libraries, not all executable OS mappings.
The experimental Darwin scope is analogous: the actual mapped executable
plus exact expected `libllama*`/`libggml*` dylibs. Every engine-looking
mapped file must be an exact expected pinned canonical file with verified
vnode and SHA. Missing/new/unknown engine-looking paths fail closed.
Anonymous, dyld shared-cache and other executable mappings are counted and
bound to the private session mapping digest, but are **not** attested
as full native dependency closure, code-signing, memory residency or OS
isolation. We never assume that a name proves a library. A static engine
without a positive reviewed native dylib roster stays unsupported here.

The summary omits absolute paths, PID, UID, start times and raw mapping
ranges. It distinguishes the private address-based session mapping digest
from a stable observed-engine-file build digest. No actual speed or
intelligence metric is produced. The future adapter hook
`inspectManagedDarwinEngineProvenance` requires an actual owned
`ManagedServerBackend`, native Metal load and full reported residency,
but still returns `memoryGuardVerified:false`. Borrowed endpoints, generic
caller process IDs and non-Darwin platforms cannot enter that hook.

A reviewed native build must still establish exact helper source, compiler,
SDK and binary provenance. A real guarded model lifecycle additionally
needs the pinned external-volume/model proof, exact actual Metal/runtime
configuration, genuine process physical-footprint high water and host
swapout/pageout/pressure/thermal limits, live process identity before and
after inference and confirmed exact owned exit and absence. An ordinary
Mac legacy observation or SDK fixture cannot substitute for this proof.
MLX uses a separate native worker and requires an independently verified
MLX runtime/library provenance scope; this llama-specific proof is not
a generic MLX admission.

## Hosted native fixture

Portable tests verify parser bounds and identity, unknown/non-engine
classification, wrong/missing/late engine roster, path and vnode
substitution, false admission, and unsupported platform refusal.
The native test runs only on hosted GitHub Actions macOS arm64, or explicit
developer opt-in `BADGR_DARWIN_NATIVE_FIXTURE=1` on native arm64 Darwin.
It compiles the tiny SDK helper and harmless C child plus synthetic
`libggml` fixture dylibs in a temporary directory. It checks actual
read-only mapping and SHA, pinned helper rejection, cancellation and a
harmless timed helper, a newly loaded synthetic dylib (old manifest must
fail), exact expanded roster and owned child exit. It cleans only the
fixture it owns. No model, GPU inference, network, runtime installation
or system setting is involved. Native SDK compile or observation failure
is a failed experimental test, not a successful measurement.

The source is derived from the dormant reviewed prototype
`d490c484d32bb8dbf0e9d60ee220880874410b31`, narrowing the engine observation
scope explicitly. Primary SDK implementation references:

- [Apple XNU proc_info definitions](https://github.com/apple-oss-distributions/xnu/blob/main/bsd/sys/proc_info.h)
- [Apple libproc public API](https://github.com/apple-oss-distributions/xnu/blob/main/libsyscall/wrappers/libproc/libproc.h)
- [Apple libproc implementation](https://github.com/apple-oss-distributions/xnu/blob/main/libsyscall/wrappers/libproc/libproc.c)

The actual target SDK test, rather than an inferred layout from source
headers, is required before considering any native model admission.
