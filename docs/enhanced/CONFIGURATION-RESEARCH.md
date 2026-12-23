# Bounded configuration research

Automation can optionally explore native runtime configurations, not just unique model files. The default is **off** (unchanged baseline behavior).

Enable balanced exploration from Automation settings in the browser or terminal UI, or from the CLI:

```sh
badgr enhance automation-config --research-mode balanced --research-knobs all \
  --max-research-configs 4 --promotion-mode heldout --promotion-cases 8 \
  --promotion-min-strict 0.75 --promotion-min-correct-per-minute 1 \
  --max-job-minutes 15 --interval-hours 0.01 --max-candidates 1 \
  --retention keep-best --ssd-mode off
badgr enhance automation-preview
badgr enhance automation-run --force
```

Enable automation separately with `--enabled true` and, only if desired, verified downloads with `--allow-downloads true`. The watch process is foreground and opt-in (`badgr enhance automation-watch`); interrupt it to stop. No permanent jobs are installed. A short interval increases discovery frequency, not concurrency; errors retain backoff.

* The installed executable's help is checked for the configuration options. Baseline, explicit flash attention, quantized K/V cache and smaller batch/microbatch choices are bounded and deterministic. Choose `all`, `cache`, `flash` or `batch`; a maximum of six configurations is allowed. Unknown runtime versions or missing advertised options do not trigger guessed flags.
* Each configuration is independently screened against model shape, existing fit policy, context, memory cap and relevant cache/batch estimates. The managed scheduler still verifies strict GPU residency, thermal, device memory and process cleanup. Research mode cannot be combined with SSD optimization, and does not enable spill.
* Artifact checksum, runtime/hardware/benchmark scope, binary, engine version, exact launch configuration and fit policy distinguish runs. A prior baseline is reused only when the associated archive actually records the matching baseline configuration; completed identical research runs are skipped. Research does not automatically retry identical failed configurations.
* Managed model files are retained through an unfinished configuration group under delete-after-test or keep-best. Deletion is limited to verified owned artifacts, never preexisting user files. Completed archives are not deleted. Failed/incomplete groups are preserved conservatively rather than risking deletion during retry.
* Quick agent screening is four cases. Optional held-out promotion uses a disjoint subset of the standard suite, requires both configurable quick score and correct tasks/minute thresholds, and only begins with sufficient remaining time. The cycle/job cap can still stop it; incomplete results are not ranked as complete held-out tests. The default eight-case subset is labeled screening, not the entire standard suite.
* Quick ranking prioritizes strict success then correct tasks/minute among matched workloads. Held-out ranking is separate, groups exact case IDs, suite, seed, budget and framework, and only compares fully completed matched subsets. A single measured configuration is not a comparative win. Historical 27-case runs cannot be directly compared with quick four-case or held-out eight-case measurements.
* Inference-only mode has a separate workload identity and no quality claim; held-out promotion requires agent mode.

The configuration planner and dispatch/dedup/retention logic have controlled synthetic regression tests. Actual option support, performance, quality and memory behavior depend on the installed runtime, model and hardware; consult archived physical results rather than inferring gains from the configuration names.

### Interrupted acquisitions and rotating searches

A bounded rotating catalog search retains exact public immutable descriptors for verified Badgr-owned files and interrupted transfers. An older eligible owned artifact or a regular guarded GGUF partial with matching canonical artifact directory, pinned revision and publisher SHA is preferred over a new download, independently of optional hosted advice. Previous incomplete transfer backoff still applies; no completed identity is retried. The downloader rechecks canonical paths, Range response, final checksum, exact size and disk reserve. An abandoned or invalid partial is not executable. Existing user files are never deleted. To accommodate multi-gigabyte downloads over a slower connection, use a cycle budget such as 45 minutes and a separate maximum benchmark job of 15 minutes; the downloader retains its own timeout and safety checks.
