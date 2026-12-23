// Result-only worker sync. SPDX-License-Identifier: Apache-2.0
import http from 'node:http';
import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { envelope, safeId, stableHash } from './store.js';

const PATH='/v1/results', MAX_BODY=8*1024*1024, MAX_BATCH=128, WINDOW=5*60*1000, MAX_NONCES=10000;
const KINDS=new Set(['hardware','catalog','compatibility','performance','agent','tuning','plan']);
const SECRETS=/^(authorization|proxy-authorization|api[_ -]?key|api[_ -]?token|password|secret|access[_ -]?token|refresh[_ -]?token|authHeaders|private[_ -]?key)$/i;
const CREDENTIAL=/\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{10,}|gh[pousr]_[A-Za-z0-9_-]{10,}|Bearer\s+[^\s"']+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/g;
const RAW=new Set(['trace','messages','prompt','content','fixture','raw','stdout','stderr','requestBody','responseBody','modelPath','binary','command','args','authHeaders']);
function secretBuffer(secret){const b=Buffer.isBuffer(secret)?secret:Buffer.from(secret??'','utf8');if(b.length<32)throw Error('Use a distinct random worker secret of at least 32 bytes');return b}
function worker(value){if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(value))throw Error('Invalid worker ID');return value}
function digest(data){return createHash('sha256').update(data).digest('hex')}
function signature(secret,id,time,nonce,body){return createHmac('sha256',secretBuffer(secret)).update(['badgr-sync-v1','POST',PATH,id,time,nonce,digest(body)].join('\n')).digest('hex')}
function isPrivateLiteral(address){
 const ip=address.replace(/^\[|\]$/g,'');const ver=isIP(ip);
 if(ver===4){const [a,b]=ip.split('.').map(Number);return a===127||a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===100&&b>=64&&b<=127)}
 if(ver===6)return ip==='::1'||/^(?:fc|fd)[0-9a-f]{2}:/i.test(ip);
 return false;
}
function isLoopback(address){return address==='::1'||address==='localhost'||/^127(?:\.\d{1,3}){3}$/.test(address)}
function clean(value,{includeRaw=false,depth=0}={}){
 if(depth>24)throw Error('Payload exceeds nesting limit');
 if(typeof value==='string'){return value.replace(CREDENTIAL,'[REDACTED]')}
 if(Array.isArray(value)){if(value.length>50000)throw Error('Payload array too large');return value.map(v=>clean(v,{includeRaw,depth:depth+1}))}
 if(value&&typeof value==='object'){
  const entries=Object.entries(value);if(entries.length>10000)throw Error('Payload object too large');
  return Object.fromEntries(entries.filter(([k])=>!SECRETS.test(k)&&(includeRaw||!RAW.has(k))).map(([k,v])=>[k,clean(v,{includeRaw,depth:depth+1})]));
 }
 if(value===null||['number','boolean'].includes(typeof value))return value;
 throw Error('Non-JSON result payload')
}
function validateRecord(record){
 if(!record||typeof record!=='object'||Array.isArray(record)||Object.keys(record).some(k=>!['schema','id','kind','at','payload'].includes(k))||record.schema!==1||!KINDS.has(record.kind))throw Error('Unsupported result record');
 safeId(record.id);
 return envelope(record.kind,record.payload,{id:record.id,at:record.at});
}
/** Default summary projection omits model traces, prompts, commands and credential-like fields.
 * Imported records never re-export in a worker push; this avoids synchronization cycles. */
