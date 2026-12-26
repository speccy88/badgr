# ModelScout manual owned native MLX-LM study

The existing direct `MlxOwnedBackend` now has an explicit manual study
entry point. This is genuine MLX-LM's native owned Python worker, not the
legacy `native-mlx` helper, llama.cpp Metal, Ollama or an OpenAI-compatible
wrapper. It performs no installation, model acquisition, remote code or
automatic scheduling/selection. This source change has not run any real Mac
model, and does **not** admit MLX-LM to the existing public engine-observation
positive-proof lane (currently Linux llama.cpp CPU/CUDA only).

## Explicit config / execution

Use the existing real, owner-approved **idle** benchmark machine and its
same existing external private automation home, including its existing
private `schedule` subdirectory. Never create a competing benchmark home.
The command takes both existing benchmark locks in normal order.
The `native` object is exactly the existing owned adapter options from
[mlx-owned-native.md](mlx-owned-native.md), with `manualOptIn:true` and
the independently reviewed local artifact/runtime closure and external volume
pins. No optional arbitrary command, backend or weaker guard settings.
The artifact's declared repository/revision identifies the owner's selected
local manifest; it is **not independent publisher/revision authentication**
by this runner. All actual artifact bytes and runtime closure are still
verified by the existing owned adapter. Placeholder config shape:

```json
{
  "modelIdentity":{"repository":"owner/model","revision":"<exact-40-hex>"},
  "native":{
    "manualOptIn":true,
    "model":"local-alias",
    "contextTokens":2048,
    "storageVolume":"/Volumes/External",
    "volumeUuid":"<actual-UUID>",
    "storageRoot":"/Volumes/External/private-runtime",
    "modelPath":"/Volumes/External/exact-model",
    "venvPath":"/Volumes/External/exact-venv",
    "python":"/Volumes/External/exact-venv/bin/python",
    "pythonRealPath":"<exact-canonical-interpreter-target>",
    "pythonSha256":"<exact-sha256>",
    "runtimeClosureFile":"/Volumes/External/reviewed-closure.json",
    "runtimeClosureSha256":"<approved-closure-sha256>",
    "expectedVersions":{"platform":"darwin-arm64","python":"<exact>","mlx":"<exact>","mlxLm":"<exact>"},
    "artifactManifest":[
      {"name":"config.json","bytes":1,"sha256":"<exact-sha256>"},
      {"name":"tokenizer_config.json","bytes":1,"sha256":"<exact-sha256>"},
      {"name":"model.safetensors","bytes":1,"sha256":"<exact-sha256>"}
    ]
  }
}
```

Supply the **complete** existing artifact file roster and actual hashes/sizes,
not placeholder values. The owned adapter validates local manifest, config,
tokenizer, safetensors headers, exact byte closure and external file identity.
Context must be at least 640 tokens. All paths are absolute, external except
approved canonical system interpreter target, and no model/runtime directory
can overlap the automation home or its schedule lock location unsafely.

```sh
badgr enhance mlx-owned-study --config mlx-study.json --home /Volumes/External/automation --dry-run
badgr enhance mlx-owned-study --config mlx-study.json --home /Volumes/External/automation --execute
```

Dry-run validates only typed shape, outputs redacted/digest identities and
fixed request plan, never probes model/package files, locks or archive.
Actual execution requires unprivileged Darwin arm64, positively held and
verified external UUID and owner directory evidence, existing scheduler
home, archive headroom and exact clean Git runner source closure before
execution. A missing/non-Darwin environment returns typed no-measurement
without constructing the native backend. Existing manual workflow only:
do not execute while ordinary automation or another study is active.
Both locks are retained on unresolved child/anchor cleanup; operator must
establish actual owned child absence and external volume state before
explicit lock recovery, never rely solely on parent PID being dead.

## Fixed benchmark and actual measurement semantics

One native owned load, 1 warmup (seed 42) and 3 measured requests (43–45):
512 synthetic numerical prompt tokens, up to 128 generated tokens,
temperature 0, top-p 1, top-k 0, min-p 0; 30-second per-request deadline,
180-second overall native session deadline, no retries or EOS suppression.
Actual request/token accounting, native artifact/runtime/version/device,
and response configuration are checked against the selected pins and
exact request roster. Early EOS is an actual observation, not zero score;
it is retained separately and excluded from length-matched aggregates.
Warmup is never a measured aggregate. Native prompt/decode rates come
from the [publisher's pinned GenerationResponse stream API](https://github.com/ml-explore/mlx-lm/blob/ed1fca4cef15a824c5f1702c80f70b4cffc8e4dd/mlx_lm/generate.py)
and [sampler](https://github.com/ml-explore/mlx-lm/blob/ed1fca4cef15a824c5f1702c80f70b4cffc8e4dd/mlx_lm/sample_utils.py).
TTFT means the first native stream packet, excluding model load;
not first visible content over HTTP. End-to-end output rate is labeled
separately (actual output count/elapsed). Median/p95/SD and coverage only
use matched observations with actual available counters. Missing native
rates are null, never estimated from wall time or requested tokens.

The existing adapter's independent reactive 8 GiB owned process physical
footprint guard, 2 GiB host reserve, external 4 GiB storage reserve,
zero new pageout/swapout and pressure checks are mandatory. Archive
opening/writes additionally require 16 MiB headroom beyond the storage
floor. No setting weakens the native guards. Guard/owned child cleanup
and external storage/anchor confirmation, at least three actual process
samples, verified physical high water, zero pageout/swap deltas and pressure
must pass; final source closure must equal initial proof. Numeric samples
are withheld if any request fails or final evidence is incomplete/unsafe.
An MLX allocator peak is a session aggregate (may include warmup),
not whole-system memory or dedicated VRAM, and is kept separate from OS
process physical footprint. No energy or model quality observed.

The private `mlx-owned-study-v1` plan record contains exact local artifact
and runtime digests, source commit/closure, fixed protocol, safe hardware
metadata, request-level actual sample projection/digests, terminal guard
and cleanup projection, observed coverage, and separate informational
profile identity. No raw prompts, output, artifact paths, UUID, credentials,
or remote data. Reported native version/device and reviewed closure are
not independent loaded-library mapping or complete GPU topology proof.
This is a private observational engine study, **not** a controlled
cross-engine comparison, publisher proof, automatic ranking, public
contribution, or grant of execution authority. MLX and GGUF artifacts,
native sampling and TTFT definitions cannot be conflated. Synthetic tests
exercise the lifecycle projection with scripted backend receipts only;
they cannot be archived by the production runner as physical observations.
