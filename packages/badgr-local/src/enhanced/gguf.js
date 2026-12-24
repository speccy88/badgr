/** Minimal bounded, metadata-only GGUF reader (v2/v3). No tensor allocation.
 * Reads only header KV entries until byte budget is reached. Never executes model code.
 */
import fs from 'node:fs/promises';
const SIZE = {0:1,1:1,2:2,3:2,4:4,5:4,6:4,7:1,10:8,11:8,12:8};
export async function readGgufMetadata(file, options={}) {
  const h=await fs.open(file,'r');
  try{return await readBoundedGgufMetadata(h,options);}
  finally{await h.close();}
}
export async function readBoundedGgufMetadata(h,{maxBytes=16*1024*1024,maxEntries=100000}={}) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes<24 || maxBytes>64*1024*1024) throw new Error('invalid GGUF read budget');
    const before=await h.stat();
    if(!before.isFile())throw new Error('GGUF metadata source must be a regular file');
    const limit=Math.min(before.size,maxBytes);
    // Typical headers are much smaller than the 64 MiB maximum-capacity
    // ceiling. Read each prefix once and grow only on an actual truncation.
    const sizes=[1,4,16,64].map(n=>Math.min(limit,n*1024*1024)).filter((n,i,a)=>a.indexOf(n)===i);
    let bytes=Buffer.alloc(0),bytesRead=0,parsed;
    for(const size of sizes){
      const next=Buffer.alloc(size);bytes.copy(next);bytes=next;
      while(bytesRead<size){
        const r=await h.read(bytes,bytesRead,size-bytesRead,bytesRead);
        if(!r.bytesRead)throw new Error('GGUF metadata source truncated while reading');
        bytesRead+=r.bytesRead;
      }
      parsed=parseGgufBuffer(bytes,{maxEntries});
      if(parsed.complete||!/outside bounded header/.test(parsed.warning??''))break;
    }
    const after=await h.stat();
    if(after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ino!==before.ino||after.dev!==before.dev)throw new Error('GGUF metadata source changed while reading');
    return parsed;
}

