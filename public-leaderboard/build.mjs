// Builds GitHub Pages from only schema-validated public contribution files.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {validateContribution,MAX_FILE_BYTES,SCHEMA_VERSION} from './schema.mjs';
import {loadDateMetadata,loadArtifactDates} from './dates.mjs';
import {loadArchitectureMetadata,loadArchivedArchitectureMetadata} from './architecture-metadata.mjs';
import {validateGeneralObservation} from './general-intelligence-schema.mjs';
import {loadPythonObservations} from './python-coding-registry.mjs';
import {loadEngineObservations} from './engine-observation-registry.mjs';
import {publicProvenance} from './provenance-public.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url));
export async function loadContributions(directory=path.join(HERE,'contributions')){
 const rows=[],entries=await fs.readdir(directory,{withFileTypes:true});
 if(entries.filter(e=>e.name!=='.architecture').length>10001)throw Error('Contribution count exceeds bounded registry');
 for(const e of entries.sort((a,b)=>a.name.localeCompare(b.name))){
  if(e.name==='.gitkeep'&&e.isFile())continue;
  if(e.name==='.architecture'&&e.isDirectory()&&!e.isSymbolicLink())continue;
  if(!e.isFile()||e.isSymbolicLink()||!(/^[a-f0-9]{64}\.json$/.test(e.name)))throw Error('Unexpected contribution file: only digest-named JSON summaries are allowed');
  const file=path.join(directory,e.name),st=await fs.lstat(file);
  if(!st.isFile()||st.isSymbolicLink()||st.size>MAX_FILE_BYTES)throw Error('Contribution exceeds regular-file size limit');
  const raw=await fs.readFile(file,'utf8');let row;try{row=JSON.parse(raw)}catch{throw Error('Malformed contribution JSON');}
  // Canonical JSON formatting also rejects duplicate keys, concealed overwritten
  // entries, malformed encodings and whitespace tricks in committed data.
  if(raw!==JSON.stringify(row,null,2)+'\n')throw Error('Contribution must use canonical 2-space JSON with one trailing newline');
  validateContribution(row,{filename:e.name});rows.push(row);
 }
 return rows;
}
// Closed-book General observations have their own schema and directory;
// they can never masquerade as ordinary contribution or Agentic results.
export async function loadGeneralObservations(directory=path.join(HERE,'general-contributions')){
 let root;try{root=await fs.lstat(directory)}catch(e){if(e.code==='ENOENT')return [];throw e;}
 if(!root.isDirectory()||root.isSymbolicLink())throw Error('General registry must be a regular directory');
 const rows=[],seen=new Set(),entries=await fs.readdir(directory,{withFileTypes:true});
 if(entries.filter(e=>e.name!=='.architecture').length>10001)throw Error('General observation count exceeds bounded registry');
 for(const e of entries.sort((a,b)=>a.name.localeCompare(b.name))){
  if(e.name==='.gitkeep'&&e.isFile())continue;
  if(e.name==='.architecture'&&e.isDirectory()&&!e.isSymbolicLink())continue;
  if(!e.isFile()||e.isSymbolicLink()||!(/^[a-f0-9]{64}\.json$/.test(e.name)))throw Error('Unexpected General observation file: only digest-named JSON summaries are allowed');
  const file=path.join(directory,e.name),st=await fs.lstat(file);
  if(!st.isFile()||st.isSymbolicLink()||st.size>MAX_FILE_BYTES)throw Error('General observation exceeds regular-file size limit');
  const raw=await fs.readFile(file,'utf8');let row;try{row=JSON.parse(raw)}catch{throw Error('Malformed General observation JSON');}
  if(raw!==JSON.stringify(row,null,2)+'\n')throw Error('General observation must use canonical 2-space JSON with one trailing newline');
  validateGeneralObservation(row,{filename:e.name});
  if(seen.has(row.cohortDigest))throw Error('Duplicate General cohort observation');
  seen.add(row.cohortDigest);rows.push(row);
 }
 return rows;
}
export async function buildSite({contributionDirectory=path.join(HERE,'contributions'),outDirectory=path.join(HERE,'dist'),dateMetadataFile=path.join(path.dirname(contributionDirectory),'dates.json'),artifactDateMetadataFile=path.join(path.dirname(contributionDirectory),'artifact-dates.json'),generalDirectory=path.join(path.dirname(contributionDirectory),'general-contributions'),pythonDirectory=path.join(path.dirname(contributionDirectory),'python-contributions'),engineDirectory=path.join(path.dirname(contributionDirectory),'engine-contributions'),architectureMetadataFile=path.join(path.dirname(contributionDirectory),'architecture.json')}={}){
 const contributions=await loadContributions(contributionDirectory);
 const dates=await loadDateMetadata(dateMetadataFile,contributions);
 const artifactDates=await loadArtifactDates(artifactDateMetadataFile,contributions,dates);
 const generalObservations=await loadGeneralObservations(generalDirectory);
 const pythonObservations=await loadPythonObservations(pythonDirectory);
 const engineObservations=await loadEngineObservations(engineDirectory);
 const reviewedArchitecture=await loadArchitectureMetadata(architectureMetadataFile,contributions,generalObservations);
 const architecture=await loadArchivedArchitectureMetadata(reviewedArchitecture,[{directory:contributionDirectory,observations:contributions,idField:'contributionId'},{directory:generalDirectory,observations:generalObservations,idField:'cohortDigest'}]);
 const names=['index.html','style.css','app.js','results.json','artifact-dates.json','provenance-public.json','.nojekyll'];
 await fs.mkdir(outDirectory,{recursive:true});
 for(const e of await fs.readdir(outDirectory,{withFileTypes:true}))if(!names.includes(e.name)||!e.isFile()||e.isSymbolicLink())throw Error('Output directory contains unexpected files; use a fresh build directory');
 for(const name of names.slice(0,3))await fs.copyFile(path.join(HERE,'site',name),path.join(outDirectory,name));
 await fs.writeFile(path.join(outDirectory,'results.json'),JSON.stringify({schemaVersion:SCHEMA_VERSION,contributions,dates,generalObservations,architecture,pythonObservations,engineObservations})+'\n');
 await fs.writeFile(path.join(outDirectory,'artifact-dates.json'),JSON.stringify(artifactDates)+'\n');
 await fs.writeFile(path.join(outDirectory,'provenance-public.json'),JSON.stringify(publicProvenance({contributions,dates,generalObservations,pythonObservations,engineObservations}))+'\n');
 await fs.writeFile(path.join(outDirectory,'.nojekyll'),'');
 return {contributions:contributions.length,results:contributions.reduce((sum,c)=>sum+c.results.length,0)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 try{const out=process.argv[2]??path.join(HERE,'dist');const report=await buildSite({outDirectory:out});console.log('Validated '+report.contributions+' public contributions / '+report.results+' observations. Static Pages build ready.');}
 catch(e){console.error('Public leaderboard validation failed: '+e.message);process.exitCode=1;}
}
