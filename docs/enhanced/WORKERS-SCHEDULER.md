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

## Bounded manual/scheduled execution

The existing `planCandidates` planner discovers eligible installed models or proposes downloads for operator review. The new runner consumes a versioned plan without executing arbitrary strings or automatically downloading any model. Preview first:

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

The schedule state uses an atomic JSON replacement and private local lock. It records a deterministic job key before dispatch, stores only run status/record ID, and labels a previously running interrupted job on recovery. It never silently reruns a failed or interrupted mission under the same profile. Operators may deliberately retest with a separately identified profile/configuration or archive state after reviewing evidence. The global runtime and per-job time budgets propagate cancellation to cooperative adapters. **This does not forcibly terminate arbitrary callbacks that ignore the signal.** Do not use untrusted callbacks; real process cleanup is the adapter's responsibility. No next candidate starts after a deadline/guard denial. The runner does not install launchd/systemd/Task Scheduler entries, download weights, promote finalists automatically, monitor temperature continuously or provide a remote job queue. Those remain future integration tasks. For OS scheduling, use an explicit operator-reviewed command and the existing schedule guide; verify dry-run behavior before enabling execution.

## Tests

```sh
cd packages/badgr-local
node --test tests/enhanced-node/worker-schedule.node-test.js
```

These use synthetic examples, temporary SQLite stores and ephemeral loopback HTTP, verify HMAC authentication, replay rejection, schema validation, public-address restrictions, idempotency, omission of private/raw fields and scheduler guard/duplicate/interrupt/budget behavior. The tests do not configure a private network or a permanent scheduler and do not report measured model performance. Real TLS across distinct machines remains to be validated when explicitly configured.
