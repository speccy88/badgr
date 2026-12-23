# Roadmap and unresolved acceptance criteria

The fork is an operational local benchmarking foundation, not a declaration that every requested feature is finished. Priorities after the current milestone:

1. Cross-machine integrated validation on CUDA and Metal/MLX; matched artifacts/revisions, pp512/tg128, warm/cold metrics, calibration and independently audited raw results.
2. Validate verified rootless isolation on real machines and run matched agent trials on multiple models; report disabled cases and compare agent frameworks only when their outputs/tools are genuinely isolated and validated.
3. Extend measured energy, thermal behavior, bandwidth and memory pressure, multi-GPU, ROCm/Vulkan/Intel and Windows support; refine architecture estimation (hybrid/recurrent, MoE, measurement scope).
4. Full policy-bounded workflow for approved immutable checksum-verified downloads, automatic promotion and tuning, job pause/resume/cancellation, resource telemetry. Current planner produces a review queue; opt-in local CLI runs bounded immutable single-GGUF jobs after resource/isolation checks and can promote qualifying quick tests to a held-out standard subset. Explicit model download is separate; unattended automatic acquisition and daily OS schedules are not enabled.
5. Expand evidence-only workload subset rankings and matched statistical confidence, richer interactive charts and profiles beyond the current generic simulator and browser PNG chart export, calibrated speed estimates.
6. Expand the currently implemented authenticated result-only private coordinator into policy-bounded distributed worker scheduling; no remote shell. Actual multi-host private TLS sync remains to be validated.
7. Test all CI platforms and clean machine installs. Retain comparison with legacy Badgr and preserve source and licensing.
