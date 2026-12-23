# Agent and intelligence suites
The enhanced module exposes standard JavaScript ESM functions, independent from the legacy Badgr benchmark:
```js
import {runSuite, createOpenAIAdapter, PodmanSandbox} from '../agent.js'
const adapter=createOpenAIAdapter({baseUrl:'http://127.0.0.1:8080/v1',model:'your-local-model'})
const sandbox=new PodmanSandbox({image:'docker.io/library/python:3.12-slim'})
const result=await runSuite({level:'quick',adapter,sandbox})
```
Run rootless Podman with cgroup v2 and delegated CPU, memory and PID controllers. Prepare and audit a trusted local Python 3.12 image before benchmarking; the runner never downloads images automatically. It resolves the local image to a content ID. No privileged mode, sockets, host files or host environment are mounted. The verification probe checks UID, isolated network interfaces, credential-like environment variable names, read-only image root, separate writable tmpfs, actual CPU/memory/swap/PID limits and no container sockets. Each tool operation gets a new container with a bounded writable /work tmpfs and state transferred as size-limited data, not a host-directory bind mount. Tool execution and hidden Python validation never run on the host. If security checks fail, agent cases are disabled, with a reason; direct cases can still run.

Levels: quick (4), standard (48), extended (253 deterministic synthetic variants in 16 categories), research-27-reconstructed (9 families x3 variants), research-120-reconstructed (6 families x20 variants). Recovered portable adaptations: historical-portable (82), historical-nanobot-27, historical-ladder-18, historical-coding-10, historical-capabilities-27; historical-research-120 (six new reconstructed missions x20 fixed matched seeds). Adapted fixtures and changed tool APIs are **not** directly comparable to historical measurements. Missing binary/document and boundary-canary tests excluded; the 82 cases comprise 27 repeated agent cases, 18 ladder, 10 coding/bilingual, and 27 textual cases from the 36-case suite. No historical raw results are part of these data files. Metadata identifies licensing and source.

Strict success checks exact/normalized/JSON final outputs, immutable inputs, exact and semantic JSON artifact contents, no forbidden/new files when specified, required tools and counts, observed output markers, ordered failure/recovery, and hidden Python tests in a fresh sandbox with copied source files. Functional success focuses on validated outcomes rather than all tool/format checks. These deterministic tests measure operational task completion, not adversarially sound code verification; malicious code could deliberately game a test process. Requiring a tool name alone does not establish a correct argument; where needed use exactRead and artifact checks. Execution traces preserve model messages, arguments, results, timings, statuses and usage with conventional secret-pattern redaction. Only use synthetic fixtures; inspect traces before publishing.

The primary metric is 60 × strict successes / total elapsed seconds across completed, failed, timed-out and budget-exceeded measured trials. Infrastructure failures, disabled and cancelled trials are counted separately; they cannot inflate success counts. Wilson 95% intervals accompany measured binary outcomes. Model usage is only counted when reported by the backend. Requested budget includes 8192 context, temperature .2, top-p .95, top-k 20, thinking disabled, 16 iterations, 24 tool calls, 1536 max tokens, 240s mission, and 120s request. Context, top-k and reasoning controls depend on inference-runtime capabilities; configure them through explicit supported endpoint extensions or backend startup flags, and record actual configuration. Do not infer those values from the requested budget. The adapter sends standard max_tokens, temperature, top_p, seed and tools; effective request settings are recorded. Tool startup/verification overhead and hidden validation are part of mission timing when included; distinguish this implementation from legacy timing methodology.