export function projectResults(records,workerId,{includeRaw=false}={}){
 worker(workerId);
 if(!Array.isArray(records)||records.length>10000)throw Error('Expected at most 10000 result records');
 return records.filter(r=>!r?.payload?._sync).map(record=>{
  const value=validateRecord(record);const payload=clean(value.payload,{includeRaw});
  const key=stableHash([workerId,value.id]);const content=stableHash(payload);
  return envelope(value.kind,{...payload,_sync:{worker:workerId,originalId:value.id,projection:includeRaw?'raw-opt-in':'summary',contentHash:content}},{id:'sync:'+key+':'+content.slice(0,16),at:value.at})
 });
}
function incoming(records,id,{allowRaw=false}){
 if(!Array.isArray(records)||records.length===0||records.length>MAX_BATCH)throw Error('Record batch out of bounds');
 const seen=new Set();return records.map(raw=>{
   const record=validateRecord(raw),meta=record.payload._sync;
   if(!meta||typeof meta!=='object'||Array.isArray(meta)||Object.keys(meta).some(k=>!['worker','originalId','projection','contentHash'].includes(k))||meta.worker!==id||!['summary','raw-opt-in'].includes(meta.projection)||typeof meta.originalId!=='string'||typeof meta.contentHash!=='string')throw Error('Invalid worker provenance');
   if(meta.projection==='raw-opt-in'&&!allowRaw)throw Error('Coordinator has not enabled raw-trace ingest');
   safeId(meta.originalId);
   const {_sync,...payload}=record.payload;const verified=clean(payload,{includeRaw:meta.projection==='raw-opt-in'});
   if(stableHash(verified)!==stableHash(payload)||meta.contentHash!==stableHash(payload))throw Error('Unredacted or inconsistent result payload');
   const expected='sync:'+stableHash([id,meta.originalId])+':'+meta.contentHash.slice(0,16);
   if(record.id!==expected||seen.has(expected))throw Error('Invalid or duplicate synchronized record ID');
   seen.add(expected);return record;
 });
}
/** Coordinator accepts only authenticated result ingestion. No model commands, shell or remote job dispatch.
 * Listen on loopback HTTP by default; explicitly private IP requires TLS and allowPrivateBind. */
