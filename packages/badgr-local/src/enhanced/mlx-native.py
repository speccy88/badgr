#!/usr/bin/env python3
"""Original local-only MLX measurement harness using public MLX-LM Python API.

Measures actual model-native prefill/decode tokens and peak Metal memory;
does not disable EOS or classify API fixtures as benchmark evidence.
"""
import argparse
import inspect
import json
import math
import os
from pathlib import Path
import random
import sys
import time

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"

def args():
    p = argparse.ArgumentParser()
    p.add_argument("--model", required=True)
    p.add_argument("--prompt-tokens", type=int, default=512)
    p.add_argument("--generation-tokens", type=int, default=128)
    p.add_argument("--repetitions", type=int, default=3)
    p.add_argument("--warmups", type=int, default=1)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--max-kv-size", type=int)
    p.add_argument("--kv-bits", type=int)
    p.add_argument("--prefill-step-size", type=int)
    a = p.parse_args()
    if not (1 <= a.prompt_tokens <= 131072 and 1 <= a.generation_tokens <= 131072
            and 1 <= a.repetitions <= 20 and 0 <= a.warmups <= 10 and 0 <= a.seed < 2147483647):
        p.error("Requested benchmark is out of bounds.")
    return a

def check_model(p):
    if not p.is_absolute() or not p.is_dir():
        raise ValueError("Existing absolute local model directory required.")
    for name in ("config.json", "tokenizer_config.json"):
        f = p / name
        if name == "config.json" or f.exists():
            cfg = json.loads(f.read_text())
            if cfg.get("auto_map") or cfg.get("model_file"):
                raise ValueError("Custom model or tokenizer code is not allowed.")

def finite(x):
    return float(x) if isinstance(x, (int, float)) and math.isfinite(x) and x >= 0 else None

def main():
    a = args()
    p = Path(a.model)
    check_model(p)
    import mlx.core as mx
    from mlx_lm import load, stream_generate
    import mlx_lm
    started = time.perf_counter()
    load_kwargs = {"return_config": True, "tokenizer_config": {"trust_remote_code": False}}
    if "trust_remote_code" in inspect.signature(load).parameters:
        load_kwargs["trust_remote_code"] = False
    model, tokenizer, config = load(str(p), **load_kwargs)
    mx.eval(model.parameters())
    load_ms = (time.perf_counter() - started) * 1000
    vocab = config.get("vocab_size") or config.get("text_config", {}).get("vocab_size")
    if not isinstance(vocab, int) or vocab < 2:
        raise ValueError("No verified vocabulary size.")
    generation_kwargs = {}
    sig = inspect.signature(stream_generate)
    variadic = any(v.kind == v.VAR_KEYWORD for v in sig.parameters.values())
    # stream_generate forwards kwargs to generate_step on some versions.
    from mlx_lm.generate import generate_step
    step_sig = inspect.signature(generate_step)
    for opt in ("max_kv_size", "kv_bits", "prefill_step_size"):
        v = getattr(a, opt)
        if v is not None:
            if opt not in sig.parameters and not (variadic and opt in step_sig.parameters):
                raise ValueError(f"Installed MLX-LM does not advertise {opt}.")
            if v <= 0:
                raise ValueError(f"Invalid {opt}.")
            generation_kwargs[opt] = v
    rows=[]
    for trial in range(a.warmups+a.repetitions):
        seed = (a.seed + trial) % 2147483647
        rng = random.Random(seed)
        mx.random.seed(seed)
        # Native numerical synthetic prefill; distinct input for each run avoids cache reuse.
        prompt = [rng.randrange(vocab) for _ in range(a.prompt_tokens)]
        t = time.perf_counter()
        first=None
        last=None
        for packet in stream_generate(model, tokenizer, prompt, max_tokens=a.generation_tokens, **generation_kwargs):
            if first is None:
                first=(time.perf_counter()-t)*1000
            last=packet
        if last is None:
            raise RuntimeError("MLX did not return a generation packet.")
        actual_prompt = getattr(last,"prompt_tokens",None)
        actual_gen = getattr(last,"generation_tokens",None)
        rows.append({
            "seed":seed, "warmup":trial<a.warmups,
            "promptTokens":actual_prompt, "outputTokens":actual_gen,
            "promptTokensPerSecond":finite(getattr(last,"prompt_tps",None)),
            "generationTokensPerSecond":finite(getattr(last,"generation_tps",None)),
            "ttftMs":first, "elapsedMs":(time.perf_counter()-t)*1000,
            "mlxReportedPeakMemoryGB":finite(getattr(last,"peak_memory",None)),
            "matchedTokenLengths":actual_prompt==a.prompt_tokens and actual_gen==a.generation_tokens
        })
    print(json.dumps({"schemaVersion":1,"kind":"mlx-native","mlxLmVersion":getattr(mlx_lm,"__version__",None),"loadMs":load_ms,
                      "settings":{"promptTokens":a.prompt_tokens,"generationTokens":a.generation_tokens,"repetitions":a.repetitions,"warmups":a.warmups,"seed":a.seed,**generation_kwargs},
                      "trials":rows,"source":"MLX-LM stream_generate GenerationResponse fields","metricScope":"native synthetic prompt + generation, EOS respected"}))

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"MLX native benchmark failed: {type(exc).__name__}: {exc}",file=sys.stderr)
        raise SystemExit(1)
