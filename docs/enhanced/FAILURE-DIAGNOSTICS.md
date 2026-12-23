# Descriptive benchmark failure diagnostics

Strict benchmark quality, correctness, timing, denominator, and useful
correct-task throughput are unchanged. Diagnostics do not rescue a failed
answer or attribute a cause to weights, tokenizer, chat template, quantization,
runtime, or sampling. Fast repetitive output remains a failed quality task.

The local task evaluator records bounded categorical evidence:

- exact delimiter omission or a Markdown JSON wrapper only when removing the
  specific wrapper/delimiter error recovers exactly the validator's expected
  value; still a strict failure
- other incorrect final output, missing required tool invocation, invoked but
  unsuccessful required tool, invalid tool arguments, actual finish reason,
  timeout or protocol/budget failure
- exact contiguous periodic repetitive output, including Unicode, when a
  bounded sample includes at least 32 code points with a period ≤16 code
  points spanning at least 75% of the sampled output. This is a conservative
  pattern detector, not a language- or token-level classifier. It may also
  flag intentional repetition; a passing task is not flagged.

The aggregate stores counts, finish reasons and bounded numeric repetition
evidence, not extra raw traces. Existing scores and private trace archives are
unchanged. Infrastructure/cancelled/disabled cases are marked not scored.

For two or more observed repetitive failed cases, the discovery candidate may
carry an advisory hint to consider a different exact configuration **only
when the existing research planner has already found that different
configuration eligible** for the same artifact and scope. It does not reorder
the discovery queue, force a model, automatically install engines, override
preflight, repeat failed configurations or change memory limits. Actual new
matched performance and quality evidence are needed before recommending a
different profile. The cause remains unverified.