export async function createResultCoordinator({store,workers,host='127.0.0.1',port=0,tls,allowPrivateBind=false,clock=Date.now}={}){
 if(!store?.ingest||!workers||typeof workers!=='object'||Array.isArray(workers))throw Error('Store and worker credentials are required');
 const credentials=new Map(Object.entries(workers).map(([id,v])=>[worker(id),{secret:secretBuffer(v.secret??v),allowRaw:v.allowRaw===true}]));
 if(credentials.size<1||credentials.size>100)throw Error('Expected 1–100 configured workers');
 if(!isPrivateLiteral(host)||(!isLoopback(host)&&(!allowPrivateBind||!tls)))throw Error('Coordinator may bind only to loopback or explicitly allowed private IP with TLS');
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
 if(tls&&(!tls.key||!tls.cert))throw Error('TLS key and certificate are required');
 const nonces=new Map();
 const handler=async(req,res)=>{
  const reply=(code,obj)=>{res.writeHead(code,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(obj))};
  if(req.method!=='POST'||req.url!==PATH)return reply(404,{error:'Not found'});
  const id=req.headers['x-badgr-worker'],time=req.headers['x-badgr-time'],nonce=req.headers['x-badgr-nonce'],sig=req.headers['x-badgr-signature'];
  const credential=credentials.get(id),now=clock();
  if(!credential||typeof time!=='string'||!/^\d{13}$/.test(time)||Math.abs(now-Number(time))>WINDOW||typeof nonce!=='string'||! /^[a-f0-9-]{36}$/i.test(nonce)||typeof sig!=='string'||! /^[a-f0-9]{64}$/.test(sig))return reply(401,{error:'Unauthorized'});
  if(req.headers['content-type']!=='application/json')return reply(415,{error:'JSON required'});
  const length=Number(req.headers['content-length']);if(!Number.isSafeInteger(length)||length<1||length>MAX_BODY)return reply(413,{error:'Invalid body length'});
  try{
   const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>length||bytes>MAX_BODY){req.destroy();return}chunks.push(chunk)}
   if(bytes!==length)return reply(400,{error:'Incomplete request'});
   const body=Buffer.concat(chunks),expected=signature(credential.secret,id,time,nonce,body);
   if(!timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(expected,'hex')))return reply(401,{error:'Unauthorized'});
   for(const [k,at] of nonces)if(at<now-WINDOW)nonces.delete(k);
   const replay=id+':'+nonce;if(nonces.has(replay))return reply(409,{error:'Replay rejected'});
   if(nonces.size>=MAX_NONCES)return reply(429,{error:'Replay cache full'});
   nonces.set(replay,now+WINDOW);
   const data=JSON.parse(body);if(!data||data.schema!==1||Object.keys(data).some(k=>!['schema','records'].includes(k)))return reply(400,{error:'Unsupported sync schema'});
   const records=incoming(data.records,id,credential),added=store.ingest(records);
   return reply(200,{schema:1,accepted:records.length,added,duplicates:records.length-added});
  }catch(e){return reply(400,{error:'Invalid result batch'})}
 };
 const server=tls?https.createServer(tls,handler):http.createServer(handler);
 server.requestTimeout=20000;server.headersTimeout=10000;server.keepAliveTimeout=1000;
 await new Promise((resolve,reject)=> { server.once('error',reject);server.listen(port,host,resolve);});
 const address=server.address(),hostname=host.includes(':')?'['+host+']':host;
 return {url:(tls?'https:':'http:')+'//'+hostname+':'+address.port,close:()=>new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()))};
}
async function target(url,allowPrivateRemote){
 const u=new URL(url);const host=u.hostname.replace(/^\[|\]$/g,'');
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||!['','/'].includes(u.pathname))throw Error('Use a coordinator origin, not a full API path');
 if(!isLoopback(host)&&(!allowPrivateRemote||u.protocol!=='https:'))throw Error('Private remote sync requires explicit opt-in and HTTPS');
 const addresses=isIP(host)?[{address:host,family:isIP(host)}]:await lookup(host,{all:true,verbatim:true});
 if(!addresses.length||addresses.some(x=>!isPrivateLiteral(x.address)))throw Error('Coordinator DNS did not resolve exclusively to private addresses');
 if(isLoopback(host)&&addresses.some(x=>!isLoopback(x.address)))throw Error('Loopback hostname did not resolve exclusively to loopback addresses');
 return {u,host,address:addresses[0]};
}
async function post(bound,{id,secret,records,timeoutMs,signal}){
 const body=Buffer.from(JSON.stringify({schema:1,records})),time=String(Date.now()),nonce=randomUUID();
 if(body.length>MAX_BODY)throw Error('Result batch exceeds body limit');
 const transport=bound.u.protocol==='https:'?https:http;const ioSignal=AbortSignal.any([AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]);
 const headers={'content-type':'application/json','content-length':body.length,'x-badgr-worker':id,'x-badgr-time':time,'x-badgr-nonce':nonce,'x-badgr-signature':signature(secret,id,time,nonce,body)};
 const reply=await new Promise((resolve,reject)=>{
  const req=transport.request(bound.u.origin+PATH,{method:'POST',headers,signal:ioSignal,lookup:(_h,opts,cb)=>opts.all?cb(null,[bound.address]):cb(null,bound.address.address,bound.address.family)},res=>{
   const parts=[];let n=0;res.on('data',b=>{n+=b.length;if(n>8192){req.destroy(Error('Coordinator response too large'));return}parts.push(b)});res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(parts).toString('utf8')}));res.on('error',reject);
  });req.on('error',reject);req.end(body);
 });
 if(reply.status!==200)throw Error('Coordinator rejected result batch (HTTP '+reply.status+')');
 const result=JSON.parse(reply.body);
 if(result.schema!==1||result.accepted!==records.length||![result.added,result.duplicates].every(Number.isInteger)||result.added<0||result.duplicates<0||result.added+result.duplicates!==records.length)throw Error('Coordinator receipt invalid');
 return result;
}
/** Opt-in push only. No credentials in return values; never follows redirects. */
export async function syncResults({url,workerId,secret,records,includeRaw=false,allowPrivateRemote=false,batchSize=64,timeoutMs=30000,signal}={}){
 worker(workerId);secretBuffer(secret);
 if(!Number.isInteger(batchSize)||batchSize<1||batchSize>MAX_BATCH||!Number.isInteger(timeoutMs)||timeoutMs<1000||timeoutMs>120000)throw Error('Invalid sync limits');
 const bound=await target(url,allowPrivateRemote),projected=projectResults(records,workerId,{includeRaw});
 let added=0,duplicates=0,accepted=0;for(let i=0;i<projected.length;i+=batchSize){
  if(signal?.aborted)throw Error('Sync cancelled');
  const result=await post(bound,{id:workerId,secret,records:projected.slice(i,i+batchSize),timeoutMs,signal});
  added+=result.added;duplicates+=result.duplicates;accepted+=result.accepted;
 }
 return {schema:1,worker:workerId,accepted,added,duplicates,skippedImported:records.length-projected.length};
}
