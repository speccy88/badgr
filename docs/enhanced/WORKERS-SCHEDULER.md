# Private workers and bounded scheduled runs

These are **opt-in local APIs**. No background service, permanent scheduler, model download, remote job, or public listener is created by the install. The coordinator receives result records only; it has no command, shell, inference or job dispatch endpoint.

## One private results store across machines

Use the ordinary local SQLite store. On each worker, run benchmarks locally and retain the results even when the coordinator is unavailable. Run a separate sync operation when connectivity returns. Use a distinct ID and a secret of at least 32 cryptographically random bytes for each authorized worker. Configure the secret via your local secret manager or a process-local environment variable. Do not put keys into JSON configuration files, Git, shell histories, URLs or result records.

Coordinator (Node.js 22.13+):

```js
import {openStore} from './packages/badgr-local/src/enhanced/store.js';
import {createResultCoordinator} from './packages/badgr-local/src/enhanced/worker-sync.js';
const store=await openStore(); // private local SQLite
const server=await createResultCoordinator({
  store, workers: {'mac-worker': {secret:process.env.BADGR_MAC_SYNC_SECRET}},
  host:'127.0.0.1',port:8766,
});
console.log(server.url);
process.once('SIGINT',async()=>{await server.close();store.close()});
```

Worker (same machine or a localhost-only private SSH tunnel):

```js
import {openStore} from './packages/badgr-local/src/enhanced/store.js';
import {syncResults} from './packages/badgr-local/src/enhanced/worker-sync.js';
const store=await openStore();
try {
  const receipt=await syncResults({
    url:'http://127.0.0.1:8766',
    workerId:'mac-worker',
    secret:process.env.BADGR_MAC_SYNC_SECRET,
    records:store.list({limit:10000}),
    includeRaw:false,
  });
  console.log(receipt);
} finally {store.close()}
```

Preview the default projection with `projectResults(records,workerId)`. It strips conventional credential fields/patterns and omits prompt, message, trace, raw response, model path, command, argument, stdout/stderr and fixture fields. Summary records and ordinary measurements remain potentially sensitive; only sync to a trusted machine. Imported records contain sync provenance and must not be relayed back as new local records. Raw traces require both worker `includeRaw:true` and coordinator `allowRaw:true` for that worker. No redactor is exhaustive: inspect records before exporting or sharing them. Use synthetic test inputs.

### Network

By default the coordinator only binds a literal loopback address. Use a private authenticated SSH tunnel or run a coordinator with a specific RFC1918/Tailscale (100.64.0.0/10) or IPv6 ULA address and an existing trusted TLS certificate and key. Direct binding requires `allowPrivateBind:true` and `tls:{key,cert}`. Direct remote worker sync additionally requires `allowPrivateRemote:true`, HTTPS, and an exclusively private DNS or IP resolution. The client pins the resolved private address for the request and retains standard TLS verification. It does not follow redirects or disable certificate validation. Do not expose the coordinator through public port forwarding, an Internet-facing proxy or a public tunnel. Network access controls are separate from worker authentication. Keep secrets independent of other credentials. If revoking a worker, remove its ID from the local coordinator configuration and restart your own coordinator.

Requests are HMAC-SHA256 signed over version, method, path, worker ID, timestamp, nonce and exact body SHA-256. Timestamp window is five minutes, replay nonce cache bounded; duplicate result IDs are idempotent across restart. The replay cache is process-local, not durable; a restart cannot create duplicate records because content-addressed sync IDs are retained in SQLite. Incoming records are schema/version checked, redaction checked and transactionally ingested. Altered projection content receives a different record ID (separate projection), rather than overwriting historical data. One request accepts at most 128 records and 8 MiB; default sync sends 64 records per batch from at most 10,000 supplied records and caps individual request duration. Larger exports require explicit partitioning by the caller. No automatic retries; after an interrupted batch, repeat the operation and already accepted records deduplicate. The coordinator does not accept untrusted job descriptions, backend configuration to execute, or arbitrary code.

## No-JSON standalone automation (recommended)

Use **Automation** in the web dashboard or `badgr enhance tui` over SSH. Both share the private preferences and archive. The CLI also supports flags without user-maintained JSON:

```sh
badgr enhance automation-config --enabled true --mode automatic --interval-hours 24 --retention keep-best --allow-downloads true
badgr enhance automation-discover
badgr enhance automation-run --dry-run
badgr enhance automation-run
badgr enhance automation-summary
```

The default is disabled; the download toggle is independently off. Set `--local-only true` for offline discovery. Select an exact candidate with `automation-run --model ID`, or let the runner automatically test compatible unseen artifacts. `--force` bypasses the due time, not immutable artifact deduplication. The runner records successful, failed and skipped cycles; cancelled or failed attempts back off rather than becoming successful scores. The foreground `automation-watch` command can run unattended until interrupted; a cron job can instead call `automation-run` repeatedly (the saved interval controls eligibility). A CLI or agent can read structured summaries and compare archived evidence. No OS schedule is installed.

