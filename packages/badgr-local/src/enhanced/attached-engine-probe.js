// SPDX-License-Identifier: Apache-2.0
// Metadata GETs only. Do not delegate to the generation adapter or DNS/proxy
// environment; even an advertised loopback protocol is borrowed, not native.
import http from 'node:http';
import https from 'node:https';

const MAX_BODY=2*2**20,MAX_HEADER=16*1024,MAX_MODELS=4096,DEADLINE=5000;
const fail=code=>Object.assign(new Error(code),{probeCode:code});
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);

export function attachedProbeEndpoint(input){
 if(typeof input!=='string'||input.length>2048||/[\s\\]/.test(input)||!/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]{1,5})?(?:\/[^?#]*)?$/i.test(input))throw Error('Explicit literal loopback HTTP(S) endpoint required; localhost is pinned to IPv4 loopback');
 let u;try{u=new URL(input);}catch{throw Error('Invalid loopback endpoint');}
 if(u.username||u.password||u.search||u.hash||!['127.0.0.1','localhost','[::1]'].includes(u.hostname))throw Error('Invalid loopback endpoint');
 // Only fixed metadata paths under the explicitly selected base path.
 const path=u.pathname.replace(/\/$/,'');
 return {protocol:u.protocol,hostname:u.hostname==='[::1]'?'::1':'127.0.0.1',host:u.host,port:u.port||undefined,path,servername:u.hostname==='localhost'?'localhost':undefined};
}

function metadataGet(endpoint,suffix,signal,apiKey){
 return new Promise((resolve,reject)=>{
  const transport=endpoint.protocol==='https:'?https:http;
  const headers={host:endpoint.host,accept:'application/json','accept-encoding':'identity',connection:'close',...(apiKey?{authorization:'Bearer '+apiKey}:{})};
  let req,settled=false,size=0;const parts=[];
  const rejectWith=code=>{if(settled)return;settled=true;parts.length=0;reject(fail(code));req?.destroy();};
  const resolveWith=value=>{if(settled)return;settled=true;parts.length=0;resolve(value);};
  try{
   req=transport.request({protocol:endpoint.protocol,hostname:endpoint.hostname,port:endpoint.port,path:endpoint.path+suffix,method:'GET',agent:false,maxHeaderSize:MAX_HEADER,headers,servername:endpoint.servername,rejectUnauthorized:true,signal},res=>{
    // Install terminal listeners even if we reject headers/status immediately.
    res.on('error',()=>rejectWith('incomplete-response'));
    res.on('aborted',()=>rejectWith('incomplete-response'));
    if(settled){res.destroy();return;}
    if(res.statusCode>=300&&res.statusCode<400)return rejectWith('redirect-denied');
    if(res.statusCode!==200)return rejectWith('http-status');
    const type=res.headers['content-type'],encoding=res.headers['content-encoding'],length=res.headers['content-length'];
    if(typeof type!=='string'||!/^application\/json(?:\s*;[^\r\n]*)?$/i.test(type)||encoding!==undefined&&encoding!=='identity')return rejectWith('unsupported-response');
    if(length!==undefined&&(!/^\d+$/.test(length)||Number(length)>MAX_BODY))return rejectWith('body-limit');
    res.on('data',chunk=>{if(settled)return;size+=chunk.length;if(size>MAX_BODY)return rejectWith('body-limit');parts.push(chunk);});
    res.on('end',()=>{if(settled)return;if(!res.complete||signal.aborted)return rejectWith('incomplete-response');try{const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts));resolveWith(JSON.parse(text));}catch{rejectWith('invalid-json');}});
   });
   req.on('error',e=>rejectWith(e?.code==='HPE_HEADER_OVERFLOW'?'header-limit':'connection-failed'));
   req.end();
  }catch{rejectWith('connection-failed');}
 });
}
function roster(value,key,nameKey,ollama=false){
 if(!object(value)||!Array.isArray(value[key])||value[key].length>MAX_MODELS)throw fail('invalid-model-roster');
 const seen=new Set();let count=0;
 for(const entry of value[key]){
  const name=entry?.[nameKey];
  if(!object(entry)||typeof name!=='string'||!name.trim()||name.length>512||/[\x00-\x1f\x7f]/.test(name)||seen.has(name))throw fail('invalid-model-roster');
  seen.add(name);
  if(!/[:/-]cloud$/i.test(name)&&!(ollama&&(entry.remote_model||entry.remote_host)))count++;
 }
 return count;
}
const versionPattern=/^\d{1,5}\.\d{1,5}\.\d{1,5}(?:[-+][A-Za-z0-9.]{1,40})?$/;
export async function probeAttachedMetadata(baseURL,{ollama=false,signal,apiKey}={}){
 const endpoint=attachedProbeEndpoint(baseURL);
 if(apiKey!==undefined&&(typeof apiKey!=='string'||apiKey.length>4096||/[\x00-\x20\x7f]/.test(apiKey)))throw Error('Invalid explicit endpoint authorization');
 const deadline=AbortSignal.timeout(DEADLINE),stop=signal?AbortSignal.any([signal,deadline]):deadline;
 try{
  stop.throwIfAborted();
  const base=endpoint.path.endsWith('/v1')?'':'/v1';
  const models=await metadataGet(endpoint,ollama?'/api/tags':base+'/models',stop,apiKey);
  const modelCount=roster(models,ollama?'models':'data',ollama?'name':'id',ollama);
  let version=null;
  if(ollama){
   const reply=await metadataGet(endpoint,'/api/version',stop,apiKey);
   if(!object(reply)||typeof reply.version!=='string'||!versionPattern.test(reply.version)||/(?:sk-|gh[pousr]_|Bearer|AIza|localhost|\.local)/i.test(reply.version)||apiKey&&reply.version.includes(apiKey))throw fail('invalid-version');
   version=reply.version;
  }
  stop.throwIfAborted();return {ok:true,modelCount,version};
 }catch(e){
  // Never emit URL, response data, authorization, native error or model name.
  return {ok:false,reason:signal?.aborted?'cancelled':deadline.aborted?'deadline-exceeded':e?.probeCode??'invalid-response'};
 }
}
