import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {enhancedCli} from '../src/enhanced/cli.js';
import {planCandidates,scheduleGuide} from '../src/enhanced/workflow.js';
describe('opt-in enhanced workflow',()=>{
 it('runs a real local CLI manual profile, export/import and offline discovery',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'badgr-cli-'));
  try{
   const config=path.join(dir,'manual.json'),output=path.join(dir,'export.json'),log=[],errors=[];
   const io={say:x=>log.push(x),err:x=>errors.push(x)},run=(args)=>enhancedCli([...args,'--home',dir],io);
   fs.writeFileSync(config,JSON.stringify({label:'Hypothetical test',memory:{totalBytes:16*2**30,availableBytes:12*2**30,unified:true}}));
   expect(await run(['hardware','--config',config])).toBe(0);
   fs.writeFileSync(config,JSON.stringify({huggingFace:false,localRoots:[]}));
   expect(await run(['discover','--config',config])).toBe(0);
   expect(await run(['plan','--config',config])).toBe(1);
   expect(await run(['export','--file',output])).toBe(0);
   expect(await run(['export','--file',output])).toBe(1);
   const data=JSON.parse(fs.readFileSync(output,'utf8'));expect(data.records.length).toBe(2);expect(data.records.find(r=>r.kind==='hardware').payload.source).toBe('manual');
   expect(await run(['import','--file',output])).toBe(0);
   expect(await run(['history','--kind','hardware'])).toBe(0);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
 });
 it('plans without downloading, observes cap and marks nonverified fit for review',()=>{
  const test={id:'new@revision',weightBytes:4,complete:true,installed:true};
  const r=planCandidates({variants:[test,{...test,id:'unknown',complete:false}],hardware:{},estimate:()=>({status:'cpu-only'}),limits:{maxCandidates:1,maxDownloadBytes:0}});
  expect(r.decisions.map(x=>x.decision)).toEqual(['benchmark-local','skip']);expect(r.plannedDownloadBytes).toBe(0);
  expect(scheduleGuide({platform:'linux'}).installed).toBe(false);
 });
});
