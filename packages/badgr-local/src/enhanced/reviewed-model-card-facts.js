// SPDX-License-Identifier: Apache-2.0
// Reviewed explicit statements from immutable public model cards. Each entry
// is limited to the exact revision reviewed; no inherited or guessed claims.
const facts=Object.freeze({
 "Nanbeige/Nanbeige4.3-3B@1839e48bbb22c1991b1b7ff53122a26d981fc82d": {
  "cardSha256": "d1b853ff81137c65fe5cb76926de3ff18bf3abcfac3aa99d85a952e94d66597e",
  "releaseDate": null,
  "checkpointRole": "post-trained",
  "operations": [
   "fine-tuning",
   "distillation",
   "reasoning"
  ],
  "relationships": [
   {
    "parentRepo": "Nanbeige/Nanbeige4.2-3B",
    "parentRevision": null,
    "relation": "fine-tuned"
   },
   {
    "parentRepo": "Nanbeige/Nanbeige4.3-33B",
    "parentRevision": null,
    "relation": "distillation-teacher"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "Nanbeige/Nanbeige4.3-33B@df919e1e2cf077a22204c78b6c826bf3db18bc08": {
  "cardSha256": "964930c76fbf9566d47f23df08370073435cf66131d261256843350a5c8a83c2",
  "releaseDate": null,
  "checkpointRole": "teacher",
  "operations": [
   "fine-tuning"
  ],
  "relationships": [
   {
    "parentRepo": "Nanbeige/Nanbeige4.3-33B-Base",
    "parentRevision": null,
    "relation": "fine-tuned"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "Nanbeige/Nanbeige4.3-33B-Base@e061adde974ffea8cd3586ae43d08ac640afe56e": {
  "cardSha256": "34d905568d6800f9a51b92d2b1e59457190a9c41a81178a19b69fe189f4d9cf1",
  "releaseDate": null,
  "checkpointRole": "base",
  "operations": [],
  "relationships": [],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "Nanbeige/Nanbeige4.3-33B-INT4@d834b414cf1c47e42640de33c147b7cf8a9321ef": {
  "cardSha256": "6b79a2afe1db8fa7c703630bbee6b30016c8e83723442bad7236730293a4d93f",
  "releaseDate": null,
  "checkpointRole": "quantized",
  "operations": [
   "quantization-aware-training",
   "distillation",
   "reinforcement-learning"
  ],
  "relationships": [
   {
    "parentRepo": "Nanbeige/Nanbeige4.3-33B",
    "parentRevision": null,
    "relation": "quantized"
   },
   {
    "parentRepo": "Nanbeige/Nanbeige4.3-33B",
    "parentRevision": null,
    "relation": "distillation-teacher"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "nvidia/Nemotron-Labs-Cascade-3-30B-A3B@382ac0c782af4bf77e1648df08cbfd219b99dcf1": {
  "cardSha256": "14d7eb68ad7e524a0a10151ae0022aa77c7b35f1bf03569889edd4a3d3d70c78",
  "releaseDate": null,
  "checkpointRole": "post-trained",
  "operations": [
   "fine-tuning",
   "reasoning"
  ],
  "relationships": [
   {
    "parentRepo": "nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-Base-BF16",
    "parentRevision": null,
    "relation": "fine-tuned"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "nvidia/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-BF16@a9904d24bcc1d289a1950fa9d2b978c47cf903b9": {
  "cardSha256": "5d9d96d2f2b154d72625d39628a011e39e0477ffb99e45967eefe4cfd269b928",
  "releaseDate": "2026-08-11",
  "checkpointRole": "post-trained",
  "operations": [
   "reinforcement-learning",
   "reasoning",
   "multi-token-prediction"
  ],
  "relationships": [],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "nvidia/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-NVFP4@bee7596271d1495f6992ae224aefde4410e816b8": {
  "cardSha256": "2f448de84ee82c38c1f5e3a96bd7e5c37d5cc9bea753f7704e557857295fc139",
  "releaseDate": "2026-08-11",
  "checkpointRole": "quantized",
  "operations": [
   "quantization",
   "reasoning",
   "multi-token-prediction"
  ],
  "relationships": [],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-BF16@45cdd367821cb229f1484dfa665954f738f710dc": {
  "cardSha256": "5b6689e7b829b0e79a78802b9581c6c01529a23f87b39925e0b57f3eaeacbfac",
  "releaseDate": "2026-10-23",
  "checkpointRole": "post-trained",
  "operations": [
   "fine-tuning"
  ],
  "relationships": [
   {
    "parentRepo": "google/gemma-4-E4B-it",
    "parentRevision": null,
    "relation": "fine-tuned"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-4GB@f42033d1f1cbbb6c01610ee05d33644e7a611f49": {
  "cardSha256": "8a06cc67a204a173512f631b7eb8325c220236c543ee5007ecbecddeec272b20",
  "releaseDate": "2026-10-23",
  "checkpointRole": "quantized",
  "operations": [
   "quantization"
  ],
  "relationships": [
   {
    "parentRepo": "nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-BF16",
    "parentRevision": null,
    "relation": "quantized"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "prism-ml/Ternary-Bonsai-2.5-27B-GGUF@28a7093cc25bc151cc2b284c5570f12ce343fdcf": {
  "cardSha256": "85d142d04266850043e5d27bcf692e49c83f5ababa9b62b55500e690737162b3",
  "releaseDate": null,
  "checkpointRole": "quantized",
  "operations": [
   "quantization",
   "reasoning"
  ],
  "relationships": [
   {
    "parentRepo": "Qwen/Qwen3.8-27B",
    "parentRevision": null,
    "relation": "quantized"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "LiquidAI/LFM3-1.7B@f72dfe953f534820b0cbbbff63b003fd2d43ced5": {
  "cardSha256": "a8b81d3167d5bcdd7370e1c865e88c480b54175e4f039bfefda43cb10293c81f",
  "releaseDate": null,
  "checkpointRole": "post-trained",
  "operations": [
   "fine-tuning",
   "distillation",
   "reinforcement-learning"
  ],
  "relationships": [
   {
    "parentRepo": "LiquidAI/LFM3-1.7B-Base",
    "parentRevision": null,
    "relation": "fine-tuned"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "LiquidAI/LFM3-1.7B-Base@9078183e52eccec520d59cbd482ab1562709634e": {
  "cardSha256": "5ec78f25191991595f94b584df8a96b41704f683cef122950550be9bebe704f0",
  "releaseDate": null,
  "checkpointRole": "base",
  "operations": [],
  "relationships": [],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "LiquidAI/LFM3-Omni-2B@481be81f08f3a8f6bec402b3f413a8f07fa9f660": {
  "cardSha256": "8d9b198b0422af7f17fc2ab92eb850310e7193774bc995ec24d91a39e4fe5fd3",
  "releaseDate": null,
  "checkpointRole": "post-trained",
  "operations": [
   "fine-tuning"
  ],
  "relationships": [],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "google/gemma-4-E2B-it-qat-q4_0-gguf@675cff42a74c774d6cb76f76d8eacb49b48c9b93": {
  "cardSha256": "942e93b96c2f7f2b5fdd8d5578f0f1215e4a354f12e202999b4fbc864bb02ef5",
  "releaseDate": null,
  "checkpointRole": "quantized",
  "operations": [
   "quantization-aware-training"
  ],
  "relationships": [
   {
    "parentRepo": "google/gemma-4-E2B-it-qat-q4_0-unquantized",
    "parentRevision": null,
    "relation": "quantized"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "google/gemma-4-E4B-it-qat-q4_0-gguf@4b4a2c1d584be7264f87aac328a1bc739ce81b6c": {
  "cardSha256": "6c8dbc23d482d76d6a02e6804941fae6dccdcd20e6372c26e4dec35e21348607",
  "releaseDate": null,
  "checkpointRole": "quantized",
  "operations": [
   "quantization-aware-training"
  ],
  "relationships": [
   {
    "parentRepo": "google/gemma-4-E4B-it-qat-q4_0-unquantized",
    "parentRevision": null,
    "relation": "quantized"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "google/gemma-4-26B-A4B-it@4d7ae4984b7db7de8f8457170b3f1a419ee76d52": {
  "cardSha256": "4f463225c4fe49ec120115b0f9bb6713ff1556293a909903ffdae3df7bf974da",
  "releaseDate": null,
  "checkpointRole": "post-trained",
  "operations": [
   "fine-tuning"
  ],
  "relationships": [
   {
    "parentRepo": "google/gemma-4-26B-A4B",
    "parentRevision": null,
    "relation": "fine-tuned"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "zai-org/GLM-5.3-BF16@abf42e6c0e53bc29a875511301e7b7fcd220315b": {
  "cardSha256": "9bdaa8b83a653f3ccac2a140d1c3880929d6f16e4a2b38d03e358b9fad0ee95f",
  "releaseDate": null,
  "checkpointRole": "post-trained",
  "operations": [
   "fine-tuning",
   "reasoning"
  ],
  "relationships": [
   {
    "parentRepo": "zai-org/GLM-5.2",
    "parentRevision": null,
    "relation": "same-training-base-as"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "deepseek-ai/DeepSeek-V4.1-Flash-1214@1589ebaad349c28fa53ee02584ff0b48c1728522": {
  "cardSha256": "7bbd2351cfab0b658fa449b00d7a8c6b776484cf4dcd7cafc08924a972945263",
  "releaseDate": null,
  "checkpointRole": "updated-release",
  "operations": [],
  "relationships": [
   {
    "parentRepo": "deepseek-ai/DeepSeek-V4.1-Flash",
    "parentRevision": null,
    "relation": "builds-on"
   },
   {
    "parentRepo": "deepseek-ai/DeepSeek-V4.1-Flash-1017",
    "parentRevision": null,
    "relation": "builds-on"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "Qwen/Qwen4-35B-A3B@c93e56b88723044caa5fb44d752795e41f7a0cc8": {
  "cardSha256": "eed00fb5a379276532f6441312e56ef0d80d1c51d429e72a1438cec40048db42",
  "releaseDate": null,
  "checkpointRole": "post-trained",
  "operations": [
   "reasoning",
   "multi-token-prediction"
  ],
  "relationships": [],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "Qwen/Qwen4-35B-A3B-FP8@96ea0a8503cae69ab63ba4710bce595e50d2998e": {
  "cardSha256": "0d324de58a8376448b1c65e13dc3a8032e1e1a31b45180d284053f6fb99b7727",
  "releaseDate": null,
  "checkpointRole": "quantized",
  "operations": [
   "quantization",
   "reasoning",
   "multi-token-prediction"
  ],
  "relationships": [
   {
    "parentRepo": "Qwen/Qwen4-35B-A3B",
    "parentRevision": null,
    "relation": "quantized"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "ukisai/Swift-Qwen4-35B-A3B@1b5a2e9eaf9d57d36a89038e9dfcf17cf603e10f": {
  "cardSha256": "bcc5bf8002fdcd6d5867dad8a531a4c4649d0f90907be25cf6463f3f2063ddae",
  "releaseDate": null,
  "checkpointRole": "post-trained",
  "operations": [
   "fine-tuning",
   "distillation",
   "reasoning"
  ],
  "relationships": [
   {
    "parentRepo": "Qwen/Qwen4-35B-A3B",
    "parentRevision": null,
    "relation": "fine-tuned"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "ukisai/Swift-Qwen4-35B-A3B-FP8@b26b57950f05e9163fd106080b3f1fe1cb29b83a": {
  "cardSha256": "f26ceab1c9840a826223bd1213414fbf420f3103bd824414820ed87aaf247211",
  "releaseDate": null,
  "checkpointRole": "quantized",
  "operations": [
   "quantization",
   "distillation",
   "reasoning"
  ],
  "relationships": [
   {
    "parentRepo": "ukisai/Swift-Qwen4-35B-A3B",
    "parentRevision": null,
    "relation": "quantized"
   },
   {
    "parentRepo": "Qwen/Qwen4-35B-A3B-FP8",
    "parentRevision": null,
    "relation": "builds-on"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "Nanbeige/Nanbeige4.3-3B-GGUF@fe50591c889c2beeb957f0bc39a9bec23783846f": {
  "cardSha256": "e1b92c23a16aea1c3378c2b50762f6879dc49bd71a4005eb06796267c06721fa",
  "releaseDate": null,
  "checkpointRole": "quantized",
  "operations": [
   "quantization"
  ],
  "relationships": [
   {
    "parentRepo": "Nanbeige/Nanbeige4.3-3B",
    "parentRevision": null,
    "relation": "quantized"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-BF16@d6a003a0790b0bf3b9b03a3b3f9e452b4b50d5be": {
  "cardSha256": "4ea414881133b638b64a690976320c070fd39eae96aa31fa939844f46661b778",
  "releaseDate": "2026-12-22",
  "checkpointRole": "post-trained",
  "operations": [
   "reinforcement-learning",
   "reasoning"
  ],
  "relationships": [],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 },
 "netprojects/Nemotron-Labs-Dory2.0-4B-GGUF@5f4c3ff3cbfacf3e965e1728b6901357b083245f": {
  "cardSha256": "d720966c8b4023f2a628b10a2e64a311cc5f98abb219d5e7e9af878be6e331a4",
  "releaseDate": null,
  "checkpointRole": "quantized",
  "operations": [
   "quantization"
  ],
  "relationships": [
   {
    "parentRepo": "nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-BF16",
    "parentRevision": null,
    "relation": "quantized"
   }
  ],
  "source": "reviewed-immutable-publisher-card",
  "measured": false
 }
});
export function reviewedModelCardFacts(repo,revision){const p=facts[repo+'@'+revision];return p?structuredClone(p):null;}
