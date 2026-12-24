// Static build accepts only exact public model evidence associated with an
// already validated benchmark identity. No network or user-specific archive.
import fs from 'node:fs/promises';
import path from 'node:path';
import {validateArchitectureSidecar} from '../packages/badgr-local/src/enhanced/architecture-evidence.js';
const key=m=>JSON.stringify([m?.repository,m?.revision,m?.artifactSha256]);
export function validateArchitectureMetadata(value,contributions,generalObservations=[]){
 if(!validateArchitectureSidecar(value))throw Error('Invalid architecture evidence sidecar');
 const models=new Set([...contributions,...generalObservations].map(c=>key(c.model)));
 if(value.models.some(m=>!models.has(key(m))))throw Error('Architecture evidence is not linked to an exact public benchmark artifact');
 return value;
}
export async function loadArchitectureMetadata(file,contributions,generalObservations=[]){
 let st;try{st=await fs.lstat(file)}catch(e){if(e.code==='ENOENT')return {schemaVersion:1,models:[]};throw e;}
 if(!st.isFile()||st.isSymbolicLink()||st.size>16*2**20)throw Error('Architecture evidence must be bounded regular JSON');
 const raw=await fs.readFile(file,'utf8');let value;try{value=JSON.parse(raw)}catch{throw Error('Malformed architecture evidence JSON');}
 if(raw!==JSON.stringify(value,null,2)+'\n')throw Error('Architecture evidence must be canonical JSON');
 return validateArchitectureMetadata(value,contributions,generalObservations);
}

// Only sidecars named by a known exact contribution are admitted. Reviewed
// canonical bootstrap facts take precedence; inconsistent automatic records
// for an otherwise unknown artifact are not silently selected or combined.
export async function loadArchivedArchitectureMetadata(reviewed,registries){
 const known=new Map(reviewed.models.map(m=>[key(m),m])),auto=new Map(),conflicts=new Set();
 for(const {directory,observations,idField} of registries){
  const folder=path.join(directory,'.architecture');
  let st;try{st=await fs.lstat(folder)}catch(e){if(e.code==='ENOENT')continue;throw e;}
  if(!st.isDirectory()||st.isSymbolicLink())throw Error('Architecture archive must be a regular directory');
  const ids=new Map(observations.map(o=>[o[idField],o])),entries=await fs.readdir(folder,{withFileTypes:true});
  if(entries.length>10000)throw Error('Architecture archive exceeds bounded count');
  for(const e of entries.sort((a,b)=>a.name.localeCompare(b.name))){
   const m=/^([a-f0-9]{64})\.architecture\.json$/.exec(e.name);
   if(!m||!e.isFile()||e.isSymbolicLink()||!ids.has(m[1]))throw Error('Architecture archive contains orphan or unexpected sidecar');
   const file=path.join(folder,e.name),stat=await fs.lstat(file);
   if(!stat.isFile()||stat.isSymbolicLink()||stat.size>128*1024)throw Error('Architecture archive sidecar exceeds bounded regular JSON');
   const raw=await fs.readFile(file,'utf8');let value;try{value=JSON.parse(raw)}catch{throw Error('Malformed archived architecture JSON');}
   if(raw!==JSON.stringify(value,null,2)+'\n')throw Error('Archived architecture sidecar must be canonical JSON');
   if(!value||Object.keys(value).sort().join(',')!=='contributionId,model,schemaVersion'||value.schemaVersion!==1||value.contributionId!==m[1]||!validateArchitectureSidecar({schemaVersion:1,models:[value.model]})||key(value.model)!==key(ids.get(m[1]).model))throw Error('Archived architecture evidence does not match exact contribution');
   const k=key(value.model);if(known.has(k))continue;
   if(auto.has(k)&&JSON.stringify(auto.get(k))!==JSON.stringify(value.model))conflicts.add(k);else if(!auto.has(k))auto.set(k,value.model);
  }
 }
 const result={schemaVersion:1,models:[...known.values(),...[...auto].filter(([k])=>!conflicts.has(k)).map(([,m])=>m)]};
 if(!validateArchitectureSidecar(result))throw Error('Combined architecture evidence violates bounded registry');
 return result;
}
