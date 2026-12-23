# Optimization

Use `enhance tune --config ...` with a local backend and an explicit grid of supported knobs. The tuner bounds the number of candidates, stages, repetitions and total elapsed time. A fixed sample order and seeds make candidate comparisons reproducible. It eliminates weaker candidates progressively, using admissible objectives, and evaluates winners on held-out prompts. Failed candidates remain in the result, not silently retried as successes. Inspect the returned command and mechanism before applying it to a service.

Do not assume that tuning all possible flags is useful or supported. Available launch flags depend on the installed runtime; the adapter introspects help rather than hardcoding acceptance. Do not use a borrowed runtime to change model flags or unload someone else's model. Large contexts and thermal/energy goals need real measurements and calibration, not guessed speed.
