# Explicit owned MLX-LM native engine (development candidate)

The adapter is distinct from the existing llama.cpp Metal engine and Ollama's
HTTP wrapper. It is not registered automatically, not a scheduler lane, and
has not been physically validated by this change. Existing llama.cpp and other
runtime modules are unchanged. The separate platform core must admit the
`mlx-lm` memory guard only on actual native Darwin arm64. No score, model
selection, download or runtime installation occurs in this branch.

## Native path and metrics

`MlxOwnedBackend` exposes `probe({signal})`, `load(model,{signal})`,
`generate(request)`, `benchmark(request)`, `stats()` and `unload()`. Constructor
requires `manualOptIn:true`, exact operator-selected external volume UUID/root,
existing external storage/model/venv paths, approved artifact SHA/size roster,
independently reviewed external installed wheel-closure manifest SHA,
canonical Python interpreter target SHA, exact Python/MLX/MLX-LM version triplet,
model alias and explicit context. This is a development interface, not a new
user-facing authorization mechanism. No generic remote provider, cloud fallback,
server port, `trust_remote_code` or hidden shell command.

One parent-owned direct Python process waits for a private load handshake;
only after the independently armed guard checks the actual child does it import
MLX, `mlx_lm.load` and run local model weights on explicit Metal device. Each
request is bounded one-at-a-time newline JSON over private stdin/stdout, no
HTTP and no reuse of unrelated cached models. `probe` uses metadata only and
returns `verified:false`, `nativeMetalVerified:false`; package versions alone
are not native inference support. Native load requires real `mx.metal` and
`mx.core.gpu` evidence, exact ready model/config/versions and guard verification.
It reports backend `mlx-lm`, residency `unified-native`, type `mlx-safetensors`,
model manifest digest (not a fabricated GGUF SHA), exact installed closure digest
and device. Native package compatibility/loaded files mapping proof is not yet
physically attested; no public rank or coverage finalization is wired.

The worker uses the publisher's `stream_generate` and sampler API, preserving
actual `GenerationResponse` prompt/output tokens, prompt/decode TPS, final
reason and MLX allocator peak GB. Native TTFT is first stream packet measured
in the Python worker, excludes loading; not identical to network stream TTFT or
first visible text. Native response TPS are not divided from guessed tokens or
wall time; missing/nonpositive native rates stay null. Phase durations and
per-token latency stay unknown when the publisher does not expose them.
End-to-end output TPS is separately derived from actual token count/elapsed time.
The synthetic trial uses seeded per-request numerical tokens and does not
suppress EOS; early stop is measured but not admitted as a length-matched pp/tg
trial. Warmup must be excluded; do not mix MLX quantization artifact or native
measurement scopes with GGUF/llama.cpp. Every response has
`guardFinalizationPending:true`; no validated observation may be emitted until
owned unload and actual final guard/cleanup evidence have passed.

Explicit initial capabilities: reviewed text-only Llama/Mistral/Qwen2/Qwen3
standard local MLX affine safetensors, config quantization bits and group size
verified, exact model context 32..1,048,576 reported, adapter request context
capped 32,768 and output 4,096 plus actual tokenizer length check. Other model
families, vision/audio/custom code, tools, arbitrary thinking/stop options,
SSD expert paging, unspecified quantization, and unknown tokenizer formats
fail rather than silently falling back. This is not a statement that every
architecture/quantization in those initial families has been physically tested.

## Guard and storage

Existing reactive Mac memory guard, with separate core change for true
`mlx-lm` engine kind, is used without mislabeling it as `llama.cpp-metal`.
Fixed 8 GiB physical-footprint high-water ceiling, 2 GiB host reserve, strict
zero new pageout/swapout and owned child cleanup; initial headroom includes
artifact bytes. No `sysctl`/wired-memory changes or disk swap. One bounded
180-second load/session window and bounded per-request deadlines. A timed-out
or failed session is terminated/observed absent, not silently retried. Native
MLX allocator memory is distinct from the independent OS physical-footprint
high-water; the latter is the safety ceiling.

All adapter-created home/temp/cache paths and existing staged artifacts/venv are
under explicit verified external volume and UUID, not an automatic default.
Exact volume device and canonical path are rechecked before/after load and in
watchdog sampling; reserve 4 GiB storage. Existing system interpreter binary and
system frameworks remain existing dependencies, never copied into the user's
internal disk by this adapter. Model and site-package files are rehashed against
approved manifests, local regular files only; model safetensor headers and shard
roster/index are bounded and checked. Unknown files, unreviewed wheel closure,
ambient environment/API keys and source model code refused. The approved runtime
closure manifest is a *future* independent wheel archive-to-installed proof;
it does not exist merely because a venv or versions are observed. Its schema is
`badgr-mlx-runtime-wheel-closure-v1`, exact version triplet, reviewed wheel
provenance digest, pyvenv.cfg hash and exact installed site-package entries
(relative name, SHA256, bytes), approval separately issued by reviewer. The
adapter rehashes actual site-package payloads and rejects extra files/symlinks.
Do not mint that manifest from an unverified installation.

