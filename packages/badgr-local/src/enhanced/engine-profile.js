// Explicit capability registry. No install, arbitrary arguments, or inferred engine support.
const descriptors=Object.freeze({
 'llama.cpp':{managed:true,protocol:'OpenAI-compatible',formats:['gguf'],source:'https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md'},
 'mlx-lm':{managed:true,protocol:'OpenAI-compatible',formats:['mlx'],source:'https://github.com/ml-explore/mlx-lm'},
 'ollama':{managed:false,protocol:'Ollama native',formats:['ollama'],source:'https://github.com/ollama/ollama'},
 'openai-compatible':{managed:false,protocol:'OpenAI-compatible',formats:[],source:null},
});
const roadmap=Object.freeze({
 splash:{source:'https://github.com/IncoAI/splash',managed:false,reason:'Apple M3+ specialized DFlash2 runtime; not verified by Badgr'},
 sushi:{source:'https://github.com/beamivalice/sushi',managed:false,reason:'STQ/EXL3 and SSD expert/table streaming; no verified managed adapter'},
 colibri:{source:'https://github.com/JustVugg/colibri',managed:false,reason:'Hierarchical GPU/RAM/NVMe weights; incompatible with strict GPU-only policy'},
 omlx:{source:'https://github.com/jundot/omlx',managed:false,reason:'Tiered SSD KV cache; no verified managed adapter'},
 'mlx-dspark':{source:'https://github.com/ARahim3/mlx-dspark',managed:false,reason:'DSpark/DFlash drafters; no verified managed adapter'},
 exllamav3:{source:'https://github.com/turboderp-org/exllamav3',managed:false,reason:'EXL3 GPU runtime; requires separate artifact and verified memory-policy adapter'},
 vllm:{source:'https://github.com/vllm-project/vllm',managed:false,reason:'PagedAttention and speculative serving; generic attached API only, no managed launch'},
 sglang:{source:'https://github.com/sgl-project/sglang',managed:false,reason:'Independent KV cache and speculative serving; no managed launch'},
});
const expected=kind=>kind.startsWith('llama.cpp')?'llama.cpp':kind==='mlx'?'mlx-lm':kind==='ollama'?'ollama':'openai-compatible';
export function validateEngineProfile(kind,profile,optimization,{managed=false}={}){
 const id=expected(kind);
 if(profile!==undefined){
  if(!profile||typeof profile!=='object'||Array.isArray(profile)||Object.keys(profile).some(k=>!['id','variantLabel'].includes(k)))throw Error('Invalid engine profile; raw launch arguments are prohibited');
  if(profile.id!==id||!descriptors[profile.id])throw Error('Engine profile is unavailable for this adapter; no fallback');
  if(profile.variantLabel!==undefined&&(typeof profile.variantLabel!=='string'||profile.variantLabel.length>1024))throw Error('Invalid engine variant label');
 }
 const opt=optimization??{mode:'none'};
 if(!opt||typeof opt!=='object'||Array.isArray(opt)||Object.keys(opt).some(k=>!['mode','directory','maxBytes','staticCachePath','staticSha256','retain'].includes(k)))throw Error('Invalid optimization option; arbitrary flags and memory spill are prohibited');
 if(!['none','ngram-cache'].includes(opt.mode))throw Error('Unsupported optimization mode');
 if(opt.mode==='none'&&Object.keys(opt).some(k=>k!=='mode'))throw Error('Optimization parameters require explicit ngram-cache opt-in');
 if(opt.mode==='ngram-cache'&&(!managed||id!=='llama.cpp'))throw Error('SSD n-gram optimization requires an owned llama.cpp executable; no endpoint or alternative-engine emulation');
 return {engine:{id,...descriptors[id],variantLabel:profile?.variantLabel??null},optimization:opt};
}
function hasFlag(help,flag){return new RegExp('(?:^|[\\s,])'+flag.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=[\\s,=]|$)','m').test(help);}
export const legacyDynamicUnsupported=version=>/(?:^|\s)8680(?:\s|$)|15f786e/i.test(String(version??''));
export function installedEngineCapabilities(engine,help=''){
 const llama=engine.id==='llama.cpp';
 // The enum must be explicitly advertised, not inferred from a flag name or another engine.
 const spec=llama&&hasFlag(help,'--spec-type')&&help.split('\n').some((line,i,lines)=>line.includes('--spec-type')&&/\bngram-cache\b/i.test(lines.slice(i,i+8).join(' ')));
 return {...engine,optimizations:{ngramCache:{static:!!(spec&&hasFlag(help,'--lookup-cache-static')),dynamic:!!(spec&&hasFlag(help,'--lookup-cache-dynamic'))&&!legacyDynamicUnsupported(engine.version),dynamicAdvertised:!!(spec&&hasFlag(help,'--lookup-cache-dynamic')),dynamicBlocker:legacyDynamicUnsupported(engine.version)?'Build 8680 does not implement dynamic lookup persistence':null,mode:'SSD-sourced/persisted lookup cache; in-memory decoding, not GPU-memory expansion'},diskPromptCache:{advertised:llama&&hasFlag(help,'--cache-disk')&&hasFlag(help,'--cache-disk-max-size'),enabled:false,reason:'Server may transiently exceed its configured disk limit; not enabled by strict byte-cap policy'},weightSpill:{enabled:false,reason:'Discrete VRAM spill prohibited'}}};
}
export function engineRegistry(){return {registered:descriptors,roadmap};}
export function strictCudaDeviceArgs(help,deviceList,config){
 const heading=String(deviceList??'').split(/\r?\n/);const start=heading.findIndex(l=>/^\s*Available devices\s*:\s*$/i.test(l));
 const names=[];
 if(start>=0)for(const line of heading.slice(start+1)){const m=/^\s*([A-Za-z][A-Za-z0-9_-]*)\s*:/.exec(line);if(!m)break;if(/^CUDA\d+$/i.test(m[1]))names.push(m[1]);}
 if(names.length!==1)throw Error('Strict CUDA requires exactly one explicit detected CUDA device');
 if(!hasFlag(help,'--device')||!['--n-gpu-layers','--gpu-layers','-ngl'].some(f=>hasFlag(help,f)))throw Error('Strict CUDA requires installed --device and GPU-layer options');
 if(config.gpuLayers===0||config.splitMode&&config.splitMode!=='none'||config.tensorSplit!==undefined)throw Error('Strict single-device CUDA rejects CPU offload and tensor splitting');
 // llama.cpp auto-fit may alter unset memory settings; disable explicitly when supported.
 // Forks can default to warning/error-only logging. Explicitly request the
 // installed engine's diagnostic evidence without relaxing residency checks.
 const verbosity=['--log-verbosity','--verbosity','-lv'].find(f=>hasFlag(help,f));
 return ['--device',names[0],...(verbosity?[verbosity,'4']:[]),...(hasFlag(help,'--fit')?['--fit','off']:[]),...(hasFlag(help,'--lazy-mode')?['--lazy-mode','off']:[])];
}
export function strictCudaResidency(log){
 const text=String(log??''),m=[...text.matchAll(/offloaded\s+(\d+)\s*\/\s*(\d+)\s+layers to GPU/gi)].at(-1);
 if(m&&Number(m[1])!==Number(m[2]))return {state:'rejected',reason:'GPU layer offload incomplete'};
 // CPU_Mapped is the mmap file view, not proof of active CPU weight allocation.
 // Host KV residency or explicit non-mapped CPU model storage is incompatible.
 if(/\b(?:CPU(?:_Mapped)?|CUDA_Host)\s+KV\s+buffer\s+size\s*=\s*(?:[1-9]\d*|0\.\d*[1-9])/i.test(text))return {state:'rejected',reason:'KV allocated in host memory'};
 if(/\b(?:CPU|CUDA_Host)\s+model\s+buffer\s+size\s*=\s*(?:[1-9]\d*|0\.\d*[1-9])/i.test(text))return {state:'rejected',reason:'Non-mapped tensor weights allocated in host memory'};
 if(/(?:fall(?:ing)? back|fallback)\s+(?:to\s+)?CPU|CUDA.*(?:out of memory|allocation failed)/i.test(text))return {state:'rejected',reason:'GPU allocation/fallback error'};
 const cudaKv=/\bCUDA\d+\s+KV\s+buffer\s+size\s*=\s*(?:[1-9]\d*|0\.\d*[1-9])/i.test(text);
 const cudaModel=/\bCUDA\d+\s+model\s+buffer\s+size\s*=\s*(?:[1-9]\d*|0\.\d*[1-9])/i.test(text);
 if(m&&Number(m[1])>0&&Number(m[1])===Number(m[2])&&cudaKv&&cudaModel)return {state:'verified',reason:'Complete layer offload and CUDA model/KV allocations observed; CPU-mapped file view is permitted'};
 return {state:'unknown',reason:'Awaiting complete layer offload plus CUDA model/KV buffer evidence'};
}