The included tests use a scripted test-double for control flow and scoring, never report mocked results as measured model performance. Optional real container integration tests on a suitable machine must verify the sandbox before executing a live-model tool loop; cloud Docker/Podman may not be available. ## Optional native Pi core framework
The official Pi repository now resolves to [earendil-works/pi](https://github.com/earendil-works/pi). The inspected commit is [58bdf0f](https://github.com/earendil-works/pi/tree/58bdf0f7f0a31a2866e592a663c3410449fdbebe), and the adapter supports the matching MIT-licensed packages @earendil-works/pi-agent-core and @earendil-works/pi-ai 1.11.0. Install the separate locked optional dependency tree; Node 22.19 or newer is required:
```sh
npm ci --prefix packages/badgr-local/frameworks/pi --ignore-scripts
```
```js
import {createFramework,probeFramework} from './packages/badgr-local/src/enhanced/frameworks.js'
import {runSuite,createOpenAIAdapter,PodmanSandbox} from './packages/badgr-local/src/enhanced/agent.js'
const depsDir='packages/badgr-local/frameworks/pi'
console.log(await probeFramework('pi',{depsDir}))
const framework=await createFramework('pi',{depsDir})
const adapter=createOpenAIAdapter({baseUrl:'http://127.0.0.1:8080/v1',model:'your-local-model'})
const sandbox=new PodmanSandbox()
const result=await runSuite({level:'quick',adapter,sandbox,framework})
```
Compare the exact same cases, seeds and sandbox with the reference loop by omitting framework. Native Pi core orchestrates turns and validates tools; Badgr supplies a custom stream function with the same controlled local model adapter, and registers **only** the synthetic benchmark tools. The normal Pi coding CLI, native filesystem and shell tools, sessions, plugins, account resolution and network providers are not instantiated. Framework packages are trusted installed code, not code downloaded or executed on a model's request. Model-requested code never executes outside the verified sandbox. Pi tool rejection, budget termination and tool responses are instrumented in the same evaluator. Actual Pi core tests use a scripted model transport and the non-executing sandbox double; they verify orchestration and rejected-tool handling, not live model performance. A specific real machine's Pi results must not be claimed until a live model and verified sandbox run succeed. The original Pi numreport multi-file benchmark was reconstructed from preserved behavior checks; run level historical-pi-numreport, distinct from the original historical result.

## Optional native Nanobot runner
Official [Nanobot AgentRunner and ToolRegistry](https://github.com/HKUDS/nanobot/tree/c6bbf0cd560abb2562f5678961de04c7a0317396/nanobot/agent) were inspected at c6bbf0cd. The matching MIT-licensed nanobot-ai 0.5.1 native Python runner is supported through a separate, networkless verified rootless Podman container. Install/create the separate image **only when required**, using an operator-reviewed immutable official Python 3.12-slim base image digest and the exact 109-package binary wheel dependency lock:
```sh
# Use an independently verified official Python image digest, not the literal placeholder.
podman build --build-arg BASE_IMAGE=docker.io/library/python@sha256:<verified-python-3.12-slim-digest> \
  -t localhost/badgr-nanobot:0.5.1 packages/badgr-local/frameworks/nanobot
```
The image is not fetched or built automatically. Installation occurs inside the build container; no repository code or source-build hooks are allowed (binary wheels only). Verify package provenance and update locks deliberately. Base-image digest selection is explicit so a moving tag cannot silently alter the dependency base. The framework container uses the same rootless restrictions as tools, with 512 MiB memory and no network, host volumes, sockets, credentials, conversation files or native provider configuration. It runs the trusted checked-in JSONL worker, checks the exact installed package version, and registers only proxied schemas. Every model request goes through Badgr's existing configured endpoint and budget guard; every model-requested tool must match a pending call exactly and is handled by Badgr's independently verified tool sandbox. Neither agent code nor the native runner can open a network connection to an inference service. No automatic provider retries; follow-up requests remain budgeted. Frameworks can alter transcript formatting and tool rejection/recovery behavior, so preserve framework identity/version in comparisons.

```js
import {createFramework,probeFramework} from './packages/badgr-local/src/enhanced/frameworks.js'
const image='localhost/badgr-nanobot:0.5.1'
console.log(await probeFramework('nanobot',{image}))
const framework=await createFramework('nanobot',{image})
// Pass framework into runSuite with the same model adapter, separate verified tool sandbox and cases.
```
If the image, cgroup limitations or version probe fail, the native framework is unavailable. The native 0.5.1 runner and restricted RPC registry were tested using real installed Nanobot with scripted model/tool doubles in a sanitized temporary test process; this is a framework orchestration test, **not** a live-container or model benchmark. Production Podman RPC, live Nanobot model performance, and cross-hardware framework comparisons remain unverified until actually executed on a suitable machine. Do not substitute the unrestricted Nanobot CLI or host shell. The historical reconstructed Nanobot-style fixtures can also be run through reference/Pi loops without implying native Nanobot measurements.

Optional regression tests (with previously prepared exact trusted dependency trees):
```sh
BADGR_PI_DEPS_DIR=/absolute/path/to/frameworks/pi \
BADGR_NANOBOT_PYTHON=/absolute/path/to/test-venv/bin/python \
npx vitest run tests/enhanced-agent.test.js
```
These optional tests execute trusted framework libraries on scripted synthetic data; tool stubs do not execute arbitrary model-provided code in the test process. Never use the test-only RPC stub for a live benchmark.
