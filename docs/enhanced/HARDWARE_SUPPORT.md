# Hardware support

Hardware detection currently collects CPU architecture/model/core count, RAM and available memory, NVIDIA telemetry, Apple unified memory characteristics, detected Linux graphics hardware, free disk and installed runtime capabilities. Unknown values remain null. AMD/Intel/Vulkan detection is informational until hardware/runtime residency is validated. A 256 GiB unified-memory illustrative profile is included and marked manual; values are hypothetical.

Detected capacity is not guaranteed model fit. Available memory, reserve, runtime architecture capability, weight size, quantization and context all matter. The estimator avoids summing independent GPU memory pools without declared tensor-splitting support. KV cache estimates account for attention shape and separate K/V data types when known; unknown hybrid/recurrent state is not silently estimated as dense. A low/high scenario range is not a measured confidence interval. Compare measured footprints only when scopes match.

See [discovery and compatibility](DISCOVERY-COMPATIBILITY.md) and [runtime adapters](BACKENDS.md). Cross-machine results, device-specific calibration and measured bandwidth remain private. The public code contains no claim of actual performance for future hardware.
