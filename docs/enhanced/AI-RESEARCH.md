# Optional AI research adviser

The local benchmark runner remains the final authority on fit, download,
scheduler, hardware safety, executable choice, and measured benchmark results.
The optional adviser asks the official OpenAI Responses API for a research
ranking of already-admitted public Hugging Face artifacts. It does not download,
run, configure, install, score, or promote models itself.

## Credentials and settings

Set the adviser model via the optional settings integration (or
`BADGR_OPENAI_RESEARCH_MODEL`); the default is `gpt-6.2-sol`. Choose a model
available to your OpenAI project that supports Responses structured outputs.
Explicitly enable AI research in the caller. Disabled advice needs no credential.

For unattended use, arrange for your own secrets manager or service credential
mechanism to create a restricted **absolute, regular 0600 file owned by the
service account**. Point `BADGR_OPENAI_KEY_FILE` to it. The adviser opens it
only for a request, rejects symlinks, insecure modes, wrong ownership and invalid
contents. A configured but unusable file fails closed rather than falling
through to other secrets. Keep the file outside any model/sandbox mount, local
project checkout, artifact archive or shared directory. Neither the file path
nor its contents should be logged.

As a conventional alternative, `BADGR_OPENAI_API_KEY` and then
`OPENAI_API_KEY` are accepted from the process environment. Prefer the key
file, and **ensure inference subprocesses and benchmark sandboxes do not inherit
API keys or keyfile paths**. Never paste credentials in settings, command-line
arguments, Git, README, benchmark reports or model prompts.

## Decision boundaries

A request is stateless (`store:false`), bounded to 16 eligible public pinned
artifacts, at most 32 explicitly matched synthetic summaries, and one OpenAI API
request per ranking invocation. The shortlist takes one representative per single
declared base-model/repository first, skips exact SHA aliases, then offers other
quantizations round-robin. It uses strict structured output and no tools.
Local input limits (48 KiB serialized), bounded output token requests, timeout
and a 64 KiB maximum response apply. The caller should enable the adviser only
for discovery decisions where the cost and delay are justified, and enforce any
per-day budget separately. No automatic retries occur.

The provider sees public artifact names, numeric model and fit metadata and
allowlisted synthetic measurements. The adviser prioritizes successful local
agent tasks and useful-task throughput over model size; capacity indicates
feasibility, not quality. Structured public model-index and evalResults hints
carry source repository, immutable revision, known benchmark, raw reported score
and available recognized protocol fields. Direct hints must match the exact
candidate repo and revision; declared-base hints retain their separately pinned
base revision. None are matched local results, verified scores for the quantized
artifact or hard admission criteria. Missing declarations remain unknown.

Automation may use at most four parallel, credential-free fixed-origin Hugging
Face expansion requests for distinct shortlist repositories missing direct
evidence: exact pinned candidate revisions, 2.5 seconds and 256 KiB each, no
retries, redirects or external source links. Failure leaves metadata unknown.
Repo names are untrusted data, and no
model-card text, raw prompts, local paths, logs or arbitrary descriptions are
included. The response uses opaque shortlist tokens, a small enumerated reason
and an action suggestion. Unknown IDs, duplication, arbitrary fields, tool
calls, partial responses and invalid JSON are rejected. Selected candidates are
prioritized in existing eligible public slots only; local, installed, acquired (including resumable), backoff or ineligible slots
remain unchanged. All unselected eligible candidates remain in deterministic
order. No unrestricted text is stored from the adviser.

Record only the structured `decision` object in the private research archive:
the actual returned model ID, token counts where available, fixed outcome code,
and chosen candidate IDs with enumerated reason/action. This is a hypothesis
about where to spend research time, not evidence of model quality. Never
represent AI advice as a benchmark measurement. Validate/promote only after
comparable local measured results and clean watchdog-controlled teardown.
No API usage, failure, refusal, or budget restriction should prevent the
deterministic research workflow from continuing. Cost is not estimated without
a verified model-specific current price.

## Integration contract

```js
import {rankResearchCandidates} from './ai-research.js';

const {candidates, decision} = await rankResearchCandidates({
  candidates: guardedAndDeduplicatedCandidates,
  observations: matchedSyntheticSummaries,
  strategy: 'maximum-capacity',
  enabled: true,
  timeoutMs: 30_000,
  signal
});
// Archive decision privately, then obey the existing admission and watchdog
// limits before dispatch. Use the ordering, not the action enum, for dispatch.
```

Observation fields: `synthetic: true`, `matched: true` (caller must verify
both), optional public `repo`, `generationTokensPerSecond`,
`strictSuccessRate` (0–1), `correctTasksPerMinute`, `peakMemoryRatio`,
`completed`. No observation prompts, completions or private files are sent.
No candidates are modified or created.

Consult the provider's current official API documentation:
[Structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
and [Responses API](https://platform.openai.com/docs/api-reference/responses).

## Test

```sh
node --test packages/badgr-local/tests/enhanced-node/ai-research.node-test.js
```

Mock-based tests verify ranking, secret and metadata filter boundaries, strict
output rejection, cancellation/timeouts, absence of retries, keyfile
permissions and symlink rejection. They do not spend API credits.

## Enable the bounded adviser in automation

The default remains local deterministic discovery and selection. Explicitly enable the optional adviser:

```sh
badgr enhance automation-config --ai-research true --ai-model gpt-6.2-sol --ai-daily-call-limit 48
```

Equivalent preferences are available in the Automation web and terminal interfaces. The key is read only by the parent process from a protected keyfile or supported environment variable, not from preferences. Enhanced child runtimes, probes and sandbox subprocesses receive an environment with the hosted API credential and keyfile path removed; this is not a security boundary against arbitrary untrusted native software installed by the operator.

The adviser is called at most once per non-manual actual cycle, only when at least two eligible public immutable artifacts remain after fit/dedup/backoff. It receives bounded metadata and matched synthetic numeric measurements from currently public catalog artifacts, never local names, files, prompts, outputs or credentials. OpenAI calls use a 15-second bound and a maximum 768 output tokens, in addition to the parallel public metadata probe window above. The UTC daily limit defaults to 48 authorized attempts; set 0 explicitly for no daily limit. A reservation is persisted before I/O. Failed requests fall back to deterministic ordering, without retries. Dry runs, manual model selection and disabled automation do not call the adviser. The archived advisory model, reason and token usage describe a suggestion, never a benchmark result or authority to bypass memory admission, native config, download, sandbox, or watchdog checks.
