# Narrow LFM3 guarded text execution

LFM3 is a hybrid short-convolution and attention architecture, not a dense
transformer. The exact reviewed Liquid AI official Q4_K_M text and VL decoder
GGUF artifacts each have 24 layers (13 convolution, 6 full attention, 5 sliding
attention), hidden dimension 2048, 16 query heads, 4 KV heads on attention
layers, 128-dimensional K/V heads, shortconv length 7, vocabulary 128000 and
256-token SWA. These values came from complete bounded Range reads at the
immutable publisher revisions recorded in `lfm3-capability.js`. A model
configuration or incomplete header is not a substitute for the exact GGUF
header. The text context limit is 262144, VL decoder 128000.

The reviewed native capability is the official upstream Linux x64 CUDA12.8
portable release b13688 (29bf7a1b2), not an arbitrary llama.cpp version. The
detector independently checks the exact release executable and its actual
resolved same-directory libllama.so.1 SHA256 before granting LFM3 capability.
The official source registers LFM3 in `src/llama-arch.cpp`, marks zero per-layer
KV heads as recurrent in `src/models/lfm3.cpp`, and calculates shortconv history
as `n_embd * (n_shortconv_l_cache - 1)` in `src/llama-hparams.cpp`. Hybrid
recurrent state is F32 in `src/llama-model.cpp`. See
[official merged support](https://github.com/ggml-org/llama.cpp/pull/31252) and
[reviewed release](https://github.com/ggml-org/llama.cpp/tree/b13688).

For a single sequence with F16 K/V, attention is conservatively budgeted as
all eleven attention layers at full context rounded up to 256 tokens, not
reduced on the basis of SWA. At context 2048, attention allowance is 46,137,344
bytes and source-derived recurrent state is 638,976 bytes. We reserve another
full recurrent state and 64 MiB hybrid alignment/scratch margin in addition to
the ordinary runtime/weight/logit overhead. This is a conservative estimate,
not an actual measured allocation, and does not relax the configured physical
memory ceiling, disk/host reserve, checksum, device residency or memory watchdog.
Both ordinary fit policies must recheck the exact local header and verified
engine before launch. No cache quantization, multiple sequences, unknown model
artifact or arbitrary fork is admitted by this narrow adapter.

The official VL decoder can be evaluated on text-only Badgr tasks, explicitly
labeled text-only decoder. There is no claim of vision, audio, or multimodal
performance: real vision evaluation additionally requires the pinned matching
projector, independently budgeted memory and actual image fixture protocol.
Dory2 is explicitly unsupported until its distinct looped GDP state and
runtime/source capability have been verified; generic dense KV estimates cannot
authorize a Dory2 launch.
