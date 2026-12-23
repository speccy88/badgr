# Hardware simulator and chart export

Open the enhance dashboard Hardware simulator tab after discovering a catalog. Pick any recorded catalog and filter by actual model identifier or an available quantization. The simulator compares two editable hypothetical configurations, including discrete accelerator count, per-device VRAM capacity/assumed availability, system RAM capacity/assumed availability, runtime family, context length, K/V cache type, optional bandwidth, optional assumed hybrid offload and tensor splitting. The presets are generic starting assumptions, not real product specifications or machine profiles. Actual installed hardware is detected dynamically in the Overview and ordinary Compatibility ladder.

The same estimator is used for catalog variants. It keeps architecture-aware memory sizing distinct from runtime compatibility, which is unverified in hypothetical profiles. It does not synthesize missing quantizations, treat the size of an unknown variant as zero, fabricate GPU bandwidth, or combine discrete and unified capacity. Estimated speed appears only as a theoretical memory-bandwidth upper bound when explicitly supplied and compatible with the estimator; it is never a measured generation speed.

The economic panel accepts operator-entered CAD purchase price, CAD/kWh, assumed system draw (W), annual workload hours and assumed generation throughput. Annual electricity = kW × hours × CAD/kWh; generation-only cost per million generated tokens = kW × (1e6 / assumed tok/s / 3600) × CAD/kWh. Missing inputs produce unavailable values. Costs exclude idle energy, prompt processing, taxes, resale and other charges. Purchase CAD per assumed tok/s is a simple capital-intensity ratio, not a payback prediction.

The simulator is read-only in the web interface. To persist a hypothetical comparison in the private local SQLite store, copy the example JSON, replace the catalog ID and run:

    node packages/badgr-local/bin/badgr-local.js enhance simulate --config ./simulator.json

Matched workload ranking charts preserve the exact benchmark case, settings, framework and hardware grouping. Charts use actual strict-success and throughput values only; estimated placement charts are labeled separately. The browser converts the original SVG shapes/text into a local PNG without an external renderer, network or image-generation dependency. Review private model names/configuration details before sharing. Original upstream share images and SVG reporting remain unchanged.
