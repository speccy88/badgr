# Scoring and recommendation

Treat each measurement as a statement about one model artifact, runtime, benchmark version, context and hardware. An unknown field is not proof of compatibility or zero resource cost. Use task completion as the objective for agent use and speed/TTFT for interactive chat. Keep prompt processing and generation rates distinct.

`statistics.js` offers descriptive statistics, Wilson score intervals, exact paired binary comparisons, Holm adjustment and Pareto filtering. Pareto comparisons include only rows with all required objective values. The tuner ranks only successfully completed comparable measurements and uses held-out prompts to check the selected setting. A higher output token rate alone cannot establish useful agent capability. The dashboard presents throughput and strict counts; an automatic workload-specific, calibrated full recommendation engine is still planned.
