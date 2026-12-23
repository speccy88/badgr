# Optional synthetic open-ended quality judge

Badgr's deterministic exact-answer, artifact, hidden-test and sandboxed agent benchmarks remain the authoritative operational success measures. This separate, opt-in supplement evaluates open-ended explanation and evidence fidelity using an OpenAI Responses API rubric. It is **not** a replacement for strict task completion, not an absolute intelligence score, and not an input that can override memory, fit, model installation or cleanup safeguards.

## Frozen benchmark cases and records

`buildOpenEndedCases()` exposes twelve original fictional benchmark cases. Topics include source reconciliation, code-review reasoning, French technical calculations, constrained scheduling, uncertainty, revision authority, decimal rounding, missing requirements, parser design, memory estimates, instruction fidelity, and failure diagnosis. Each case carries an immutable ID, case version, rubric version, exact expected evidence and integer criterion weights. A SHA-256 fixture digest binds the generation instructions, case text, evidence rubric and standardized generation profile. The frozen profile is context 8192, temperature 0.2, top-p 0.95, and a 768-token upper generation request; actual engine configuration must still be recorded and verified separately. No tool calls are enabled.

Generate the answers for known synthetic cases using the configured local inference model adapter:

```js
import {createOpenAIAdapter} from './packages/badgr-local/src/enhanced/agent.js'
import {buildOpenEndedCases, generateSyntheticAnswer,
  judgeSyntheticAnswer, compareSyntheticAnswers}
  from './packages/badgr-local/src/enhanced/ai-eval.js'

// One of the toy fixtures; no user prompt, private document or tool trace.
const example = buildOpenEndedCases().find(c => c.id === 'quality-energy-fr')
const adapterA = createOpenAIAdapter({
  baseUrl: 'http://127.0.0.1:8080/v1', model: 'local-candidate-a'
})
const adapterB = createOpenAIAdapter({
  baseUrl: 'http://127.0.0.1:8081/v1', model: 'local-candidate-b'
})
const a = await generateSyntheticAnswer({caseId: example.id, adapter: adapterA, seed: 42})
const b = await generateSyntheticAnswer({caseId: example.id, adapter: adapterB, seed: 42})

// Explicit opt-in: only these synthetic answers may be sent to OpenAI.
const options = {allowSyntheticUpload: true, judgeModel: process.env.BADGR_AI_JUDGE_MODEL,
  maxOutputTokens: 1800, timeoutMs: 60000}
// Initial calibration when no matched comparator is available:
const single = await judgeSyntheticAnswer(a, options)
// Stronger matched comparison with blinded position-swap check:
const pair = await compareSyntheticAnswers(a, b, options)
```

Use only a judge model confirmed to support the Responses API and strict structured output, ideally a high-quality reasoning model, rather than treating the cheapest or fastest model as an expert judge. Configure the model with `BADGR_AI_JUDGE_MODEL` or explicit `judgeModel`. Credentials are resolved by the shared Responses client, never this evaluator: `BADGR_OPENAI_API_KEY` / `OPENAI_API_KEY`, or `BADGR_OPENAI_KEY_FILE` pointing to an absolute owner-only 0600 file. Do not store keys in command arguments, source, logs, example configs, benchmark results, or Git.

Store generated answer records and judgments privately. Never publish raw model output or traces. An earlier **new-format synthetic** record may be reused against a candidate only if its fixed fixture digest, seed, version and generation profile match exactly. `importSyntheticAnswer` requires explicit `syntheticConfirmed: true` from a trusted operator/process and recomputes the identity hash, but this is an attestation, not proof that arbitrary text is synthetic. Do not use it to import an actual private conversation, proprietary material, or historical task trace. `validateSyntheticComparison` checks compatibility before an API call. Original 27/36/18/120 historical datasets are separate; their metrics, including any prior 26/27 run, cannot be interpreted as rubric scores or compared to a new open-ended result.

## Rubric method

The shared Responses client uses the fixed official endpoint, structured JSON schema, no tools, `store:false`, no automatic retries, and bounded output and time. `store:false` does not override applicable provider retention or processing policies. Candidate IDs and inference engine/speed/memory/cost/quality metrics are not included. Known exact candidate identifiers are removed from answer text when present. The model sees only the frozen synthetic task and rubric, plus anonymous A/B answer text. Style or a self-identification not matching the known identifier could still reveal identity, so anonymity is imperfect.

