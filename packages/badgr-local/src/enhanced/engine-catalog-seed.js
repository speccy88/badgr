// Reviewed public metadata, not executable configuration or runtime admission.
// Snapshot 2026-12-25. All source claims are declarative and version-scoped.
const catalog = {
  "schemaVersion": 1,
  "engines": [
    {
      "id": "llama.cpp",
      "aliases": [],
      "displayName": "llama.cpp",
      "repository": "ggml-org/llama.cpp",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [
        "llama-server",
        "llama-bench",
        "llama"
      ],
      "packages": [],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda",
          "metal",
          "rocm",
          "vulkan",
          "sycl",
          "openvino"
        ],
        "formats": [
          "gguf"
        ],
        "optimizations": [
          "quantization",
          "speculative-decoding",
          "ngram-cache",
          "kv-cache",
          "multimodal"
        ]
      },
      "upstream": {
        "revision": "237d04487aef89b40e1b564bda5843308ac71b48",
        "commitDate": "2026-12-25T00:07:04Z",
        "defaultBranch": "master",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v1.2.0",
          "url": "https://github.com/ggml-org/llama.cpp/releases/tag/v1.2.0",
          "publishedAt": "2026-12-16T10:52:54Z"
        }
      },
      "sources": [
        {
          "url": "https://github.com/ggml-org/llama.cpp/blob/237d04487aef89b40e1b564bda5843308ac71b48/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ggml-org/llama.cpp/blob/237d04487aef89b40e1b564bda5843308ac71b48/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ggml-org/llama.cpp/blob/237d04487aef89b40e1b564bda5843308ac71b48/docs/build.md",
          "claim": "Build-specific CPU and accelerator lanes; exact compiled backend differs.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ggml-org/llama.cpp/blob/237d04487aef89b40e1b564bda5843308ac71b48/tools/server/README.md",
          "claim": "Native server options, OpenAI-compatible endpoints and GGUF loading.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ggml-org/llama.cpp/releases/tag/v1.2.0",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://api.github.com/repos/ggml-org/llama.cpp/releases/latest",
          "claim": "Release publication timestamp observed in GitHub API metadata.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Native C/C++ engine. Current Badgr owned adapter only; build-specific backend/ISA and strict residency evidence required. No automatic disk cache spill."
    },
    {
      "id": "ik-llama.cpp",
      "aliases": [
        "ik_llama.cpp"
      ],
      "displayName": "ik_llama.cpp",
      "repository": "ikawrakow/ik_llama.cpp",
      "category": "fork",
      "independence": "derived",
      "underlyingEngines": [
        "llama.cpp"
      ],
      "status": "documented",
      "executables": [
        "ik-llama-server",
        "llama-server"
      ],
      "packages": [],
      "declared": {
        "platforms": [
          "linux"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda"
        ],
        "formats": [
          "gguf"
        ],
        "optimizations": [
          "iqk-quantization",
          "speculative-decoding",
          "mtp",
          "dflash",
          "multi-gpu"
        ]
      },
      "upstream": {
        "revision": "0a394f92f9a8c0d73fad6e900faef6ead4791131",
        "commitDate": "2026-12-24T17:47:57Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "no-latest-tag-resolved",
          "tag": null,
          "url": "https://github.com/ikawrakow/ik_llama.cpp/releases",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/ikawrakow/ik_llama.cpp/blob/0a394f92f9a8c0d73fad6e900faef6ead4791131/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ikawrakow/ik_llama.cpp/blob/0a394f92f9a8c0d73fad6e900faef6ead4791131/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ikawrakow/ik_llama.cpp/releases",
          "claim": "Latest release lookup did not resolve to a stable tagged release; not evidence that no versions exist.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Fork with distinct quant kernels, not a second independent lineage. Maintainers support AVX2+ or ARM NEON CPU and CUDA Turing+; AVX-only x86 and other backends are not maintained. GPU host initialization still unverified."
    },
    {
      "id": "koboldcpp",
      "aliases": [],
      "displayName": "KoboldCpp",
      "repository": "LostRuins/koboldcpp",
      "category": "wrapper",
      "independence": "derived",
      "underlyingEngines": [
        "llama.cpp"
      ],
      "status": "documented",
      "executables": [
        "koboldcpp",
        "koboldcpp-linux-x64",
        "koboldcpp-oldpc"
      ],
      "packages": [],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda",
          "vulkan",
          "metal"
        ],
        "formats": [
          "gguf"
        ],
        "optimizations": [
          "quantization",
          "multimodal"
        ]
      },
      "upstream": {
        "revision": "e44117d70a35033d38ba231ba7930f167ead5358",
        "commitDate": "2026-12-23T10:10:01Z",
        "defaultBranch": "concedo",
        "archived": false,
        "license": "AGPL-3.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v1.127.1",
          "url": "https://github.com/LostRuins/koboldcpp/releases/tag/v1.127.1",
          "publishedAt": "2026-12-21T09:54:21Z"
        }
      },
      "sources": [
        {
          "url": "https://github.com/LostRuins/koboldcpp/blob/e44117d70a35033d38ba231ba7930f167ead5358/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/LostRuins/koboldcpp/blob/e44117d70a35033d38ba231ba7930f167ead5358/LICENSE.md",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/LostRuins/koboldcpp/releases/tag/v1.127.1",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://api.github.com/repos/LostRuins/koboldcpp/releases/latest",
          "claim": "Release publication timestamp observed in GitHub API metadata.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "llama.cpp-derived packaged runtime with UI/API. Old-PC binaries are distinct versions, not proof of AVX-only GPU behavior. AGPL obligations need review before redistribution."
    },
    {
      "id": "exllamav3",
      "aliases": [],
      "displayName": "ExLlamaV3",
      "repository": "turboderp-org/exllamav3",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [
        "exllamav3"
      ],
      "declared": {
        "platforms": [
          "linux",
          "win32"
        ],
        "architectures": [
          "x64"
        ],
        "backends": [
          "cuda",
          "rocm"
        ],
        "formats": [
          "exl3"
        ],
        "optimizations": [
          "quantization",
          "kv-quantization",
          "cpu-offload",
          "multi-gpu"
        ]
      },
      "upstream": {
        "revision": "4a6d9e2255f475bad2dee41a3e07c7e6783f3733",
        "commitDate": "2026-12-19T23:19:17Z",
        "defaultBranch": "master",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v1.7.5",
          "url": "https://github.com/turboderp-org/exllamav3/releases/tag/v1.7.5",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/turboderp-org/exllamav3/blob/4a6d9e2255f475bad2dee41a3e07c7e6783f3733/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/turboderp-org/exllamav3/blob/4a6d9e2255f475bad2dee41a3e07c7e6783f3733/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/turboderp-org/exllamav3/releases/tag/v1.7.5",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Turing SM75+ CUDA 12.4+; AMD RDNA gfx10+ ROCm 10 (wave32, not CDNA). PyTorch build/CPU ISA, exact EXL3 weights and full-device residency still unverified. CPU offload not authorized by strict discrete guard."
    },
    {
      "id": "mistral.rs",
      "aliases": [
        "mistralrs"
      ],
      "displayName": "mistral.rs",
      "repository": "EricLBuehler/mistral.rs",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [
        "candle"
      ],
      "status": "documented",
      "executables": [
        "mistralrs"
      ],
      "packages": [
        "mistralrs"
      ],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda",
          "metal"
        ],
        "formats": [
          "gguf",
          "safetensors",
          "uqff",
          "gptq",
          "awq"
        ],
        "optimizations": [
          "isq",
          "paged-attention",
          "prefix-cache",
          "multimodal",
          "multi-gpu"
        ]
      },
      "upstream": {
        "revision": "3de766de0d2742f8362eef532d76f2be354bf9aa",
        "commitDate": "2026-12-04T02:31:38Z",
        "defaultBranch": "master",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.9.5",
          "url": "https://github.com/EricLBuehler/mistral.rs/releases/tag/v0.9.5",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/EricLBuehler/mistral.rs/blob/3de766de0d2742f8362eef532d76f2be354bf9aa/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/EricLBuehler/mistral.rs/blob/3de766de0d2742f8362eef532d76f2be354bf9aa/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/EricLBuehler/mistral.rs/releases/tag/v0.9.5",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://docs.mistralrs.dev/reference/hardware-support/",
          "claim": "Official current CUDA prebuilt Turing/SM75 exclusion; Apple arm64 Metal package.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://docs.mistralrs.dev/reference/python/",
          "claim": "Platform and CUDA wheel ABI selection.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://docs.mistralrs.dev/guides/perf/paged-attention/",
          "claim": "Paged memory allocation behavior; default pool is not a strict Badgr cap.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Independent Rust serving runtime using Candle components. Current official CUDA prebuilts exclude Turing SM75; don't infer source build support. macOS arm64 Metal wheels documented; exact build/model, memory pool and tool evidence required."
    },
    {
      "id": "mlc-llm",
      "aliases": [
        "mlc"
      ],
      "displayName": "MLC LLM",
      "repository": "mlc-ai/mlc-llm",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [
        "mlc_llm"
      ],
      "packages": [
        "mlc-llm"
      ],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32",
          "android",
          "ios"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cuda",
          "rocm",
          "vulkan",
          "metal",
          "opencl",
          "cpu"
        ],
        "formats": [
          "mlc"
        ],
        "optimizations": [
          "model-compilation",
          "quantization"
        ]
      },
      "upstream": {
        "revision": "f84d991c7da97a210af740e670f451b01662f5e1",
        "commitDate": "2026-12-12T07:49:31Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "no-latest-tag-resolved",
          "tag": null,
          "url": "https://github.com/mlc-ai/mlc-llm/releases",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/mlc-ai/mlc-llm/blob/f84d991c7da97a210af740e670f451b01662f5e1/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/mlc-ai/mlc-llm/blob/f84d991c7da97a210af740e670f451b01662f5e1/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/mlc-ai/mlc-llm/blob/f84d991c7da97a210af740e670f451b01662f5e1/docs/install/mlc_llm.rst",
          "claim": "Compiler/runtime build and platform-specific wheel requirements.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/mlc-ai/mlc-llm/releases",
          "claim": "Latest release lookup did not resolve to a stable tagged release; not evidence that no versions exist.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "TVM-compiled model/runtime deployment; not GGUF interoperability. Match compiled artifact, target GPU and runtime ABI; compiler/build and device-memory bounds unverified."
    },
    {
      "id": "bitnet.cpp",
      "aliases": [
        "bitnet"
      ],
      "displayName": "BitNet",
      "repository": "microsoft/BitNet",
      "category": "fork",
      "independence": "derived",
      "underlyingEngines": [
        "llama.cpp"
      ],
      "status": "documented",
      "executables": [],
      "packages": [],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda"
        ],
        "formats": [
          "bitnet-gguf"
        ],
        "optimizations": [
          "ternary-quantization"
        ]
      },
      "upstream": {
        "revision": "0b341e582afbf9e1011f24744b554c96a3477eb5",
        "commitDate": "2026-07-27T05:52:05Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "no-latest-tag-resolved",
          "tag": null,
          "url": "https://github.com/microsoft/BitNet/releases",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/microsoft/BitNet/blob/0b341e582afbf9e1011f24744b554c96a3477eb5/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/microsoft/BitNet/blob/0b341e582afbf9e1011f24744b554c96a3477eb5/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/microsoft/BitNet/blob/0b341e582afbf9e1011f24744b554c96a3477eb5/gpu/README.md",
          "claim": "Specialized CUDA kernel evaluated on A100, not evidence of Turing support.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/microsoft/BitNet/releases",
          "claim": "Latest release lookup did not resolve to a stable tagged release; not evidence that no versions exist.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Specialized 1.58-bit trained model kernels and llama.cpp lineage; ordinary 4-bit/1-bit post-training quants are not automatically BitNet. CPU ISA and CUDA support for exact build must be proven."
    },
    {
      "id": "mlx",
      "aliases": [],
      "displayName": "MLX",
      "repository": "ml-explore/mlx",
      "category": "framework",
      "independence": "component",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [
        "mlx"
      ],
      "declared": {
        "platforms": [
          "darwin",
          "linux"
        ],
        "architectures": [
          "arm64"
        ],
        "backends": [
          "cpu",
          "metal",
          "cuda"
        ],
        "formats": [],
        "optimizations": [
          "unified-memory",
          "array-compile"
        ]
      },
      "upstream": {
        "revision": "74900b90026b982020284b6529e957e1c2d3fb18",
        "commitDate": "2026-12-25T01:11:56Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.33.0",
          "url": "https://github.com/ml-explore/mlx/releases/tag/v0.33.0",
          "publishedAt": "2026-12-18T07:28:54Z"
        }
      },
      "sources": [
        {
          "url": "https://github.com/ml-explore/mlx/blob/74900b90026b982020284b6529e957e1c2d3fb18/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ml-explore/mlx/blob/74900b90026b982020284b6529e957e1c2d3fb18/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ml-explore/mlx/releases/tag/v0.33.0",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://api.github.com/repos/ml-explore/mlx/releases/latest",
          "claim": "Release publication timestamp observed in GitHub API metadata.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Array framework, not standalone LLM server. Apple Silicon Metal and Linux CPU/CUDA documented; no claim that each downstream MLX app supports CUDA or exact Intel ISA."
    },
    {
      "id": "mlx-lm",
      "aliases": [],
      "displayName": "MLX-LM",
      "repository": "ml-explore/mlx-lm",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [
        "mlx"
      ],
      "status": "documented",
      "executables": [
        "mlx_lm",
        "mlx_lm.server",
        "mlx_lm.generate"
      ],
      "packages": [
        "mlx-lm"
      ],
      "declared": {
        "platforms": [
          "darwin"
        ],
        "architectures": [
          "arm64"
        ],
        "backends": [
          "metal",
          "cpu"
        ],
        "formats": [
          "mlx",
          "safetensors"
        ],
        "optimizations": [
          "quantization",
          "kv-cache",
          "speculative-decoding"
        ]
      },
      "upstream": {
        "revision": "bd0c171d51c5791b9640688ae23b915cf3fdf4b5",
        "commitDate": "2026-12-16T23:56:09Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.32.2",
          "url": "https://github.com/ml-explore/mlx-lm/releases/tag/v0.32.2",
          "publishedAt": "2026-10-16T02:49:02Z"
        }
      },
      "sources": [
        {
          "url": "https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ml-explore/mlx-lm/blob/bd0c171d51c5791b9640688ae23b915cf3fdf4b5/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ml-explore/mlx-lm/releases/tag/v0.32.2",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://api.github.com/repos/ml-explore/mlx-lm/releases/latest",
          "claim": "Release publication timestamp observed in GitHub API metadata.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Native MLX text inference family; existing Badgr managed manual adapter, not an automatic remote install. Apple Silicon and model-specific converted weights; memory limit/thermal/swap guard required. No inference speed claim."
    },
    {
      "id": "omlx",
      "aliases": [],
      "displayName": "oMLX",
      "repository": "jundot/omlx",
      "category": "wrapper",
      "independence": "derived",
      "underlyingEngines": [
        "mlx",
        "mlx-lm"
      ],
      "status": "documented",
      "executables": [
        "omlx"
      ],
      "packages": [
        "omlx"
      ],
      "declared": {
        "platforms": [
          "darwin"
        ],
        "architectures": [
          "arm64"
        ],
        "backends": [
          "metal"
        ],
        "formats": [
          "mlx"
        ],
        "optimizations": [
          "ssd-kv-cache",
          "prefix-cache",
          "continuous-batching"
        ]
      },
      "upstream": {
        "revision": "dca25f1d6b5a893ea03c25af6f0dd971508b0a38",
        "commitDate": "2026-12-23T16:03:53Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.8.9",
          "url": "https://github.com/jundot/omlx/releases/tag/v0.8.9",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/jundot/omlx/blob/dca25f1d6b5a893ea03c25af6f0dd971508b0a38/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/jundot/omlx/blob/dca25f1d6b5a893ea03c25af6f0dd971508b0a38/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/jundot/omlx/releases/tag/v0.8.9",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Apple Silicon M1–M5, macOS 15+, Python 3.11–3.13 documented. MLX-based serving with custom kernels and disk KV persistence; hard quota and cold/warm comparison required, not a separate engine lineage."
    },
    {
      "id": "sushi",
      "aliases": [],
      "displayName": "Sushi",
      "repository": "beamivalice/sushi",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [
        "sushi",
        "sushibar",
        "bento"
      ],
      "packages": [],
      "declared": {
        "platforms": [
          "darwin"
        ],
        "architectures": [
          "arm64"
        ],
        "backends": [
          "metal"
        ],
        "formats": [
          "stq",
          "exl3-affine"
        ],
        "optimizations": [
          "trellis-quantization",
          "expert-streaming",
          "ssd-ngram-table",
          "mtp",
          "disk-prompt-cache"
        ]
      },
      "upstream": {
        "revision": "eb7412894ccf973c4fb05782a63f5182f25c0078",
        "commitDate": "2026-12-25T02:27:19Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v1.11.2",
          "url": "https://github.com/beamivalice/sushi/releases/tag/v1.11.2",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/beamivalice/sushi/blob/eb7412894ccf973c4fb05782a63f5182f25c0078/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/beamivalice/sushi/blob/eb7412894ccf973c4fb05782a63f5182f25c0078/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/beamivalice/sushi/releases/tag/v1.11.2",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Current README explicitly native zero-MLX Cooler engine (detached mlx-serve fork); specialized STQ and EXL3-Affine packs. Published 16GB example uses >8GiB resident weights and system limit changes: not admitted under existing 8GiB guard. SSD streams need separate explicit policy."
    },
    {
      "id": "splash",
      "aliases": [],
      "displayName": "Splash",
      "repository": "incoai/splash",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [
        "splash"
      ],
      "packages": [],
      "declared": {
        "platforms": [
          "darwin"
        ],
        "architectures": [
          "arm64"
        ],
        "backends": [
          "metal"
        ],
        "formats": [
          "gguf",
          "mlx"
        ],
        "optimizations": [
          "dflash2",
          "speculative-decoding",
          "continuous-batching",
          "multimodal"
        ]
      },
      "upstream": {
        "revision": "4250b8664936b2cfb21d556bea517c9dfe1961a8",
        "commitDate": "2026-12-21T09:01:44Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "1.9.1",
          "url": "https://github.com/incoai/splash/releases/tag/1.9.1",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/incoai/splash/blob/4250b8664936b2cfb21d556bea517c9dfe1961a8/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/incoai/splash/blob/4250b8664936b2cfb21d556bea517c9dfe1961a8/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/incoai/splash/releases/tag/1.9.1",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Publisher requires Apple M3+ and macOS 26.4+ for supplied application, supported model-specific kernels and drafters. M2 excluded by documented minimum; no automatic install or performance estimate."
    },
    {
      "id": "vllm-mlx",
      "aliases": [],
      "displayName": "vLLM-MLX",
      "repository": "waybarrios/vllm-mlx",
      "category": "wrapper",
      "independence": "derived",
      "underlyingEngines": [
        "mlx"
      ],
      "status": "documented",
      "executables": [
        "vllm-mlx"
      ],
      "packages": [
        "vllm-mlx"
      ],
      "declared": {
        "platforms": [
          "darwin"
        ],
        "architectures": [
          "arm64"
        ],
        "backends": [
          "metal"
        ],
        "formats": [
          "mlx"
        ],
        "optimizations": [
          "continuous-batching",
          "paged-kv",
          "prefix-cache",
          "ssd-kv-cache"
        ]
      },
      "upstream": {
        "revision": "b3aa7e06451daf81b11077bdf59036404d582929",
        "commitDate": "2026-12-20T04:37:46Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.7.0",
          "url": "https://github.com/waybarrios/vllm-mlx/releases/tag/v0.7.0",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/waybarrios/vllm-mlx/blob/b3aa7e06451daf81b11077bdf59036404d582929/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/waybarrios/vllm-mlx/blob/b3aa7e06451daf81b11077bdf59036404d582929/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/waybarrios/vllm-mlx/releases/tag/v0.7.0",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "vLLM-style server implemented with MLX Metal (not CUDA vLLM). M1–M5 documented; exact cache quotas, memory guard, tokenizer and adapter needed."
    },
    {
      "id": "mlx-vlm",
      "aliases": [],
      "displayName": "MLX-VLM",
      "repository": "Neywa-Labs/mlx-vlm",
      "category": "engine",
      "independence": "derived",
      "underlyingEngines": [
        "mlx"
      ],
      "status": "documented",
      "executables": [
        "mlx_vlm.generate",
        "mlx_vlm.server"
      ],
      "packages": [
        "mlx-vlm"
      ],
      "declared": {
        "platforms": [
          "darwin",
          "linux"
        ],
        "architectures": [],
        "backends": [
          "metal",
          "cuda"
        ],
        "formats": [
          "mlx",
          "safetensors"
        ],
        "optimizations": [
          "multimodal",
          "dflash",
          "dflash2",
          "dspark",
          "activation-quantization"
        ]
      },
      "upstream": {
        "revision": "a1d023773434adafc01e065689e3ad566d53497d",
        "commitDate": "2026-12-24T14:01:19Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.8.6",
          "url": "https://github.com/Neywa-Labs/mlx-vlm/releases/tag/v0.8.6",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/Neywa-Labs/mlx-vlm/blob/a1d023773434adafc01e065689e3ad566d53497d/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/Neywa-Labs/mlx-vlm/blob/a1d023773434adafc01e065689e3ad566d53497d/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/Neywa-Labs/mlx-vlm/releases/tag/v0.8.6",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "MLX multimodal model stack, Apple Silicon and Linux/WSL2 CUDA12 paths described. Requires exact supported model/projector, framework/kernel version and modality protocol; text-only leaderboard not pooled."
    },
    {
      "id": "exo",
      "aliases": [],
      "displayName": "EXO",
      "repository": "exo-explore/exo",
      "category": "distributed-orchestrator",
      "independence": "orchestration",
      "underlyingEngines": [
        "mlx",
        "mlx-lm"
      ],
      "status": "documented",
      "executables": [
        "exo"
      ],
      "packages": [
        "exo"
      ],
      "declared": {
        "platforms": [
          "darwin",
          "linux"
        ],
        "architectures": [
          "arm64"
        ],
        "backends": [
          "metal"
        ],
        "formats": [
          "mlx"
        ],
        "optimizations": [
          "distributed-inference",
          "rdma"
        ]
      },
      "upstream": {
        "revision": "a60b95698ca81737d367443674dd5563cbc9559b",
        "commitDate": "2026-11-06T22:00:55Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v1.0.71",
          "url": "https://github.com/exo-explore/exo/releases/tag/v1.0.71",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/exo-explore/exo/blob/a60b95698ca81737d367443674dd5563cbc9559b/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/exo-explore/exo/blob/a60b95698ca81737d367443674dd5563cbc9559b/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/exo-explore/exo/releases/tag/v1.0.71",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Uses MLX/MLX distributed. Apple app needs macOS15.1+, RDMA over Thunderbolt macOS26.2+. Per-node resource limits, network coordination and exact matched versions required; cluster observations are separate."
    },
    {
      "id": "vllm",
      "aliases": [],
      "displayName": "vLLM",
      "repository": "vllm-project/vllm",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [
        "vllm"
      ],
      "packages": [
        "vllm"
      ],
      "declared": {
        "platforms": [
          "linux"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cuda",
          "rocm",
          "xpu",
          "cpu",
          "npu",
          "tpu"
        ],
        "formats": [
          "safetensors",
          "gguf",
          "awq",
          "gptq"
        ],
        "optimizations": [
          "paged-attention",
          "prefix-cache",
          "speculative-decoding",
          "dflash",
          "continuous-batching",
          "multi-gpu"
        ]
      },
      "upstream": {
        "revision": "e200427bbc3f7a93bd69f3ca51b1df49431087f6",
        "commitDate": "2026-12-25T02:42:49Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.35.0",
          "url": "https://github.com/vllm-project/vllm/releases/tag/v0.35.0",
          "publishedAt": "2026-12-08T11:07:57Z"
        }
      },
      "sources": [
        {
          "url": "https://github.com/vllm-project/vllm/blob/e200427bbc3f7a93bd69f3ca51b1df49431087f6/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/vllm-project/vllm/blob/e200427bbc3f7a93bd69f3ca51b1df49431087f6/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/vllm-project/vllm/releases/tag/v0.35.0",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://api.github.com/repos/vllm-project/vllm/releases/latest",
          "claim": "Release publication timestamp observed in GitHub API metadata.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://docs.vllm.ai/en/stable/getting_started/installation/gpu/index.html",
          "claim": "Official CUDA CC7.5+ and community MLX-backed Apple plugin.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Current official CUDA docs CC7.5+, but wheel/PyTorch host ISA, CUDA ABI, model/kernel and KV allocation still require validation. Apple Metal plugin uses MLX; not native CUDA vLLM. Do not infer AVX1 host viability."
    },
    {
      "id": "sglang",
      "aliases": [],
      "displayName": "SGLang",
      "repository": "sgl-project/sglang",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [
        "sglang"
      ],
      "declared": {
        "platforms": [
          "linux"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cuda",
          "rocm",
          "xpu",
          "cpu",
          "npu",
          "tpu",
          "metal"
        ],
        "formats": [
          "safetensors"
        ],
        "optimizations": [
          "radix-cache",
          "continuous-batching",
          "speculative-decoding",
          "multi-gpu"
        ]
      },
      "upstream": {
        "revision": "d2f2828c11263e10e13169222cf6ef4ff02d87be",
        "commitDate": "2026-12-25T02:39:48Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v1.0.1",
          "url": "https://github.com/sgl-project/sglang/releases/tag/v1.0.1",
          "publishedAt": "2026-12-22T05:08:06Z"
        }
      },
      "sources": [
        {
          "url": "https://github.com/sgl-project/sglang/blob/d2f2828c11263e10e13169222cf6ef4ff02d87be/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/sgl-project/sglang/blob/d2f2828c11263e10e13169222cf6ef4ff02d87be/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/sgl-project/sglang/releases/tag/v1.0.1",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://api.github.com/repos/sgl-project/sglang/releases/latest",
          "claim": "Release publication timestamp observed in GitHub API metadata.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://docs.sglang.io/docs/get-started/quickstart",
          "claim": "Current Linux CUDA driver and build lane requirements.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Publisher documents multiple accelerators including Apple via Metal/MLX. Current CUDA path uses Torch/CUDA13; no verified SM75+AVX-only host proof. Apple plugin/backend identity must be recorded separately."
    },
    {
      "id": "deepinfer",
      "aliases": [],
      "displayName": "DeepInfer",
      "repository": "deepseek-ai/DeepInfer",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [],
      "declared": {
        "platforms": [
          "linux"
        ],
        "architectures": [],
        "backends": [
          "cuda",
          "ascend"
        ],
        "formats": [],
        "optimizations": [
          "async-scheduling",
          "optimized-kernels",
          "expert-parallelism",
          "batch-invariant-inference"
        ]
      },
      "upstream": {
        "revision": "cdd32f0ce5827ccdb817745d961d27c5353ec61e",
        "commitDate": "2026-12-16T04:16:08Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "no-latest-tag-resolved",
          "tag": null,
          "url": "https://github.com/deepseek-ai/DeepInfer/releases",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/deepseek-ai/DeepInfer/blob/cdd32f0ce5827ccdb817745d961d27c5353ec61e/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/deepseek-ai/DeepInfer/blob/cdd32f0ce5827ccdb817745d961d27c5353ec61e/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/deepseek-ai/DeepInfer/releases",
          "claim": "Latest release lookup did not resolve to a stable tagged release; not evidence that no versions exist.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Official offline core release for DeepSeek V4 family; currently SM100 NVIDIA or Ascend 950 hardware, CUDA>=13.2. Complete production serving components not all included. Turing and Apple M2 not supported by published lanes."
    },
    {
      "id": "tensorrt-llm",
      "aliases": [
        "trtllm"
      ],
      "displayName": "TensorRT-LLM",
      "repository": "NVIDIA/TensorRT-LLM",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [
        "trtllm-serve"
      ],
      "packages": [
        "tensorrt-llm"
      ],
      "declared": {
        "platforms": [
          "linux"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cuda"
        ],
        "formats": [
          "safetensors",
          "tensorrt-engine"
        ],
        "optimizations": [
          "tensor-parallelism",
          "speculative-decoding",
          "quantization",
          "paged-kv"
        ]
      },
      "upstream": {
        "revision": "e69dddc332fde469df3a737cd090e9b65ba7f3e8",
        "commitDate": "2026-12-25T02:54:02Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0 with NVIDIA component-specific terms",
        "licenseState": "special-review-required",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v1.3.0",
          "url": "https://github.com/NVIDIA/TensorRT-LLM/releases/tag/v1.3.0",
          "publishedAt": "2026-11-20T02:45:00Z"
        }
      },
      "sources": [
        {
          "url": "https://github.com/NVIDIA/TensorRT-LLM/blob/e69dddc332fde469df3a737cd090e9b65ba7f3e8/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/NVIDIA/TensorRT-LLM/blob/e69dddc332fde469df3a737cd090e9b65ba7f3e8/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/NVIDIA/TensorRT-LLM/releases/tag/v1.3.0",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://api.github.com/repos/NVIDIA/TensorRT-LLM/releases/latest",
          "claim": "Release publication timestamp observed in GitHub API metadata.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "CUDA-focused engine with model-specific kernels and runtime bindings. Current source contains Apache-2.0 plus restricted NVIDIA component license terms; exact compute capability/CUDA and redistribution review needed, no Turing support inference."
    },
    {
      "id": "lmdeploy",
      "aliases": [],
      "displayName": "LMDeploy",
      "repository": "InternLM/lmdeploy",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [
        "lmdeploy"
      ],
      "packages": [
        "lmdeploy"
      ],
      "declared": {
        "platforms": [
          "linux",
          "win32"
        ],
        "architectures": [
          "x64"
        ],
        "backends": [
          "cuda"
        ],
        "formats": [
          "safetensors",
          "awq"
        ],
        "optimizations": [
          "continuous-batching",
          "tensor-parallelism",
          "blocked-kv",
          "quantization"
        ]
      },
      "upstream": {
        "revision": "a3549530363aec4435458758d7ca4d17d7339ac4",
        "commitDate": "2026-12-23T13:20:49Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.18.0",
          "url": "https://github.com/InternLM/lmdeploy/releases/tag/v0.18.0",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/InternLM/lmdeploy/blob/a3549530363aec4435458758d7ca4d17d7339ac4/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/InternLM/lmdeploy/blob/a3549530363aec4435458758d7ca4d17d7339ac4/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/InternLM/lmdeploy/releases/tag/v0.18.0",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "TurboMind and PyTorchEngine are distinct runtime variants to record. CUDA12.8 wheels documented; supported quant/kernels, CPU ISA and full GPU residency on Turing unknown."
    },
    {
      "id": "colibri",
      "aliases": [],
      "displayName": "colibrì",
      "repository": "JustVugg/colibri",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [
        "coli",
        "colibri"
      ],
      "packages": [],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda",
          "vulkan"
        ],
        "formats": [
          "gguf",
          "colibri"
        ],
        "optimizations": [
          "expert-streaming",
          "tiered-weights",
          "ssd-ngram-table",
          "mtp"
        ]
      },
      "upstream": {
        "revision": "3f367b9bd0b426db1856948c0df94219e1b1a0b7",
        "commitDate": "2026-12-06T22:20:41Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v2.4.0",
          "url": "https://github.com/JustVugg/colibri/releases/tag/v2.4.0",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/JustVugg/colibri/blob/3f367b9bd0b426db1856948c0df94219e1b1a0b7/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/JustVugg/colibri/blob/3f367b9bd0b426db1856948c0df94219e1b1a0b7/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/JustVugg/colibri/blob/3f367b9bd0b426db1856948c0df94219e1b1a0b7/docs/gguf.md",
          "claim": "Exact GGUF model-family allow-list and disk-aligned expert layout.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/JustVugg/colibri/releases/tag/v2.4.0",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Pure C model-family-specific engines; GGUF compatibility strictly enumerated in pinned docs. CPU/GPU/disk expert streaming not allowed by current strict full discrete residency; publisher cites 22GB free for smallest setup. Future separately guarded tiered policy only."
    },
    {
      "id": "ktransformers",
      "aliases": [],
      "displayName": "KTransformers",
      "repository": "kvcache-ai/ktransformers",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [
        "ktransformers",
        "kt-kernel"
      ],
      "declared": {
        "platforms": [
          "linux",
          "win32"
        ],
        "architectures": [
          "x64"
        ],
        "backends": [
          "cpu",
          "cuda",
          "rocm",
          "xpu",
          "ascend"
        ],
        "formats": [
          "gguf",
          "safetensors"
        ],
        "optimizations": [
          "heterogeneous-expert-offload",
          "cpu-gpu-scheduling",
          "tiered-prefix-cache"
        ]
      },
      "upstream": {
        "revision": "ae67a6b0d5b55a13d557dcd6ee5a8af20e8b7876",
        "commitDate": "2026-12-22T06:23:32Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.7.3",
          "url": "https://github.com/kvcache-ai/ktransformers/releases/tag/v0.7.3",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/kvcache-ai/ktransformers/blob/ae67a6b0d5b55a13d557dcd6ee5a8af20e8b7876/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/kvcache-ai/ktransformers/blob/ae67a6b0d5b55a13d557dcd6ee5a8af20e8b7876/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/kvcache-ai/ktransformers/releases/tag/v0.7.3",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Heterogeneous CPU/GPU model expert scheduling, kernels AVX2/AVX512/AMX; AVX-only host excluded by documented optimized CPU lanes. CPU/disk weight spill is not current strict discrete GPU mode."
    },
    {
      "id": "halogen-flash-server",
      "aliases": [],
      "displayName": "Halogen Flash Server",
      "repository": "peonist-ai/halogen-flash-server",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [],
      "declared": {
        "platforms": [
          "linux"
        ],
        "architectures": [],
        "backends": [
          "npu"
        ],
        "formats": [
          "hgn",
          "gguf"
        ],
        "optimizations": [
          "model-specific-kernels",
          "speculative-decoding",
          "disk-cache"
        ]
      },
      "upstream": {
        "revision": "bf37bb2dc55c972c9c4783968f5e1ab6954e3f85",
        "commitDate": "2026-12-24T11:53:56Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Custom EULA",
        "licenseState": "special-review-required",
        "latestRelease": {
          "status": "no-latest-tag-resolved",
          "tag": null,
          "url": "https://github.com/peonist-ai/halogen-flash-server/releases",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/peonist-ai/halogen-flash-server/blob/bf37bb2dc55c972c9c4783968f5e1ab6954e3f85/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/peonist-ai/halogen-flash-server/blob/bf37bb2dc55c972c9c4783968f5e1ab6954e3f85/LICENSE.md",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/peonist-ai/halogen-flash-server/releases",
          "claim": "Latest release lookup did not resolve to a stable tagged release; not evidence that no versions exist.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Specialized AMD Strix Halo and model-family runtime, NPU small models documented. Repository has custom EULA, not established OSI open source; no install/redistribution until license and exact device/backend reviewed."
    },
    {
      "id": "ollama",
      "aliases": [],
      "displayName": "Ollama",
      "repository": "ollama/ollama",
      "category": "wrapper",
      "independence": "derived",
      "underlyingEngines": [
        "llama.cpp"
      ],
      "status": "documented",
      "executables": [
        "ollama"
      ],
      "packages": [],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda",
          "rocm",
          "metal",
          "vulkan"
        ],
        "formats": [
          "ollama",
          "gguf"
        ],
        "optimizations": [
          "model-management"
        ]
      },
      "upstream": {
        "revision": "74d2531df97827c4dad9e3fd1d4954eadd41d9c4",
        "commitDate": "2026-12-24T22:49:10Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.40.26",
          "url": "https://github.com/ollama/ollama/releases/tag/v0.40.26",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/ollama/ollama/blob/74d2531df97827c4dad9e3fd1d4954eadd41d9c4/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ollama/ollama/blob/74d2531df97827c4dad9e3fd1d4954eadd41d9c4/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ollama/ollama/blob/74d2531df97827c4dad9e3fd1d4954eadd41d9c4/docs/gpu.mdx",
          "claim": "NVIDIA compute/driver requirements and documented GPU support.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ollama/ollama/releases/tag/v0.40.26",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Model/server manager with historical llama.cpp and backend-specific internals. Need actual selected backend and artifact identity; no double count. Official GPU docs include NVIDIA CC5.0+ with driver constraints; no managed launch proof by endpoint alone."
    },
    {
      "id": "localai",
      "aliases": [
        "local-ai"
      ],
      "displayName": "LocalAI",
      "repository": "mudler/LocalAI",
      "category": "wrapper",
      "independence": "orchestration",
      "underlyingEngines": [
        "llama.cpp",
        "vllm",
        "mlx"
      ],
      "status": "documented",
      "executables": [
        "local-ai"
      ],
      "packages": [],
      "declared": {
        "platforms": [
          "linux",
          "darwin"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda",
          "rocm",
          "sycl",
          "metal",
          "vulkan"
        ],
        "formats": [],
        "optimizations": [
          "backend-management",
          "paged-serving",
          "disk-prompt-cache",
          "expert-streaming"
        ]
      },
      "upstream": {
        "revision": "48402cb9c9f0f31bb2b4cd65fb1667ccb736edb5",
        "commitDate": "2026-12-25T02:56:19Z",
        "defaultBranch": "master",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v5.3.1",
          "url": "https://github.com/mudler/LocalAI/releases/tag/v5.3.1",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/mudler/LocalAI/blob/48402cb9c9f0f31bb2b4cd65fb1667ccb736edb5/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/mudler/LocalAI/blob/48402cb9c9f0f31bb2b4cd65fb1667ccb736edb5/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/mudler/LocalAI/releases/tag/v5.3.1",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Pluggable multi-backend service, not distinct LLM executor by itself. Identify selected backend/exact version/model; disable automatic downloads until authorized."
    },
    {
      "id": "llama-swap",
      "aliases": [],
      "displayName": "llama-swap",
      "repository": "mostlygeek/llama-swap",
      "category": "wrapper",
      "independence": "orchestration",
      "underlyingEngines": [
        "llama.cpp",
        "ik-llama.cpp",
        "vllm"
      ],
      "status": "documented",
      "executables": [
        "llama-swap"
      ],
      "packages": [],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [],
        "formats": [],
        "optimizations": [
          "model-switching",
          "backend-proxy"
        ]
      },
      "upstream": {
        "revision": "38665b557c958677764853162c983c55ec07ce8e",
        "commitDate": "2026-12-24T21:49:03Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v286",
          "url": "https://github.com/mostlygeek/llama-swap/releases/tag/v286",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/mostlygeek/llama-swap/blob/38665b557c958677764853162c983c55ec07ce8e/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/mostlygeek/llama-swap/blob/38665b557c958677764853162c983c55ec07ce8e/LICENSE.md",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/mostlygeek/llama-swap/releases/tag/v286",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Proxy/model process manager, not a new inference engine. Containers bundle different upstream engines; record actual underlying executable and exact lifecycle, not proxy label."
    },
    {
      "id": "tinygrad",
      "aliases": [],
      "displayName": "tinygrad",
      "repository": "tinygrad/tinygrad",
      "category": "framework",
      "independence": "component",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [
        "tinygrad"
      ],
      "declared": {
        "platforms": [],
        "architectures": [],
        "backends": [
          "cpu",
          "cuda",
          "metal"
        ],
        "formats": [],
        "optimizations": [
          "tensor-compiler"
        ]
      },
      "upstream": {
        "revision": "79b30461a6f8147c81f5aaec4111b34385c04697",
        "commitDate": "2026-12-24T22:30:24Z",
        "defaultBranch": "master",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.14.0",
          "url": "https://github.com/tinygrad/tinygrad/releases/tag/v0.14.0",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/tinygrad/tinygrad/blob/79b30461a6f8147c81f5aaec4111b34385c04697/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/tinygrad/tinygrad/blob/79b30461a6f8147c81f5aaec4111b34385c04697/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/tinygrad/tinygrad/releases/tag/v0.14.0",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Tensor framework with CPU/Metal/CUDA backends, not a validated standalone LLM server. Model runner/format/allocator proof and exact platform requirements unknown."
    },
    {
      "id": "candle",
      "aliases": [],
      "displayName": "Candle",
      "repository": "huggingface/candle",
      "category": "framework",
      "independence": "component",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [],
      "declared": {
        "platforms": [
          "linux",
          "darwin"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda"
        ],
        "formats": [
          "gguf",
          "safetensors"
        ],
        "optimizations": [
          "quantization",
          "multi-gpu"
        ]
      },
      "upstream": {
        "revision": "e3e84bdddd7166561f862054a54a82fa49bde1b8",
        "commitDate": "2026-12-12T12:33:05Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "MIT OR Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "no-latest-tag-resolved",
          "tag": null,
          "url": "https://github.com/huggingface/candle/releases",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/huggingface/candle/blob/e3e84bdddd7166561f862054a54a82fa49bde1b8/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/huggingface/candle/blob/e3e84bdddd7166561f862054a54a82fa49bde1b8/LICENSE-MIT",
          "claim": "MIT license text.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/huggingface/candle/blob/e3e84bdddd7166561f862054a54a82fa49bde1b8/LICENSE-APACHE",
          "claim": "Apache-2.0 license text.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/huggingface/candle/releases",
          "claim": "Latest release lookup did not resolve to a stable tagged release; not evidence that no versions exist.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Rust framework and runnable examples, not one standalone server API; independent adapter must specify exact example/model/kernel. Dual MIT/Apache license files verified."
    },
    {
      "id": "onnxruntime-genai",
      "aliases": [
        "ort-genai"
      ],
      "displayName": "ONNX Runtime GenAI",
      "repository": "microsoft/onnxruntime-genai",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [
        "onnxruntime-genai",
        "onnxruntime-genai-cuda",
        "onnxruntime-genai-directml"
      ],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32",
          "android",
          "ios"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda",
          "directml",
          "webgpu",
          "qnn",
          "openvino"
        ],
        "formats": [
          "onnx"
        ],
        "optimizations": [
          "quantization",
          "generation"
        ]
      },
      "upstream": {
        "revision": "d779f61e5d2b6a0bc40102faaf0d86de53899a9d",
        "commitDate": "2026-12-24T07:32:36Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.20.0",
          "url": "https://github.com/microsoft/onnxruntime-genai/releases/tag/v0.20.0",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/microsoft/onnxruntime-genai/blob/d779f61e5d2b6a0bc40102faaf0d86de53899a9d/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/microsoft/onnxruntime-genai/blob/d779f61e5d2b6a0bc40102faaf0d86de53899a9d/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/microsoft/onnxruntime-genai/releases/tag/v0.20.0",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://onnxruntime.ai/docs/genai/howto/install.html",
          "claim": "Separate device-specific Python packages and toolkit requirements.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://onnxruntime.ai/docs/execution-providers/",
          "claim": "Provider selection may fall back onto CPU, so configured GPU EP alone is insufficient.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://onnxruntime.ai/docs/build/eps.html",
          "claim": "Build-time accelerator and architecture options; no guarantee current binary supports SM75.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Different ONNX artifact/EP stack. CUDA and cuDNN ABI, exact CPU-ISA and SM75 coverage not confirmed for current wheel; generic EP may partition to CPU. Must prove no prohibited fallback."
    },
    {
      "id": "executorch",
      "aliases": [],
      "displayName": "ExecuTorch",
      "repository": "pytorch/executorch",
      "category": "framework",
      "independence": "component",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [
        "executorch"
      ],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32",
          "android",
          "ios"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda",
          "coreml",
          "npu"
        ],
        "formats": [
          "pte"
        ],
        "optimizations": [
          "ahead-of-time-export",
          "quantization",
          "speculative-decoding"
        ]
      },
      "upstream": {
        "revision": "06870ff73d99bb403ee3cdc1480a2afbc2e369e6",
        "commitDate": "2026-12-24T22:50:53Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "BSD-3-Clause (project license)",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v1.6.0",
          "url": "https://github.com/pytorch/executorch/releases/tag/v1.6.0",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/pytorch/executorch/blob/06870ff73d99bb403ee3cdc1480a2afbc2e369e6/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/pytorch/executorch/blob/06870ff73d99bb403ee3cdc1480a2afbc2e369e6/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/pytorch/executorch/releases/tag/v1.6.0",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "PyTorch export/delegate deployment framework; .pte target specialized, backend operator coverage required. CPU fallback is possible. Experimental server is not a validated Badgr adapter or generic engine runner."
    },
    {
      "id": "litert-lm",
      "aliases": [],
      "displayName": "LiteRT-LM",
      "repository": "google-ai-edge/LiteRT-LM",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [
        "litert-lm"
      ],
      "packages": [
        "litert-lm"
      ],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32",
          "android",
          "ios"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "gpu",
          "npu"
        ],
        "formats": [
          "litertlm"
        ],
        "optimizations": [
          "mtp",
          "kv-quantization"
        ]
      },
      "upstream": {
        "revision": "fc17a81321127fa4c75e377980af1991c6f475a2",
        "commitDate": "2026-12-21T23:08:50Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.21.0",
          "url": "https://github.com/google-ai-edge/LiteRT-LM/releases/tag/v0.21.0",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/google-ai-edge/LiteRT-LM/blob/fc17a81321127fa4c75e377980af1991c6f475a2/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/google-ai-edge/LiteRT-LM/blob/fc17a81321127fa4c75e377980af1991c6f475a2/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/google-ai-edge/LiteRT-LM/releases/tag/v0.21.0",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Edge LLM runtime with model-specific bundles and platform support; Raspberry Pi and Windows ARM64 mentioned. Exact GPU/NPU driver, delegate operator coverage and guard proof required before claims."
    },
    {
      "id": "web-llm",
      "aliases": [
        "webllm"
      ],
      "displayName": "WebLLM",
      "repository": "mlc-ai/web-llm",
      "category": "wrapper",
      "independence": "derived",
      "underlyingEngines": [
        "mlc-llm"
      ],
      "status": "documented",
      "executables": [],
      "packages": [
        "@mlc-ai/web-llm"
      ],
      "declared": {
        "platforms": [
          "browser"
        ],
        "architectures": [],
        "backends": [
          "webgpu"
        ],
        "formats": [
          "mlc"
        ],
        "optimizations": [
          "browser-inference",
          "offline-cache"
        ]
      },
      "upstream": {
        "revision": "1cb0d599d09b13b9af53cb2c5b30b26f83405773",
        "commitDate": "2026-12-12T07:34:18Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.2.89",
          "url": "https://github.com/mlc-ai/web-llm/releases/tag/v0.2.89",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/mlc-ai/web-llm/blob/1cb0d599d09b13b9af53cb2c5b30b26f83405773/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/mlc-ai/web-llm/blob/1cb0d599d09b13b9af53cb2c5b30b26f83405773/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/mlc-ai/web-llm/releases/tag/v0.2.89",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "WebGPU/WASM deployment stack on MLC, browser device and quota capability dependent. Browser resource isolation and shutdown differ; don't pool with native benchmarks."
    },
    {
      "id": "flashinfer",
      "aliases": [],
      "displayName": "FlashInfer",
      "repository": "flashinfer-ai/flashinfer",
      "category": "kernel-library",
      "independence": "component",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [
        "flashinfer"
      ],
      "packages": [
        "flashinfer-python"
      ],
      "declared": {
        "platforms": [
          "linux"
        ],
        "architectures": [],
        "backends": [
          "cuda"
        ],
        "formats": [],
        "optimizations": [
          "attention-kernels",
          "gemm",
          "moe"
        ]
      },
      "upstream": {
        "revision": "7a651a1fefde573bf38eaef273a73d1f09815ef4",
        "commitDate": "2026-12-23T21:00:19Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.7.8",
          "url": "https://github.com/flashinfer-ai/flashinfer/releases/tag/v0.7.8",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/flashinfer-ai/flashinfer/blob/7a651a1fefde573bf38eaef273a73d1f09815ef4/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/flashinfer-ai/flashinfer/blob/7a651a1fefde573bf38eaef273a73d1f09815ef4/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/flashinfer-ai/flashinfer/releases/tag/v0.7.8",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Kernel library, not a complete server. SM75+ supported broadly, actual individual kernels narrower. Installed kernel/driver/host model must be checked; no standalone ranking."
    },
    {
      "id": "lmcache",
      "aliases": [],
      "displayName": "LMCache",
      "repository": "LMCache/LMCache",
      "category": "storage-plugin",
      "independence": "component",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [
        "lmcache"
      ],
      "declared": {
        "platforms": [
          "linux"
        ],
        "architectures": [],
        "backends": [
          "cuda"
        ],
        "formats": [],
        "optimizations": [
          "tiered-kv-cache",
          "remote-kv-transfer"
        ]
      },
      "upstream": {
        "revision": "04f6f001c16428108db2de019562a505cfa61904",
        "commitDate": "2026-12-24T11:13:20Z",
        "defaultBranch": "dev",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.5.9",
          "url": "https://github.com/LMCache/LMCache/releases/tag/v0.5.9",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/LMCache/LMCache/blob/04f6f001c16428108db2de019562a505cfa61904/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/LMCache/LMCache/blob/04f6f001c16428108db2de019562a505cfa61904/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/LMCache/LMCache/releases/tag/v0.5.9",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "KV cache extension with CPU/disk/remote tiers. Do not benchmark as distinct engine; enforce verified quotas, local-only policy, cold/warm cache protocol and server security."
    },
    {
      "id": "lfm3-metal",
      "aliases": [
        "lfm-metal"
      ],
      "displayName": "LFM3 Metal",
      "repository": "Liquid4All/lfm3-metal",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [],
      "declared": {
        "platforms": [
          "darwin",
          "ios"
        ],
        "architectures": [
          "arm64"
        ],
        "backends": [
          "metal"
        ],
        "formats": [
          "gguf"
        ],
        "optimizations": [
          "dflash2",
          "speculative-decoding",
          "multimodal"
        ]
      },
      "upstream": {
        "revision": "18ba8fc8eec73050854254702af37084de235d28",
        "commitDate": "2026-12-21T17:14:14Z",
        "defaultBranch": "main",
        "archived": false,
        "license": null,
        "licenseState": "not-verified",
        "latestRelease": {
          "status": "no-latest-tag-resolved",
          "tag": null,
          "url": "https://github.com/Liquid4All/lfm3-metal/releases",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/Liquid4All/lfm3-metal/blob/18ba8fc8eec73050854254702af37084de235d28/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/Liquid4All/lfm3-metal/releases",
          "claim": "Latest release lookup did not resolve to a stable tagged release; not evidence that no versions exist.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Model-specific Metal4 batch-1 engine for LFM3-1.7B and VL-2B with paired DFlash2 draft. Requires Apple10+ neural accelerators (M5/M6/A19/A20), not M2. License not located: source viewing alone does not authorize use/redistribution."
    },
    {
      "id": "mlx-dspark",
      "aliases": [],
      "displayName": "MLX-DSpark",
      "repository": "ARahim3/mlx-dspark",
      "category": "wrapper",
      "independence": "derived",
      "underlyingEngines": [
        "mlx",
        "mlx-vlm"
      ],
      "status": "documented",
      "executables": [],
      "packages": [
        "mlx-dspark"
      ],
      "declared": {
        "platforms": [
          "darwin"
        ],
        "architectures": [
          "arm64"
        ],
        "backends": [
          "metal"
        ],
        "formats": [
          "mlx"
        ],
        "optimizations": [
          "dspark",
          "dflash",
          "dflash2",
          "dspine",
          "speculative-decoding"
        ]
      },
      "upstream": {
        "revision": "70dd0763b7e69fe18f7232578f5e1a0a0f940a62",
        "commitDate": "2026-11-26T12:53:04Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v0.21.4",
          "url": "https://github.com/ARahim3/mlx-dspark/releases/tag/v0.21.4",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/ARahim3/mlx-dspark/blob/70dd0763b7e69fe18f7232578f5e1a0a0f940a62/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ARahim3/mlx-dspark/blob/70dd0763b7e69fe18f7232578f5e1a0a0f940a62/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/ARahim3/mlx-dspark/releases/tag/v0.21.4",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "MLX speculative plugin/runner with paired draft and target; exact model-family compatibility required. Do not remove quarantine or weaken security to install unsigned app; no automatic installation."
    },
    {
      "id": "ctranslate2",
      "aliases": [
        "ct2"
      ],
      "displayName": "CTranslate2",
      "repository": "OpenNMT/CTranslate2",
      "category": "engine",
      "independence": "native",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [
        "ct2-transformers-converter"
      ],
      "packages": [
        "ctranslate2"
      ],
      "declared": {
        "platforms": [
          "linux",
          "darwin",
          "win32"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "cpu",
          "cuda",
          "rocm",
          "mps"
        ],
        "formats": [
          "ctranslate2"
        ],
        "optimizations": [
          "quantization",
          "kernel-fusion",
          "dynamic-batching",
          "tensor-parallelism"
        ]
      },
      "upstream": {
        "revision": "968caf27170109308fc1522627a1b1d9c630ae2e",
        "commitDate": "2026-12-24T20:41:15Z",
        "defaultBranch": "master",
        "archived": false,
        "license": "MIT",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "tag-observed",
          "tag": "v4.9.5",
          "url": "https://github.com/OpenNMT/CTranslate2/releases/tag/v4.9.5",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/OpenNMT/CTranslate2/blob/968caf27170109308fc1522627a1b1d9c630ae2e/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/OpenNMT/CTranslate2/blob/968caf27170109308fc1522627a1b1d9c630ae2e/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/OpenNMT/CTranslate2/blob/968caf27170109308fc1522627a1b1d9c630ae2e/docs/hardware_support.md",
          "claim": "AVX-family CPU dispatcher; CUDA CC>=3.5 and experimental opt-in MPS.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/OpenNMT/CTranslate2/releases/tag/v4.9.5",
          "claim": "Latest release tag observed at review time, not a verified installed version.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://opennmt.net/CTranslate2/hardware_support.html",
          "claim": "Documented host CPU dispatch and CUDA minimum capability.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://opennmt.net/CTranslate2/quantization.html",
          "claim": "Device-specific reduced-precision support and possible weight conversion.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Independent C++ generator supports listed decoder models after conversion. Official x86 prebuilt AVX/AVX2/AVX512 dispatch, CUDA CC>=3.5; exact wheel ABI/sm75/INT8 eligibility and GPU proof still required. Experimental Apple MPS is a separate explicit backend."
    },
    {
      "id": "muse-inference",
      "aliases": [],
      "displayName": "Muse Inference",
      "repository": "meta-models/muse-inference",
      "category": "wrapper",
      "independence": "derived",
      "underlyingEngines": [
        "executorch"
      ],
      "status": "documented",
      "executables": [
        "muse-inference"
      ],
      "packages": [
        "muse-inference"
      ],
      "declared": {
        "platforms": [
          "linux",
          "darwin"
        ],
        "architectures": [
          "x64",
          "arm64"
        ],
        "backends": [
          "metal",
          "cuda",
          "rocm"
        ],
        "formats": [
          "pte",
          "ptn"
        ],
        "optimizations": [
          "dflash",
          "helion-kernels",
          "multimodal"
        ]
      },
      "upstream": {
        "revision": "2593f4f4ffe11e0786decd688aa620b3f4abf5c8",
        "commitDate": "2026-12-22T18:45:17Z",
        "defaultBranch": "main",
        "archived": false,
        "license": "Apache-2.0",
        "licenseState": "project-license-observed",
        "latestRelease": {
          "status": "no-latest-tag-resolved",
          "tag": null,
          "url": "https://github.com/meta-models/muse-inference/releases",
          "publishedAt": null
        }
      },
      "sources": [
        {
          "url": "https://github.com/meta-models/muse-inference/blob/2593f4f4ffe11e0786decd688aa620b3f4abf5c8/README.md",
          "claim": "Pinned upstream README identifying project role, declared deployment capabilities and limitations.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/meta-models/muse-inference/blob/2593f4f4ffe11e0786decd688aa620b3f4abf5c8/LICENSE",
          "claim": "Pinned project license header; dependencies/artifacts have separate terms.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/meta-models/muse-inference/blob/2593f4f4ffe11e0786decd688aa620b3f4abf5c8/models.yaml",
          "claim": "Pinned Glimmer 1.5 CUDA variant minimum/maximum compute capability; text and vision INT4 minimum SM80 and NVFP4 requires SM120.",
          "reviewedAt": "2026-12-25"
        },
        {
          "url": "https://github.com/meta-models/muse-inference/releases",
          "claim": "Latest release lookup did not resolve to a stable tagged release; not evidence that no versions exist.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Muse-family launcher/server backed by ExecuTorch and native kernels. macOS26.2+ Apple, Linux x64 glibc2.34+/CUDA13.2 or ROCm10.0; Pinned Glimmer 1.5 INT4 CUDA text and vision variants declare min SM80, NVFP4 SM120 only. Named loopback protocol metadata only; no native identity or execution. Large 30B model fit not established; avoid counting as separate lineage."
    },
    {
      "id": "openai-compatible",
      "aliases": [
        "openai-api"
      ],
      "displayName": "OpenAI-compatible endpoint",
      "repository": null,
      "category": "endpoint",
      "independence": "transport",
      "underlyingEngines": [],
      "status": "documented",
      "executables": [],
      "packages": [],
      "declared": {
        "platforms": [],
        "architectures": [],
        "backends": [],
        "formats": [],
        "optimizations": []
      },
      "upstream": null,
      "sources": [
        {
          "url": "https://github.com/speccy88/badgr/blob/94f6004c8c8591c6fa6122dd2a0b75b917e95f9a/packages/badgr-local/src/enhanced/engine-profile.js",
          "claim": "Existing attached protocol transport, never proof of managed runtime identity.",
          "reviewedAt": "2026-12-25"
        }
      ],
      "notes": "Endpoint transport does not identify the actual inference engine or hardware; no automatic remote requests or benchmark admission."
    }
  ]
};

const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const nested of Object.values(value)) freeze(nested);
    Object.freeze(value);
  }
  return value;
};
export const ENGINE_CATALOG_SEED = freeze(catalog);
