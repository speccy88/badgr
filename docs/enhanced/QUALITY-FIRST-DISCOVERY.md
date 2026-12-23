# Quality-first discovery ranking experiment (v3)

The ordinary discovery pipeline still enforces exact artifact identity,
verified fit, watchdog, download limits, acquisition ordering, backoff,
configuration planning and deduplication. This experiment changes only
ranking of eligible candidates for agent-quality benchmarks. Inference-only
ranking keeps its capacity-oriented coefficients. No model is forced,
excluded permanently, or awarded quality credit from metadata.

## Motivation and model

Near-capacity preference can spend many trials on extreme low-bit artifacts,
even when their generated tokens are fast but agent tasks fail. Parameters,
quantization, declared tool/reasoning/chat-template capabilities and model
labels are **uncertain public metadata**, not measured capability scores.
The quality-first ranking reduces relative capacity weight, penalizes
extreme low precision (including ternary as a rough 1.6-bit label), gives
declared assistant-relevant metadata more influence, and includes bounded
artifact acquisition cost, freshness and family diversity. Catalog creation
time is preferred over modification time; it represents upload freshness,
not necessarily upstream release. Unknown values remain uncertain.

One immutable SHA contributes at most one quality observation to a cohort:
completed matched synthetic four-case agent runs with guarded cleanup,
no memory breach and archive evidence only. Multiple configurations are
correlated and averaged, not counted as independent artifacts. Conflicting
family/precision labels are not trusted. Priors are shrunk toward neutral
with three pseudo-observations; family and quantization bands are separate
bounded heuristics, not predictions of actual task scores. Held-out quality
is kept separate; its small influence is only enabled when at least two
artifacts share one uniquely supported exact held-out protocol. No numerical
comparison between different held-out workloads or public evaluation scales
is inferred.

An eligible candidate family already represented in a shortlist may yield a
slot to a different family within a narrow score window and next eight rows,
only with identical acquisition priority and no backoff. Owned/partial
acquisition priority remains unchanged. Exact SHA aliases still deduplicate.

## Hosted advisers

Existing optional Sol and Astra integrations are reused, not replaced.
Sol receives bounded numeric/categorical priors, uncertainty, role,
catalog age, and cost hints through the existing strict structured schema.
No new model-card content, private paths, prompts, traces or keys enter
requests. The existing public evaluation fields remain claims rather than
matched evidence. Astra and Sol exclude unguarded completed local observations
from feedback. Their validated outputs remain advisory ordering only,
with all admission and runtime safeguards unchanged.

## Synthetic regression evidence

A deterministic test supplies two eligible artifacts and independently defined
toy prior outcomes: 32B IQ2 with zero strict quality and 7B Q4 with 0.75 strict
quality. The former's capacity-based v2 formula wins; v3 selects the latter
while keeping the IQ2 eligible. Repeated configurations of a single SHA do
not increase confidence. Other tests cover invalid guard evidence, mismatched
scope, held-out protocol separation, near-tied family diversity and retained
ownership priority. This is synthetic behavior validation, not a prediction
of the relative real-world abilities of any model. Physical matched quality,
time and memory evidence remains the deciding factor.
