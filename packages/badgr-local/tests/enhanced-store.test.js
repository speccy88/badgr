import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {openStore,envelope,acquireLock,recoverLock,stableHash} from '../src/enhanced/store.js';
import {distribution,wilson,exactMcNemar,holm,missionSummary,pairedComparison,pareto} from '../src/enhanced/statistics.js';
import {csvRecords,htmlReport,svgReport,markdownReport,createDashboard} from '../src/enhanced/dashboard.js';
function temp(){return fs.mkdtempSync(path.join(os.tmpdir(),'badgr-enhanced-test-'));}
describe('versioned private results',()=>{
 it('migrates, writes, restores, and rejects conflict or partial import',async()=>{
  const dir=temp();let s;
  try{
   s=await openStore(dir);const a=envelope('agent',{elapsedSeconds:20,strictSuccess:true});expect(s.add(a)).toBe(true);expect(s.add(a)).toBe(false);
   expect(()=>s.ingest([envelope('hardware',{test:true}),{...a,payload:{different:true}}])).toThrow('collision');
   expect(s.list()).toEqual([a]);s.close();s=await openStore(dir);expect(s.list()).toEqual([a]);
   expect(stableHash({b:2,a:1})).toEqual(stableHash({a:1,b:2}));
  }finally{s?.close();fs.rmSync(dir,{recursive:true,force:true});}
 });
 it('locks concurrent jobs, does not recover a live process',()=>{const dir=temp();try{const release=acquireLock(dir);expect(()=>acquireLock(dir)).toThrow('lock exists');expect(()=>recoverLock(dir)).toThrow('still running');release();expect(recoverLock(dir)).toBe(false);}finally{fs.rmSync(dir,{recursive:true,force:true});}});
});
describe('statistical comparisons',()=>{
 it('measures rates with failures included and infrastructure isolated',()=>{
   expect(distribution([1,2,3]).median).toBe(2);expect(distribution([]).mean).toBeNull();
   const r=missionSummary([{strictSuccess:true,elapsedSeconds:15},{strictSuccess:false,elapsedSeconds:45},{status:'infrastructure_error',elapsedSeconds:50}]);
   expect(r.correctTasksPerMinute).toBe(1);expect(r.infrastructureFailures).toBe(1);
   expect(wilson(5,10)[0]).toBeCloseTo(.2366,3);expect(exactMcNemar(0,4)).toBe(.125);
   expect(holm([.01,.03,.04])).toEqual([.03,.06,.06]);
   expect(pareto([{acc:.9,time:9},{acc:.9,time:8},{acc:.8,time:7}],[{field:'acc',direction:'max'},{field:'time',direction:'min'}]).length).toBe(2);
   const a=[{caseId:'x',seed:0,strictSuccess:true}],b=[{caseId:'x',seed:0,strictSuccess:false}];expect(pairedComparison(a,b).leftOnly).toBe(1);
 });
});
describe('dashboard and exports',()=>{
 it('escapes exports and prevents formulas',()=>{
   const x={id:'=SUM(1)',kind:'agent',at:'2026-01-01T00:00:00Z',payload:{name:'<script>alert(0)</script>'}};
   expect(csvRecords([x])).toContain('"\'=SUM(1)"');
   expect(htmlReport([x])).not.toContain('<script>alert(0)</script>');expect(svgReport([x])).toContain('record inventory');expect(markdownReport([x])).toContain('agent');
 });
 it('serves only loopback, read-only records and safe exports',async()=>{
  const dir=temp();let d;
  try{const s=await openStore(dir);s.add(envelope('hardware',{source:'detected',cpu:'test cpu'}));s.close();
   d=await createDashboard({dir,port:0});
   const data=await fetch(d.url+'/api/records').then(r=>r.json());expect(data.records[0].payload.cpu).toBe('test cpu');
   expect((await fetch(d.url+'/')).status).toBe(200);
   expect((await fetch(d.url+'/api/records',{method:'POST'})).status).toBe(405);
   expect((await fetch(d.url+'/api/records',{headers:{Origin:'https://evil.example'}})).status).toBe(403);
  }finally{await d?.close();fs.rmSync(dir,{recursive:true,force:true});}
 });
});
