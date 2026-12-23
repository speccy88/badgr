# Context capacity and Taguchi sampling research

These are opt-in **separate** automation research modes. They use immutable
artifacts, owned-runtime launches, the normal fit preflight for the exact
context/cache allocation, the existing live memory and thermal watchdog,
and mandatory verified cleanup. They never opt into VRAM spilling or change
the configured memory ceiling. The existing ordinary automatic ranking is
unchanged. Neither study overrides the current best-model recommendation.

## Configure

Use the existing automation settings screen or CLI settings mechanism:

* Research mode: balanced; Research strategy: Context capacity study.
  Choose starting context tokens, maximum context tokens (default 16384,
  hard cap 32768 in automation), and up to 12 configuration trials.
* Research mode: balanced; Research strategy: Taguchi sampling L9.
  Agent benchmark mode is required, and maximum configurations must be 11
  or greater (9 array rows + independent confirmation and paired default control). Use the same fixed
  context and all existing memory, runtime, duration, download and sandbox
  limits.
* To return to ordinary native launch-configuration research, select
  Balanced cache / batch / flash, or disable research.

CLI setting flags: `--research-mode balanced --research-knobs context
--context-tokens 4096 --max-context-tokens 16384 --max-research-configs 4`,
or `--research-mode balanced --research-knobs taguchi --benchmark-mode agent
--max-research-configs 11`. Use the existing automation configure command
with the private application home; no manual JSON editing is required.

## Context capacity

Try increasing native context sizes using the power-of-two ladder above
the starting context, bounded by trained native model metadata, approved
cap and conservative fit. A launch size alone is **not** evidence of useful
context. The dedicated synthetic long-context retrieval study invokes the
loaded runtime under the same watchdog and verifies actual token accounting
and strict answers, at increasing prompt lengths relative to the window.
Missing tokenizer/usage or incomplete studies remain unverified.

A separate study archive records context size, measured token counts,
reliable prompt threshold, correctness/latency and the lifecycle's memory
evidence. The conservative reliable prompt length is the *minimum measured
tokens in the highest verified consecutive successful bucket*, not the
nominal launch window. Compare matched prompt-length strata and retain
quality, throughput and memory tradeoffs; do not equate a larger window
with better intelligence.

## Taguchi experiment

Run the first three columns of an L9(3^4) orthogonal array, leaving the
fourth unused. Each level appears three times, and each pair of levels
between any two factors appears once. Each cell runs the same synthetic
quick tasks on two matched seeds (42, 100045), with fixed context, launch
configuration, output budget, timeouts, and thinking disabled. Actual
generation requests receive temperature, top-p and top-k.

| Cell | Temperature | Top-p | Top-k |
|---:|---:|---:|---:|
| 1 (baseline) | 0.2 | 0.95 | 20 |
| 2 | 0.2 | 0.8 | 10 |
| 3 | 0.2 | 1 | 40 |
| 4 | 0.1 | 0.95 | 10 |
| 5 | 0.1 | 0.8 | 40 |
| 6 | 0.1 | 1 | 20 |
| 7 | 0.7 | 0.95 | 40 |
| 8 | 0.7 | 0.8 | 20 |
| 9 | 0.7 | 1 | 10 |

Temperature is deliberately nonzero throughout; greedy generation can
make other sampling knobs irrelevant. The result uses strict measured
success, correct tasks per minute and Wilson intervals. Main effects are
computed only for nine completed matched rows. They are marginal averages,
not interaction estimates. Partial/failed runs never masquerade as a full
orthogonal experiment. The study runs across automatic cycles under the
existing per-job and per-cycle deadlines and attempt deduplication.

With all nine exactly matched rows completed, choose the best **marginal
level of each factor**, based on mean strict success first and mean correct
tasks per minute as a tie-break. This predicts the best compromise
combination under the additive main-effect design, potentially outside
the nine observed cells. Confirm the predicted combination on independent
seeds 223344 and 557799. Run one paired default (.2/.95/20) control on identical seeds, unless prediction already equals default. Maximum two extra cells, not another sweep. Archive the
observed best cell, factor means, predicted combination, and independent
confirmation with Wilson quality uncertainty. Compare confirmation to the
observed best descriptively: seeds differ, interactions are not resolved,
and the global continuous optimum is not established. Recommend the prediction only with credible paired improvement (two-sided exact sign test, quality first or matched successful-task latency, and no useful-throughput regression); otherwise retain defaults. Record paired success wins/losses/ties, successful latency comparisons and uncertainty; no improvement claim for missing or mismatched control evidence.

Study records include exact protocol, sampling, context, configuration,
seed, memory ceiling and independent cleanup proof. They are not normal
agent/inference leaderboard rows. The ordinary best-model recommendation
and held-out promotion do not mix these workloads. Optional AI judging/ranking
is not used inside controlled study cells. Exact owned-artifact retention
is conservative: delete-after-test can remove a verified owned artifact
once its final successful cell exhausts all admissible trials; keep-best
cannot determine a global winner from study metrics and leaves them intact.
Do not delete user-imported weights. Review terminal incomplete study
artifacts separately rather than deleting unsafe or ambiguous paths.

A study is not automatically enabled on running machines. Actual model
capacity and best settings require guarded hardware evidence.

### Static fit exclusions and exact managed aliases

A model's complete GGUF header may yield a deterministic estimated footprint
above the operator's current absolute memory ceiling even when the placement
check reports insufficient live headroom first. Such a configuration is
recorded as static **policy nonexecution**, not a measured model failure,
verified physical impossibility, or permanent blacklist. The archived proof
contains the current policy, configured ceiling, estimated total and
uncalibrated scenario range, context and metadata source. The estimate's
lower range may still fit; the current conservative policy nevertheless
denies admission. Raising the cap or changing fit/launch settings requires
a fresh plan; excluded configurations do not create completed or failed
runtime attempts.

Exact owned-model terminal retention may count those policy-excluded rows
only with matching complete metadata, immutable public artifact descriptor
and explicit current cap proof. At least one real guarded completed benchmark
or an explicitly enabled all-failed retention policy with real terminal
cleanup evidence is still required. Transient free-memory/reserve shortage,
unknown/incomplete header, and missing ownership or runtime cleanup proof
remain nonterminal. No placement guard is relaxed.

If a managed downloaded file is rediscovered as a second local model, the
local alias is suppressed only when an exact verified restored public
counterpart points to the same canonical regular file (path, device/inode,
size and modification timestamp). Different copies, symlinks and changed
identity remain untouched. Suppressions are recorded in private cycle
results; this is candidate deduplication, not file deletion.