Every rubric criterion receives one of four findings: `met`, `partial`, `not_met`, or `insufficient`. Positive findings require an exact contiguous quote from the sent candidate text; each quote is checked locally. The evaluator validates schema, expected rubric version, exact criterion IDs, unique labels and complete findings, bounds, and evidence quotes before accepting. Numerical points are calculated locally using weights and 1 / 0.5 / 0 for met / partial / not_met. A finding of insufficient evidence or judge abstention produces no score, not a zero.

A single calibration call evaluates one answer and is labeled **single-rubric**, not a paired comparison. For a stronger comparison, initial anonymous order is reproducibly randomized from the matched seed, content hashes and fixture digest, then reversed. The two independent judge calls must agree on each candidate's discrete criterion verdicts and returned judge model identifier. Any order-sensitive decision, model-version mismatch, malformed response, ungrounded quote, missing configuration, network/authorization error, incomplete response or cancellation is explicitly **unscored**. Valid paired scores map back to left/right answer hashes. No judge-selected winner directly determines the score; the preference is computed from the locally weighted rubric score difference. A tie is valid. Never silently retry or fill an unscored result with throughput or historical performance.

The judgment includes the case and rubric versions, digest, answer hashes (not complete answers), requested and reported judge model identifiers, bounded criterion findings, order metadata, per-call token usage when supplied, timing and limitations. Hosted model IDs can be aliases; a model identifier is not proof of an immutable serving snapshot. Exactly matched IDs are required between passes, but this does not eliminate backend variation. Missing usage is unknown, not zero.

## Privacy and cost boundaries

- Frozen original synthetic cases only. The evaluator cannot accept arbitrary prompts or load files, model traces, source repositories, user histories, or secrets. It requires explicit synthetic upload opt-in for every invocation.
- Conservative deny-only privacy filter rejects candidate strings containing recognizable credential patterns, email/phone/IP addresses, URLs, and private absolute paths. This is not a complete sensitive-data detector; ensure the fixture, input and output are genuinely synthetic. When in doubt, do not upload.
- Candidate text is quoted as data in the judge's untrusted-data prompt. The Responses call has no tools, so any candidate-injected instructions cannot operate the host. The evaluator verifies structure and evidence; a judge can still be fooled semantically.
- A single judge request is bounded to 512–3000 output tokens and 1–120 seconds (default 1800 / 60s), with one single-rubric call or at most two reversed-order paired calls. Input size and response size are additionally bounded by the shared client. Configure a caller-level cost/request cap for longer automated research loops. No automatic API request is made merely by importing this module or listing a fixture.
- Keep the returned structured evidence and answer records in the private benchmark archive. Do not put them or confidential machine/proprietary data in public Git, logs, or dashboards.
- Do not treat the rubric as measured human preference or a validated general quality metric. The carefully enumerated evidence and order swap reduce some judge biases but cannot prove calibration against human judgments. Preserve deterministic results as a separate primary metric. Comparing different cases, seeds, versions, generation profiles, or judge configurations is not a matched pair.

## Tests

```sh
node --test packages/badgr-local/tests/enhanced-node/ai-eval.node-test.js
```

Tests use an injected scripted judge; no API key, network request, or paid inference is needed. Live judge tests must be separate, explicitly synthetic, and reported as such. A valid live API response verifies transport and structured scoring, not the judge's universal accuracy.

### Scheduled research opt-in

```sh
badgr enhance automation-config --ai-judge true --ai-judge-model gpt-6.3-astra --ai-judge-cases 1
```

This is independent of the catalog adviser and off by default. It explicitly authorizes upload of only the fixed fictional benchmark prompt and locally generated synthetic answer, subject to the privacy gate. An agent benchmark must pass the quick screening thresholds; deterministic held-out promotion is prioritized. One or two separate fixed synthetic cases are attempted only when at least 85 seconds remain in the guarded job. Local generation has a 45-second request cap, hosted rubric scoring 20 seconds and 900 output tokens. The same local runtime and independent memory watchdog remain active. The private archive records a separate supplementary rubric verdict, digest, usage and actual runtime context; it does not preserve raw answers or evaluator quotes. The single-rubric score is neither a benchmark success nor a paired preference. Judge or generation failure is unscored and does not invalidate completed deterministic tasks unless physical watchdog safety fails. Do not treat an absent score as zero or use a judge claim to override measured strict success.
