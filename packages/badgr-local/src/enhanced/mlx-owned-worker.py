#!/usr/bin/env python3
"""Owned direct MLX-LM worker. Explicit local artifacts only, no HTTP/server.
No native launch authority here: the parent must arm its hardware watchdog.
"""
import argparse, importlib.metadata as md, inspect, json, math, os, pathlib, platform, random, sys, time

def fail(message): raise ValueError(message)
def require(ok, message):
    if not ok: fail(message)
def bounded_number(v, positive=False):
    return float(v) if type(v) in (float,int) and math.isfinite(v) and (v>0 if positive else v>=0) else None

def emit(data):
    print(json.dumps(data,ensure_ascii=True,allow_nan=False,separators=(',',':')),flush=True)

def recv():
    line=sys.stdin.buffer.readline(262145)
    require(line and line.endswith(b'\n') and len(line)<=262144,'bounded request required')
    obj=json.loads(line)
    require(type(obj) is dict,'object request required')
    return obj

def metadata(venv):
    require(venv and pathlib.Path(sys.prefix).resolve()==pathlib.Path(venv).resolve() and sys.prefix!=sys.base_prefix,'exact isolated virtual environment required')
    require(sys.platform=='darwin' and platform.machine()=='arm64','native Apple Silicon required')
    return {'python':platform.python_version(),'mlx':md.version('mlx'),'mlxLm':md.version('mlx-lm'),'platform':'darwin-arm64'}

def bad_custom(value):
    if isinstance(value,dict): return any((k in ('auto_map','model_file','custom_pipelines') and v) or bad_custom(v) for k,v in value.items())
    if isinstance(value,list): return any(bad_custom(v) for v in value)
    return False

def read_config(root):
    c=json.loads((root/'config.json').read_text());t=json.loads((root/'tokenizer_config.json').read_text())
    require(not bad_custom(c) and not bad_custom(t),'custom model/tokenizer code unsupported')
    require(c.get('model_type') in ('llama','mistral','qwen2','qwen3'),'model family unverified for this adapter')
    require(not any(k in c for k in ('vision_config','audio_config','multimodal_config','text_config')),'non-text model unsupported')
    q=c.get('quantization');ctx=c.get('max_position_embeddings');vocab=c.get('vocab_size')
    require(type(q) is dict and type(q.get('bits')) is int and q['bits'] in (2,3,4,5,6,8) and type(q.get('group_size')) is int and q['group_size'] in (32,64,128) and q.get('mode','affine')=='affine','explicit affine quantization required')
    require(type(ctx) is int and 32<=ctx<=1048576 and type(vocab) is int and 32<=vocab<=1048576,'verified context/vocab required')
    return {'modelType':c['model_type'],'quantizationBits':q['bits'],'groupSize':q['group_size'],'quantizationMode':'affine','modelContextTokens':ctx,'vocabSize':vocab}

def check_api(load,stream,step,sampler):
    lp=inspect.signature(load).parameters;sp=inspect.signature(stream).parameters;gp=inspect.signature(step).parameters;mp=inspect.signature(sampler).parameters
    require('return_config' in lp and 'tokenizer_config' in lp and 'max_tokens' in sp and 'sampler' in gp and any(x.kind==x.VAR_KEYWORD for x in sp.values()) and all(k in mp for k in ('temp','top_p','top_k','min_p')),'installed MLX-LM API lacks exact supported contract')
    return lp