Automatic execution currently manages single-file GGUF via an installed llama-server CPU, CUDA or Metal backend. Runtime capability, verified source checksums, disk budget and resource guards constrain eligible candidates. Choose `--benchmark-mode agent` for isolated quick agent quality + inference tests (requires preloaded trusted sandbox) or `--benchmark-mode inference` for throughput without executing agent tools. Best-model retention uses a scope-specific rank: strict task success then useful throughput for agent benchmarks, measured generation speed for the inference-only scope. It never ranks across incompatible scopes. Download retention affects exclusively immutable artifacts the runner owns and verifies; original user models and benchmark records remain. See [README](../../README.md) for usage.

## Advanced bounded manual/scheduled execution

The separate low-level `planCandidates` planner discovers eligible installed models or proposes downloads for operator review. The new runner consumes a versioned plan without executing arbitrary strings or automatically downloading any model. Preview first:

```js
import {runScheduled} from './packages/badgr-local/src/enhanced/schedule-runner.js';
const report=await runScheduled({
  plan, profile:{id:'standard-v1',runtime:'llama.cpp'},
  home:'/path/to/private/scheduler-state', dryRun:true,
  limits:{maxCandidates:3,maxRuntimeMs:600000,maxJobMs:120000},
});
console.log(report);
```

The preview reads existing scheduler state, creates no files, invokes no model, and identifies which local candidates would run. It skips duplicate plan entries and previous attempted jobs. Download-review rows always remain skipped, even when the user opts into a real run: model acquisition is a separate authorized operation. The profile should include immutable artifact identity, engine, settings and suite version so configuration changes produce a new job key.

An explicitly enabled local operator can pass a trusted application-owned runner function and guard. The guard is required and must fail closed on missing telemetry or busy GPU, unacceptable thermal/power status, battery restrictions, or insufficient RAM/storage. The executor must use the model inventory associated with the selected immutable artifact ID, respect the supplied AbortSignal and never terminate unrelated workloads.

```js
const actual=await runScheduled({
  plan, profile:{id:'standard-v1',runtime:'llama.cpp'},
  home:'/path/to/private/scheduler-state', dryRun:false, enabled:true,
  limits:{maxCandidates:3,maxRuntimeMs:600000,maxJobMs:120000},
  guard:async({id,profile,signal})=>{
    // Trusted local resource and service-ownership checks belong here.
    return {allowed:false}; // fail closed until checks are wired
  },
  executor:async({id,profile,signal,maxRunMs})=>{
    // Trusted local adapter should benchmark exactly this artifact, save records
    // in its private store, unload only its owned process, and honor signal.
    throw new Error('No local executor configured');
  }
});
console.log(actual);
```

The schedule state uses an atomic JSON replacement and private local lock. It records a deterministic job key before dispatch, stores only run status/record ID, and labels a previously running interrupted job on recovery. It never silently reruns a failed or interrupted mission under the same profile. Operators may deliberately retest with a separately identified profile/configuration or archive state after reviewing evidence. The global runtime and per-job time budgets propagate cancellation to cooperative adapters. **This does not forcibly terminate arbitrary callbacks that ignore the signal.** Do not use untrusted callbacks; real process cleanup is the adapter's responsibility. No next candidate starts after a deadline/guard denial. The low-level callback runner does not install launchd/systemd/Task Scheduler entries, download weights, promote finalists automatically, monitor temperature continuously or provide a remote job queue. See the integrated owned-runtime workflow below for local promotion and periodic thermal monitoring. For OS scheduling, use an explicit operator-reviewed command and the existing schedule guide; verify dry-run behavior before enabling execution.

## Tests

```sh
cd packages/badgr-local
node --test tests/enhanced-node/worker-schedule.node-test.js
```

These use synthetic examples, temporary SQLite stores and ephemeral loopback HTTP, verify HMAC authentication, replay rejection, schema validation, public-address restrictions, idempotency, omission of private/raw fields and scheduler guard/duplicate/interrupt/budget behavior. The tests do not configure a private network or a permanent scheduler and do not report measured model performance. Real TLS across distinct machines remains to be validated when explicitly configured.

## Runnable guarded CLI workflow

`badgr enhance scheduled-run --config FILE --dry-run` previews an explicitly approved local candidate inventory and prior schedule state without touching model files or launching inference. A plan-only config is still supported for reviewing discovery output. To run actual benchmarks, first complete the dry-run and set `enabled: true` in a private config; then omit `--dry-run`.

