// SPDX-License-Identifier: Apache-2.0
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validatePythonObservation,pythonComparisonProfile} from './python-coding-schema.mjs';
import {MAX_FILE_BYTES} from './schema.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url));
export async function loadPythonObservations(directory=path.join(HERE,'python-contributions')){
 let root;try{root=await fs.lstat(directory)}catch(e){if(e.code==='ENOENT')return [];throw e;}
 if(!root.isDirectory()||root.isSymbolicLink())throw Error('Python coding registry must be a regular directory');
 const rows=[],cohorts=new Set(),profiles=new Set(),entries=await fs.readdir(directory,{withFileTypes:true});
 if(entries.length>10001)throw Error('Python observation registry exceeds bound');
 for(const e of entries.sort((a,b)=>a.name.localeCompare(b.name))){
  if(e.name==='.gitkeep'&&e.isFile())continue;
  if(!e.isFile()||e.isSymbolicLink()||!(/^[a-f0-9]{64}\.json$/.test(e.name)))throw Error('Unexpected Python observation registry entry');
  const file=path.join(directory,e.name),st=await fs.lstat(file);if(!st.isFile()||st.isSymbolicLink()||st.size>MAX_FILE_BYTES)throw Error('Python observation exceeds regular-file size limit');
  const raw=await fs.readFile(file,'utf8');let o;try{o=JSON.parse(raw)}catch{throw Error('Malformed Python observation JSON');}
  if(raw!==JSON.stringify(o,null,2)+'\n')throw Error('Python observation must use canonical JSON formatting');validatePythonObservation(o,{filename:e.name});
  const candidate=JSON.stringify([o.model.repository,o.model.revision,o.model.artifactSha256,o.model.quantization,pythonComparisonProfile(o)]);
  if(cohorts.has(o.cohortDigest)||profiles.has(candidate))throw Error('Duplicate Python cohort or exact model/profile observation');cohorts.add(o.cohortDigest);profiles.add(candidate);rows.push(o);
 }
 return rows;
}