def run(native,request,model,tokenizer,meta,context):
    mx,stream_generate,make_sampler=native
    allowed={'id','op','seed','maxTokens','temperature','topP','topK','minP','messages','promptTokens'}
    require(not set(request)-allowed,'unsupported request field')
    rid=request.get('id');op=request.get('op');max_tokens=request.get('maxTokens');seed=request.get('seed')
    require(type(rid) is str and 1<=len(rid)<=64 and op in ('generate','benchmark') and type(max_tokens) is int and 1<=max_tokens<=4096 and type(seed) is int and 0<=seed<2147483647,'invalid bounded request')
    temp=request.get('temperature',0);top_p=request.get('topP',1);top_k=request.get('topK',0);min_p=request.get('minP',0)
    require(type(temp) in (int,float) and 0<=temp<=2 and type(top_p) in (int,float) and 0<top_p<=1 and type(top_k) is int and 0<=top_k<=10000 and type(min_p) in (int,float) and 0<=min_p<=1,'unsupported sampling values')
    mx.random.seed(seed)
    if op=='benchmark':
        n=request.get('promptTokens');require(type(n) is int and n>0 and 'messages' not in request and n+max_tokens<=context,'invalid synthetic token lengths')
        rng=random.Random(seed);prompt=[rng.randrange(meta['vocabSize']) for _ in range(n)]
    else:
        messages=request.get('messages');require('promptTokens' not in request and type(messages) is list and 1<=len(messages)<=64 and all(type(m) is dict and set(m)=={'role','content'} and m['role'] in ('system','user','assistant') and type(m['content']) is str for m in messages),'text-only messages required')
        require(sum(len(m['content'].encode()) for m in messages)<=65536,'message byte cap')
        prompt=tokenizer.apply_chat_template(messages,tokenize=True,add_generation_prompt=True)
        require(type(prompt) is list and all(type(i) is int and 0<=i<meta['vocabSize'] for i in prompt),'tokenizer prompt format unsupported')
    require(0<len(prompt) and len(prompt)+max_tokens<=context,'context budget exceeded')
    sampler=make_sampler(temp=temp,top_p=top_p,top_k=top_k,min_p=min_p)
    started=time.perf_counter();first=None;last=None;text=[];text_bytes=0
    for packet in stream_generate(model,tokenizer,prompt,max_tokens=max_tokens,sampler=sampler):
        if first is None:first=(time.perf_counter()-started)*1000
        last=packet;part=packet.text;require(type(part) is str,'unsupported native text packet')
        text_bytes+=len(part.encode());require(text_bytes<=262144,'output byte cap');text.append(part)
    elapsed=(time.perf_counter()-started)*1000
    require(last is not None and type(last.prompt_tokens) is int and last.prompt_tokens==len(prompt) and type(last.generation_tokens) is int and 0<=last.generation_tokens<=max_tokens and last.finish_reason in ('stop','length'),'native token/finish evidence unavailable')
    require(last.finish_reason!='length' or last.generation_tokens==max_tokens,'native length evidence inconsistent')
    emit({'type':'result','id':rid,'text':''.join(text) if op=='generate' else '', 'promptTokens':last.prompt_tokens,'outputTokens':last.generation_tokens,'promptTokensPerSecond':bounded_number(last.prompt_tps,True),'generationTokensPerSecond':bounded_number(last.generation_tps,True),'mlxReportedPeakMemoryGB':bounded_number(last.peak_memory),'ttftMs':first,'elapsedMs':elapsed,'finishReason':last.finish_reason,'matchedTokenLengths':op=='benchmark' and last.prompt_tokens==request.get('promptTokens') and last.generation_tokens==max_tokens})

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--probe',action='store_true');parser.add_argument('--expected-venv',required=True);parser.add_argument('--model');parser.add_argument('--context',type=int);a=parser.parse_args()
    m=metadata(a.expected_venv)
    if a.probe: emit({'type':'probe','versions':m,'nativeMetalVerified':False});return
    require(a.model and a.context and 32<=a.context<=32768,'explicit local model/context required')
    root=pathlib.Path(a.model);require(root.is_absolute() and root.resolve(strict=True)==root and root.is_dir(),'canonical model path required')
    c=read_config(root);require(a.context<=c['modelContextTokens'],'context exceeds model limit')
    # Wait for parent guard arm/childStarted check before importing MLX or weights.
    require(recv()=={'op':'load'},'guarded load handshake required')
    import mlx.core as mx
    from mlx_lm import load,stream_generate
    from mlx_lm.generate import generate_step
    from mlx_lm.sample_utils import make_sampler
    lp=check_api(load,stream_generate,generate_step,make_sampler)
    require(mx.metal.is_available(),'Metal unavailable');mx.set_default_device(mx.gpu)
    require(mx.default_device()==mx.gpu or str(mx.default_device()).lower().startswith('device(gpu'),'Metal default device unavailable')
    start=time.perf_counter();kwargs={'return_config':True,'tokenizer_config':{'trust_remote_code':False}}
    if 'trust_remote_code' in lp:kwargs['trust_remote_code']=False
    model,tokenizer,config=load(str(root),**kwargs);mx.eval(model.parameters());require(config.get('model_type')==c['modelType'],'native loaded config differs')
    emit({'type':'ready','versions':m,'format':'mlx-safetensors','model':c,'contextTokens':a.context,'device':'mlx.core.gpu','loadMs':(time.perf_counter()-start)*1000,'nativeMetalVerified':True})
    while True:
        request=recv()
        if request=={'op':'close'}:emit({'type':'closed'});return
        run((mx,stream_generate,make_sampler),request,model,tokenizer,c,a.context)

if __name__=='__main__':
    try:main()
    except BaseException as e:
        # Do not print model path, prompt, token or environment details.
        print('MLX owned worker failed: '+type(e).__name__,file=sys.stderr,flush=True);sys.exit(1)
