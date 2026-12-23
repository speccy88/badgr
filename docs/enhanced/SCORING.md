# Scoring and recommendation

Treat each measurement as a statement about one model artifact, runtime, benchmark version, context and hardware. An unknown field is not proof of compatibility or zero resource cost. Use task completion as the objective for agent use and speed/TTFT for interactive chat. Keep prompt processing and generation rates distinct.

`statistics.js` offers descriptive statistics, Wilson score intervals, exact paired binary comparisons, Holm adjustment and Pareto filtering. Pareto comparisons include only rows with all required objective values. The tuner ranks only successfully completed comparable measurements and uses held-out prompts to check the selected setting. A higher output token rate alone cannot establish useful agent capability. The dashboard presents throughput and strict counts; `enhance recommend` and the dashboard rank measured workload subsets only when exact case version, seed, fixture digest, budget, framework and hardware profile match. Sort by throughput, accuracy or latency; the ranking returns Pareto and top-two paired comparison diagnostics. Cross-machine mode is explicit in CLI JSON and labels hardware. A single run is not a comparative winner and operator-supplied artifact identity is not a verified checksum. A comprehensive cross-workload calibrated recommendation model is still planned.


```json
{"workload":"coding","sort":"throughput","crossMachine":false,"minCases":3}
```

Pass this private configuration to `enhance recommend --config FILE`. `calibrate --config FILE` accepts either a matched estimate and observation, or a calibration scope and samples, optionally an estimate to predict. Diagnostics explicitly reject mismatched scopes; they never replace the default conservative estimate automatically.
