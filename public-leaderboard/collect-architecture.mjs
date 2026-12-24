// Explicit additive metadata export. Does not publish, modify benchmark records,
// download model weights, or affect the build/render/runtime path.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {collectArchitectureFromContributions,validateArchitectureSidecar} from '../packages/badgr-local/src/enhanced/architecture-evidence.js';
const LIMIT=32,ROOT=path.dirname(fileURLToPath(import.meta.url)),SHA=/^[a-f0-9]{64}$/,REV=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/,REPO=/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
const identity=x=>JSON.stringify([x.repository,x.revision,x.artifactSha256]);
function exactModel(c){const m=c?.model;return m&&typeof m.repository==='string'&&REPO.test(m.repository)&&m.repository.length<=180&&REV.test(m.revision??'')&&SHA.test(m.artifactSha256??'')?m:null;}
export async function collectLeaderboardArchitecture({contributions,existing={schemaVersion:1,models:[]},fetchImpl=fetch,signal,limit=LIMIT,cursor=null}={}){
 if(!Array.isArray(contributions)||contributions.length>10000||!validateArchitectureSidecar(existing)||!Number.isSafeInteger(limit)||limit<1||limit>LIMIT)throw Error('Invalid bounded benchmark metadata inventory');
 const models=new Map(existing.models.map(m=>[identity(m),structuredClone(m)])),pending=new Map();for(const c of contributions){const m=exactModel(c);if(!m)continue;const k=identity(m);if(!models.has(k)&&!pending.has(k))pending.set(k,c);}
 let after=null;if(cursor!==null){if(typeof cursor!=='string'||cursor.length>512||!/^[A-Za-z0-9_-]+$/.test(cursor))throw Error('Invalid metadata paging cursor');after=Buffer.from(cursor,'base64url').toString('utf8');if(Buffer.from(after).toString('base64url')!==cursor||after.length>400)throw Error('Invalid metadata paging cursor');}
 const eligible=[...pending.entries()].sort(([a],[b])=>a.localeCompare(b)).filter(([k])=>after===null||k.localeCompare(after)>0),batch=eligible.slice(0,limit),chosen=batch.map(([,c])=>c),newRows=await collectArchitectureFromContributions(chosen,{fetchImpl,signal});
 const nextCursor=batch.length&&eligible.length>batch.length?Buffer.from(batch.at(-1)[0]).toString('base64url'):null;
 for(const m of newRows.models)models.set(identity(m),m);
 const sidecar={schemaVersion:1,models:[...models.values()].sort((a,b)=>identity(a).localeCompare(identity(b)))};
 if(!validateArchitectureSidecar(sidecar))throw Error('Invalid resulting architecture metadata sidecar');
 return {sidecar,summary:{existing:existing.models.length,new:sidecar.models.length-existing.models.length,requested:chosen.length,remaining:pending.size-(sidecar.models.length-existing.models.length),nextCursor}};
}
async function readJSON(file,max=16*2**20){const s=await fs.lstat(file);if(!s.isFile()||s.isSymbolicLink()||s.size>max)throw Error('Metadata inventory requires bounded regular JSON files');const raw=await fs.readFile(file);if(raw.length!==s.size)throw Error('Metadata inventory changed while reading');return JSON.parse(raw.toString('utf8'));}
async function directoryRows(dir){const st=await fs.lstat(dir);if(!st.isDirectory()||st.isSymbolicLink())throw Error('Contribution inventory directory must be regular');const names=(await fs.readdir(dir)).filter(x=>/^[a-f0-9]{64}\.json$/.test(x)).sort();if(names.length>10000)throw Error('Contribution inventory file limit');let bytes=0;const rows=[];for(const n of names){const file=path.join(dir,n),st=await fs.lstat(file);bytes+=st.size;if(bytes>64*2**20)throw Error('Contribution inventory byte limit');rows.push(await readJSON(file));}return rows;}
export async function main(args=process.argv.slice(2)){
 const {values}=parseArgs({args,options:{contributions:{type:'string'},existing:{type:'string'},limit:{type:'string'},cursor:{type:'string'},help:{type:'boolean'}}});
 if(values.help){console.log('Usage: node public-leaderboard/collect-architecture.mjs [--contributions DIRECTORY] [--existing SIDECAR.json] [--limit 1..32] [--cursor TOKEN]\nWrites additive metadata JSON to stdout; existing contributions and metadata files are not modified.');return;}
 const contributions=await directoryRows(values.contributions?path.resolve(values.contributions):path.join(ROOT,'contributions'));if(!values.contributions){try{contributions.push(...await directoryRows(path.join(ROOT,'general-contributions')));}catch(e){if(e.code!=='ENOENT')throw e;}}
 let existing;try{existing=await readJSON(values.existing?path.resolve(values.existing):path.join(ROOT,'architecture.json'));}catch(e){if(values.existing||e.code!=='ENOENT')throw e;}
 const r=await collectLeaderboardArchitecture({contributions,existing,limit:values.limit===undefined?LIMIT:Number(values.limit),cursor:values.cursor??null});
 console.error(JSON.stringify(r.summary));process.stdout.write(JSON.stringify(r.sidecar,null,2)+'\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(e=>{console.error('Architecture export rejected: '+String(e.message).slice(0,200));process.exitCode=1;});