export function parseGgufBuffer(b,{maxEntries=100000}={}){
    const bytesRead=b.length;let p=0;
    const need=n=>{if(!Number.isSafeInteger(n)||n<0||p+n>b.length) throw new Error('GGUF metadata outside bounded header');};
    function u32(){need(4);const n=b.readUInt32LE(p);p+=4;return n;}
    function u64(){need(8);const n=b.readBigUInt64LE(p);p+=8;if(n>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('GGUF integer too large');return Number(n);}
    function str(keep=true){const n=u64();need(n);const s=keep?b.toString('utf8',p,p+n):null;p+=n;return s;}
    function val(t,keep,depth=0){
      if(depth>3)throw new Error('GGUF excessive array nesting');
      if(t===8)return str(keep);
      if(t===9){const item=u32(),n=u64();if(n>100000000)throw new Error('GGUF oversized array');
        if(!keep&&SIZE[item]){need(n*SIZE[item]);p+=n*SIZE[item];return null;}
        if(keep&&n>4096)keep=false;
        const a=keep?[]:null;
        for(let i=0;i<n;i++){const v=val(item,keep,depth+1);if(keep)a.push(v);}return a;}
      const s=SIZE[t];if(!s)throw new Error('unknown GGUF type');need(s);
      let v=null;if(keep){switch(t){case 0:v=b.readUInt8(p);break;case 1:v=b.readInt8(p);break;case 2:v=b.readUInt16LE(p);break;case 3:v=b.readInt16LE(p);break;case 4:v=b.readUInt32LE(p);break;case 5:v=b.readInt32LE(p);break;case 6:v=b.readFloatLE(p);break;case 7:v=!!b.readUInt8(p);break;case 10:case 11:{const a=t===10?b.readBigUInt64LE(p):b.readBigInt64LE(p);v=Number.isSafeInteger(Number(a))?Number(a):null;break;}case 12:v=b.readDoubleLE(p);break;}}
      p+=s;return v;
    }
    if(b.toString('ascii',0,4)!=='GGUF')throw new Error('invalid GGUF magic');p=4;
    const version=u32();if(![2,3].includes(version))throw new Error('unsupported GGUF version or endian');
    const tensors=u64(),count=u64();if(count>maxEntries)throw new Error('too many GGUF metadata entries');
    const kv=Object.create(null);let complete=true,warning=null;
    for(let i=0;i<count;i++){
      try{const key=str(),type=u32();
        const keep=/^general\.|^split\.|^tokenizer\.chat_template$|\.(block_count|embedding_length|context_length|expert_count|expert_used_count|nextn_predict_layers|vocab_size|attention\.(head_count(_kv)?|key_length|value_length|sliding_window(_pattern)?|key_length_swa|value_length_swa)|shortconv\.l_cache|input_layer_count|recurrent_layer_count|output_layer_count|num_loops|layer_pattern|recurrent_kv_cache_mode|loop_conditioning\.max_loops|ssm\.(conv_kernel|inner_size|state_size|time_step_rank|group_count|householder_count))$/.test(key);
        // Record tokenizer vocabulary cardinality without retaining token strings.
        // A bounded peek is safe: val() still validates/skips the array itself.
        if(key==='tokenizer.ggml.tokens'&&type===9&&p+12<=b.length){
          const n=b.readBigUInt64LE(p+4);
          if(n>0n&&n<=100000000n)kv['tokenizer.ggml.tokens.count']=Number(n);
        }
        const value=val(type,keep);if(keep)kv[key]=value;
      }catch(e){complete=false;warning=e.message;break;}
    }
    return {version,tensors,kv,complete,warning,bytesRead};
}

export function fromGguf(metadata) {
  const kv=metadata?.kv??{}, architecture=kv['general.architecture']??null;
  const p=k=>kv[architecture+'.'+k]??null;
  const lfm3=architecture==='lfm3',heads=p('attention.head_count_kv'),swa=p('attention.sliding_window_pattern'),layerTypes=lfm3&&Array.isArray(heads)&&Array.isArray(swa)&&heads.length===p('block_count')&&swa.length===heads.length?heads.map((h,i)=>h===0?'recurrent':swa[i]===true||swa[i]===1?'sliding':'full'):null;
  return { architecture, layers:p('block_count'), hiddenSize:p('embedding_length'),
    attentionHeads:p('attention.head_count'), kvHeads:p('attention.head_count_kv'),
    keyHeadDim:p('attention.key_length'), valueHeadDim:p('attention.value_length'),
    keyHeadDimSwa:p('attention.key_length_swa'), valueHeadDimSwa:p('attention.value_length_swa'),
    contextLength:p('context_length'),vocabSize:p('vocab_size')??kv['tokenizer.ggml.tokens.count']??null, slidingWindow:p('attention.sliding_window'), slidingWindowPattern:p('attention.sliding_window_pattern'),
    experts:p('expert_count'), activeExperts:p('expert_used_count'),
    chatTemplate:typeof kv['tokenizer.chat_template']==='string'?'declared':null,
    ...(lfm3?{shortconvCacheLength:p('shortconv.l_cache'),layerTypes}:{}),...(architecture==='dory2'?{doryInputLayers:p('input_layer_count'),doryRecurrentLayers:p('recurrent_layer_count'),doryOutputLayers:p('output_layer_count'),doryDefaultLoops:p('num_loops'),doryLayerPattern:p('layer_pattern'),doryDefaultKvMode:p('recurrent_kv_cache_mode'),doryMaxLoops:p('loop_conditioning.max_loops'),dorySsmConvKernel:p('ssm.conv_kernel'),dorySsmInnerSize:p('ssm.inner_size'),dorySsmStateSize:p('ssm.state_size'),dorySsmTimeStepRank:p('ssm.time_step_rank'),dorySsmGroupCount:p('ssm.group_count'),dorySsmHouseholderCount:p('ssm.householder_count')}:{}), recurrentStateBytes:null, metadataSource:'gguf-header', metadataComplete:metadata?.complete===true };
}

/** Transformer / MLX config metadata. Treat layer-type metadata as authoritative only if it explicitly names full/SWA. */
export function fromConfig(raw={}) {
  const c=raw.text_config??raw;
  const headDim=c.head_dim??(c.hidden_size&&c.num_attention_heads&&c.hidden_size%c.num_attention_heads===0?c.hidden_size/c.num_attention_heads:null);
  const lfm3=(c.model_type??raw.model_type)==='lfm3',dory2=(c.model_type??raw.model_type)==='dory2';
  const types=Array.isArray(c.layer_types)?c.layer_types.map(t=>lfm3&&t==='conv'?'recurrent':/^full_attention$/.test(t)?'full':/^sliding_attention$/.test(t)?'sliding':/^attention$/.test(t)?'full':'unknown'):null;
  const gemma4=/^gemma4(?:_text)?$/.test(c.model_type??raw.model_type??'');
  // Gemma4 converter writes global_head_dim into attention.key/value_length
  // and head_dim into attention.key/value_length_swa. Unknown global dims
  // are not fabricated from the SWA dimension.
  const globalDim=gemma4?c.global_head_dim??null:null;
  const heads=lfm3&&types?.length===c.num_hidden_layers&&types.every(t=>['recurrent','full','sliding'].includes(t))?types.map(t=>t==='recurrent'?0:c.num_key_value_heads):gemma4&&Number.isInteger(c.num_global_key_value_heads)&&Number.isInteger(c.num_key_value_heads)&&types?.length===c.num_hidden_layers&&types.every(t=>t==='full'||t==='sliding')
    ? types.map(t=>t==='sliding'?c.num_key_value_heads:c.num_global_key_value_heads):c.num_key_value_heads??null;
  return {architecture:c.model_type??raw.model_type??null,layers:c.num_hidden_layers??null,hiddenSize:c.hidden_size??null,
    attentionHeads:c.num_attention_heads??null,kvHeads:heads,
    keyHeadDim:gemma4?globalDim:c.qk_head_dim??headDim,valueHeadDim:gemma4?globalDim:c.v_head_dim??headDim,
    ...(gemma4?{keyHeadDimSwa:headDim,valueHeadDimSwa:headDim,headDimensionSemantics:'global-and-swa-v1'}:{}),
    ...(lfm3?{shortconvCacheLength:c.conv_L_cache??null,slidingWindowPattern:types?.map(t=>t==='sliding')??null}:{}),...(dory2?{doryInputLayers:c.n_input_layers??null,doryRecurrentLayers:c.n_recurrent_layers??null,doryOutputLayers:c.n_output_layers??null,doryDefaultLoops:c.n_recurrent_loops??null,doryLayerPattern:Array.isArray(c.layer_types)&&c.layer_types.every(t=>['linear_attention','full_attention','mlp'].includes(t))?c.layer_types.map(t=>t==='linear_attention'?'M':t==='full_attention'?'*':'-').join(''):null,doryDefaultKvMode:c.recurrent_kv_cache_mode??null,doryMaxLoops:c.loop_conditioning_max_loops??null,dorySsmConvKernel:c.linear_conv_kernel_dim??null,dorySsmInnerSize:Number.isInteger(c.linear_num_value_heads)&&Number.isInteger(c.linear_value_head_dim)?c.linear_num_value_heads*c.linear_value_head_dim:null,dorySsmStateSize:c.linear_key_head_dim??null,dorySsmTimeStepRank:c.linear_num_value_heads??null,dorySsmGroupCount:c.linear_num_key_heads??null,dorySsmHouseholderCount:c.linear_num_householder??null}:{}),contextLength:c.max_position_embeddings??null,vocabSize:c.vocab_size??null, slidingWindow:c.sliding_window??null, layerTypes:types,
    experts:c.num_local_experts??c.num_experts??c.n_routed_experts??null,activeExperts:c.num_experts_per_tok??null,
    quantization:raw.quantization??raw.quantization_config??null,metadataSource:'model-config'};
}