Offline package environment flags and no remote code are hygiene, not physical
outbound network isolation. Volume sampling is reactive and must be separately
validated under unmount/disconnect, held safe mountpoint and owned termination;
no internal fallback is permitted. No actual Mac, packages or model were
accessed in this change. The guard currently cannot be claimed as kernel hard
allocation or filesystem isolation, nor as an adversarial integrity sandbox.

## Planned isolated real validation (not performed)

1. Separate owner approval, genuine idle with no automatic workload competing;
   existing scheduler/other processes untouched, only exact external volume.
2. Resolve official PyPI wheels for CPython3.12 arm64, exact versions/metadata,
   size and SHA, separately cap transfers/install and prove every archive and
   installed RECORD payload independently. Reuse only exact verified staged
   wheels if approved. No VCS, builds, source/package fallback or internal cache.
3. Select tiny existing valid or explicitly approved exact MLX artifact (e.g.
   community 4-bit Qwen3 0.6B, separate calibration not best model decision);
   pin revision, all file hashes and tokenizer template. Never use GGUF for MLX.
4. Native metadata probe, actual `load` proof then one tiny generation and
   pp512/tg128 with one warmup and three independent seeds, EOS preserved.
   Strict guard finalization required and exact scope recorded; fail closed on
   unknown native API/device/config/counters/cleanup. Record actual tokens/tps,
   measured peak and final zero pageout/swapout, restore scheduler explicitly.
5. Review actual package mapping identity/device proof, native metric semantics,
   and integration/finalizer before enabling automatic engine selection.

Publisher references: [0.31.3 stream API](https://github.com/ml-explore/mlx-lm/blob/ed1fca4cef15a824c5f1702c80f70b4cffc8e4dd/mlx_lm/generate.py),
[0.31.3 sampler](https://github.com/ml-explore/mlx-lm/blob/ed1fca4cef15a824c5f1702c80f70b4cffc8e4dd/mlx_lm/sample_utils.py),
[0.32.2 official release](https://pypi.org/project/mlx-lm/0.32.2/).
Tests use synthetic packet and fake private pipe only (never native evidence),
validate strict model format and parameters, missing metrics, EOS length,
invalid packet, cancellation, platform refusal and worker API contract.

## External-volume guard hardening (source-only successor)

The volume UUID proof is now distinct from each 200 ms / 1400 ms memory
watchdog sample. Previously every sample serially ran diskutil with a
3-second allowance before memory telemetry, and the root inode was recorded
but not actually compared. That was an observable source-level deadline
and identity risk, not a measured hardware slowdown.

The native candidate now requires exact diskutil UUID/mountpoint, external
device and explicit ownership-enabled proof using the strict Darwin metadata
parser. It holds native no-follow directory descriptors for the exact mounted
volume root and a private same-device owned storage root. Every watchdog
sample rechecks named/held device, inode, UID, mode and canonical path,
mount-device difference from /Volumes, private run/cache directory identity,
and the 4 GiB storage reserve before actual memory telemetry. Native
directory checks hold a temporary no-follow descriptor; the model directory
identity is bound across its full SHA/header review and subsequent request
boundaries. External model/package files must be owned and not group/world
writable; the reviewed interpreter may be root-owned but not group/world
writable. No permission is silently changed.

Full UUID/ownership verification runs at existing lifecycle boundaries and
independently every 2 seconds during the owned session, with a complete
3-second wall deadline and maximum 5-second freshness. No late UUID
success is accepted. A timeout, missing mount, changed named/held identity,
owner/mode/UUID, stale proof or lost reserve invalidates the volume and
fails closed. The independent failure callback can terminate only this
adapter's exact owned direct child. The memory watchdog retains its existing
sample cadence, deadlines, 8 GiB cap, 2 GiB host reserve, and zero new
swapout/pageout requirement. There is no automatic mount or internal
storage fallback.

Final evidence distinguishes actual owned child exit/absence from anchor
release, external storage validity and final memory/pressure verification;
unknown cleanup retains the held anchors and no benchmark passes. Volume
loss cannot be turned into a successful benchmark by a clean child exit.
Normal eject while handles/child are live is not requested by the adapter;
physical disconnect and OS in-flight filesystem races remain reactive,
not kernel-enforced atomic filesystem confinement. An external mount with
ownership disabled or unsafe permissions is explicitly unsupported; no
permissions or system setting is altered.

All tests are source/synthetic, including mount device or inode change,
owner/mode and alias rejection, strict UUID/ownership evidence, expired or
late proof, bounded hanging check, synthetic unchanged Darwin pressure
watchdog and direct owned-child kill. No actual external device, MLX
package installation or native model was accessed. The adapter remains
off by default and no automatic scheduler, new public observation or
native import approval is created by this patch.
