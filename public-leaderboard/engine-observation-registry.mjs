// SPDX-License-Identifier: Apache-2.0
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateEngineObservation} from './engine-observation-schema.mjs';
import {MAX_FILE_BYTES} from './schema.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url));
export async function loadEngineObservations(directory=path.join(HERE,'engine-contributions')){
 let root;try{root=await fs.lstat(directory)}catch(e){if(e.code==='ENOENT')return [];throw e;}
 if(!root.isDirectory()||root.isSymbolicLink())throw Error('Engine observation registry must be a regular directory');
 const rows=[],seen=new Set(),lifecycles=new Set(),entries=await fs.readdir(directory,{withFileTypes:true});if(entries.length>10001)throw Error('Engine observation count exceeds bound');
 for(const e of entries.sort((a,b)=>a.name.localeCompare(b.name))){if(e.name==='.gitkeep'&&e.isFile())continue;if(!e.isFile()||e.isSymbolicLink()||!(/^[a-f0-9]{64}\.json$/.test(e.name)))throw Error('Unexpected engine observation file');const name=path.join(directory,e.name),stat=await fs.lstat(name);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>MAX_FILE_BYTES)throw Error('Engine observation exceeds regular-file size limit');
  const raw=await fs.readFile(name,'utf8');let row;try{row=JSON.parse(raw)}catch{throw Error('Malformed engine observation JSON');}if(raw!==JSON.stringify(row,null,2)+'\n')throw Error('Engine observation must use canonical JSON formatting');validateEngineObservation(row,{filename:e.name});if(seen.has(row.observationId)||row.evidence.lifecycleDigest!==null&&lifecycles.has(row.evidence.lifecycleDigest))throw Error('Duplicate engine observation or lifecycle');seen.add(row.observationId);if(row.evidence.lifecycleDigest!==null)lifecycles.add(row.evidence.lifecycleDigest);rows.push(row);
 }
 return rows;
}