```json
{
  "enabled": false,
  "profile": {"id":"daily-screen-v1"},
  "modelRoots": ["/absolute/path/to/approved/local/models"],
  "sandboxImage": "docker.io/library/python:3.12-slim",
  "candidates": [{
    "id":"chosen-local-artifact",
    "modelName":"my-local-model",
    "modelPath":"/absolute/path/to/approved/local/models/model.gguf",
    "sha256":"REPLACE_WITH_ACTUAL_64_HEX_SHA256",
    "backend":{"kind":"llama.cpp-cuda","binary":"llama-server","config":{"gpuLayers":99}}
  }],
  "limits":{"maxCandidates":1,"maxRuntimeMs":600000,"maxJobMs":500000,"maxModelBytes":8589934592,
    "minRamBytes":2147483648,"minDiskBytes":2147483648,"minVramBytes":805306368},
  "benchmark":{"contextTokens":4096,"maxTokens":256,"seed":42,"taskTimeoutMs":60000,"requestTimeoutMs":30000},
  "promotion":{"enabled":true,"minQuickSuccess":0.75,"minQuickCorrectPerMinute":1,
    "maxStandardCases":12,"minRemainingMs":60000}
}
```

The placeholder file path, SHA and runtime must be replaced before use; the Python image must already be locally installed and independently trusted. The workflow uses only explicitly configured managed llama.cpp CPU, CUDA or Metal backends and a single-file local GGUF, not a shared daemon. The configured candidate identity is tied to the immutable file SHA and runtime settings. A local model ID can be linked to a prior discovery plan by supplying the optional `plan` with matching IDs; download-review and unknown candidate rows never execute. The automatic preflight checks approved root containment, GGUF magic, file bytes and SHA-256, AC power, CPU load, available host RAM and disk. NVIDIA CUDA requires one detected NVIDIA GPU, no other GPU compute process, adequate free VRAM, low utilization, and safe temperature. Metal and CPU check conservative memory and thermal headroom. CPUs/Metal may lack readable temperature sensors; explicit `allowMissingTemperature:true` is required to run if temperature is unavailable, and `allowBattery:true` explicitly permits non-AC/unknown AC state. Neither is enabled by default. The coarse safety memory budget is not an architecture-aware fit guarantee, actual load can fail. After loading, periodic thermal checks abort on excessive temperature or unavailable required telemetry; the runtime stops only the owned process. Thermal sampling does not measure every instantaneous peak and it does not continuously monitor all battery, memory, or service-ownership changes.

Each job stores measured performance with one repetition of the three runtime smoke cases plus the actual four-case quick suite. If promotion is opted into and every quick case is measured without infrastructure failures/timeout, the configured success and correct-task-throughput thresholds pass and enough job time remains, it runs an independent standard subset excluding quick case IDs. A full disjoint standard pool is called `standard-heldout`; a capped subset is explicitly labeled `standard-heldout-screening`. This does not automatically promote to extended finalists or compare against all existing recommendations. SQLite stores trial and run records, profiling context, loaded settings and promotion outcomes. Interrupted/failed jobs remain in state, and a matching already attempted artifact+settings/profile does not silently rerun. Change the explicit profile/settings for deliberate retests. Never use the benchmark scheduler to manage unrelated GPU services. Real scheduled workflow on distinct physical machines still needs operator-controlled validation; tests here use a separate protocol fixture child, actual runtime/evaluator/SQLite plumbing, and test doubles only for promotion.

## Explicit model acquisition

For low-level explicit acquisitions, a separate `download-model` CLI command supports one explicitly selected public single-file Hugging Face GGUF pinned to an immutable commit SHA. It does not execute repository code, auto-select a model, enable remote-code loading, or run from scheduled workflow decisions. Preview first; the selected output directory must already exist.

```json
{
 "enabled": false,
 "repo":"owner/model-GGUF",
 "revision":"REPLACE_WITH_ACTUAL_IMMUTABLE_COMMIT_SHA",
 "filename":"model-Q4_K_M.gguf",
 "sizeBytes":123456789,
 "sha256":"REPLACE_WITH_PUBLISHER_64_HEX_LFS_SHA256",
 "destinationRoot":"/absolute/path/to/approved/local/models",
 "maxDownloadBytes":1000000000,
 "minDiskBytes":2147483648
}
```

Use `badgr enhance download-model --config FILE --dry-run` to confirm size, disk headroom, immutable identity and target; enable and omit `--dry-run` only for the intended artifact. The downloader makes no network requests in preview. It streams exact bytes from HTTPS Hugging Face artifact domains, rejects arbitrary redirects, refuses out-of-budget, truncated, oversized, compressed or incorrect-magic data, verifies publisher SHA-256, and commits atomically without overwriting existing files. It computes SHA even if publisher SHA is missing; that case requires explicit `allowMissingChecksum:true` and reports `sourceChecksumVerified:false`. Do not confuse a computed checksum with source verification. A matching existing SHA can be reused without network access. Partial files from ordinary failures are removed; an abrupt process kill may leave a private partial file/lock, which the operator should inspect before removing. No automatic retries or automatic permanent jobs. Split GGUF, MLX and model repository scripts are outside this acquisition path.

The downloader tests use mock HTTP stream responses and temporary files only; no real weights are downloaded by the automated tests.
