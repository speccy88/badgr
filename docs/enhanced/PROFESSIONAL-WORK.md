# Optional extended professional work tier

This is **professional-work-v1**, a separate fictional-data screen. It does not change the 27-case `domain-scorecard-v1`, Quick, Standard, historical or Taguchi protocols. Neither the source tasks nor our scores are official results from Vals AI, Terminal-Bench, Artificial Analysis, BenchLM, Hermes Bench or GDPval.

## Methodology and inspiration

These sources informed design choices, not task copying or numerical score conversion:

* [Vals AI methodology](https://www.vals.ai/methodology): distinguish work domains and task evidence rather than aggregating all competence into one general-purpose number. Our original tasks include code maintenance and accounting.
* [Terminal-Bench project](https://github.com/harbor-framework/terminal-bench): evaluate an actual task in a constrained environment, using independent artifact/state verification rather than accepting a confident final answer. Badgr uses its own resource-bounded isolated tool protocol; this is not a Terminal-Bench harness or score.
* [Artificial Analysis intelligence benchmarking methodology](https://artificialanalysis.ai/methodology/intelligence-benchmarking): distinguish knowledge work, coding, science and general reasoning, and disclose distinct evaluation protocols. Badgr uses small local task samples and reports actual denominators, not their Intelligence Index.
* [BenchLM methodology](https://benchlm.ai/methodology): coverage across agentic, coding, reasoning, knowledge, multilingual, instruction-following and multimodal capabilities motivates explicit capability unavailable indicators; rankings from different coverage or harnesses must not be treated as equivalent.
* [OpenAI GDPval](https://openai.com/index/gdpval/): professional outputs should be measurable in the context of a task rather than judging only chat fluency. Badgr uses fictional artefacts and deterministic checks, not GDPval's occupational dataset or human-comparison weighting.
* Hermes-style agent work inspired checking persisted workspace state, tool sequence and earlier dialogue constraints. The benchmark does not claim native Hermes Bench equivalence, persistent cross-session memory, skill interoperability, visual grading, or a verified multimodal runner.

Sources checked December 23, 2026. No private/proprietary task texts or user records were copied; all 24 missions are original synthetic fixtures.

## Coverage

Each domain has three task families, fixed seed 6317 and round-robin order. A cap of 8 or 16 measures one/two families per domain, not the full three.

| Domain | Tasks |
|---|---|
| Data analytics | CSV join + aggregation; group rates; simple trend forecast |
| Spreadsheet/tabular | relative row formula; shared absolute cell reference; summary formulas in CSV |
| Accounting | unbalanced journal entries; tax rounding on fictional subtotal; transaction reconciliation |
| Agent prior-turn/state | preserve source and remembered output schema; remember task exclusions; remember earlier constraints and use actual tool results |
| Reasoning/instruction | resource scheduling; elementary SI-unit knowledge; format and exception constraints |
| French/English | bilingual revision reconciliation; French quantitative instruction; English prompt requiring French output codes |
| Code maintenance | backward-compatible new function; schema migration and immutability; regression repair for falsy values |
| Document synthesis | authoritative revision selection; action-item extraction; closed-record aggregation |

This does not prove comprehensive knowledge, Excel expertise, visual quality, professional certification, or real-world reliability. CSV formulas are checked as exact textual artifacts; no XLSX engine, macro, spreadsheet renderer, or formula recalculation is required or tested. Agent memory is an explicit bounded earlier user/assistant transcript supplied to a model in the same mission plus subsequent tool and workspace state. It does not measure external vector memory or durable user-specific recall. All inputs are synthetic, including accounting and scheduling. No actual connector, inbox, external website, private data, or professional financial transaction is used. Multimodal, native XLSX, durable memory and live web are explicitly **not measured**, not counted as wrong answers.

## Enable

Default off. Select Domain quality scorecard = After strong quick results, Domain study tier = Extended professional work, Professional case cap = 8/16/24, and a sufficient time cap. Alternatively apply the CLI automation preferences:
```
--domain-study true --domain-tier professional --professional-cases 8 --domain-minutes 15
```
To run the complete 24-case tier select cap 24 and allow a suitably larger bounded duration. To revert to the original general domain screen use `--domain-tier screen --domain-cases 27`. Both tiers use the same time cap: choose one, rather than silently running both. The schedule profile form is `domainStudy: {enabled:true,tier:"professional",maxCases:24,maxDurationMs:1800000}`. An existing completed baseline is not automatically replayed on preference changes.

The scheduler only promotes a strong Quick result after any requested held-out evaluation, requires remaining time (30s per requested case plus 15s cleanup reserve), uses the earlier of the selected cap and actual remaining job/cycle budget, and remains subject to the existing independent memory/resource watchdog. Default task output budget is at least 768 tokens for code and artifacts. Partial or unavailable results are archived separately and do not overwrite valid Quick/held-out results. Actual safety breach or cleanup failure still invalidates the lifecycle.

## Evidence and metrics

The reference harness runs all executable agent tasks only with a verified rootless, networkless, resource-limited sandbox. All source reads and required successful tool calls are checked; prior-turn tasks require both exact transcript provenance and successful tools in specified order. Artifact state is graded separately, including preserved input; hidden Python tests execute in a fresh disposable sandbox using varied inputs. Direct tasks use exact structured or textual answers. The model cannot access the expected validators in its workspace; public synthetic fixtures are not contamination-proof, and hidden tests are not an adversarial security proof.

A row records expected=3, requested=1–3, actual measured, strict successes, sum of elapsed seconds, strict success rate and correct tasks/min. Real model failures, timeouts and budget exhaustion count against success; infrastructure failure, cancellation, missing sandbox or unverified result provenance do not. When no observation is measured, metrics are null, not zero. Only a fully measured 3-case row has a comparison fingerprint and may be compared with the identical fingerprint and compatible physical configuration. It includes exact original fixtures and prior-turn messages, effective budgets, seed, adapter, framework and verified sandbox evidence. Distinct protocols never share rankings. This tier is archived as `professionalScorecard` independently of `domainScorecard`. Public export should only enable this schema after it verifies the separate protocol and provenance; existing v1-only consumers must not coerce it into the original screen.

Tests use toy protocol fixtures and deterministic test doubles, not actual model performance. Real supported hardware results require a completed guarded run.
