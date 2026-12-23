// Minimal DOM contract simulation for portable CI. Visual layout checked separately in a real browser.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {fixture,args} from './fixture.mjs';
import {summarizeGuardedArchive} from '../convert.mjs';
import {validateContribution,protocolDigest,contributionDigest} from '../schema.mjs';
function valid(row){for(const r of row.results)r.protocolSha256=protocolDigest(r.protocol,row.provenance.badgrCommit);row.contributionId=contributionDigest(row);return validateContribution(row)}
class E {
 constructor(tag='div',text='',value=''){this.tag=tag;this.textContent=text;this.value=value;this.children=[];this.events={};this.attrs={};this.disabled=false;this.hidden=false;}
 append(...children){this.children.push(...children);if(this.tag==='select'&&this.children.length&&this.children.length===children.length)this.value=this.children[0].value}
 replaceChildren(...children){this.children=[];this.value='';this.append(...children)}
 addEventListener(name,fn){this.events[name]=fn}
 setAttribute(k,v){this.attrs[k]=v}
 querySelector(selector){const m=/^option\[value="([^"]+)"\]$/.exec(selector);return m?this.children.find(x=>x.value===m[1]):null}
 get selectedOptions(){return this.children.filter(x=>x.value===this.value)}
 dispatch(name){this.events[name]?.()}
}
async function ui(row){
 const ids=['count-hardware','count-models','count-results','count-submissions','hardware-cards','all-hardware','hardware','model','backend','version','quantization','context','suite','workload','protocol','max-peak','max-limit','min-speed','min-quality','sort','direction','secondary','view','heads','reset','match-note','shown','results','empty'];
 const options=['hardware','model','backend','version','quantization','context','suite','workload','protocol','sort','direction','secondary','view'];
 const map=Object.fromEntries(ids.map(id=>[id,new E(options.includes(id)?'select':'div')]));
 map.sort.append(...['hardware','model','peak','limit','speed','quality','useful'].map(x=>new E('option',x,x)));map.sort.value='hardware';
 const source=await fs.readFile(new URL('../site/app.js',import.meta.url),'utf8');
 const ctx={document:{getElementById:id=>map[id],createElement:tag=>new E(tag)},Option:function(label,value){return new E('option',label,value)},fetch:async()=>({ok:true,json:async()=>({schemaVersion:1,contributions:Array.isArray(row)?row:[row]})})};
 vm.runInNewContext(source,ctx,{filename:'app.js'});
 // Fetch chain is asynchronous; wait through the real Node event loop once.
 await new Promise(r=>setImmediate(r));return map;
}
const change=(m,id,value)=>{m[id].value=value;m[id].dispatch('input')};
const text=e=>[e.textContent,...e.children.map(text)].join(' ');
const cell=(m,row,col)=>m.results.children[row].children[col];
test('one row per contribution combines measured runtime and quick evidence, preserves raw details and resets',async()=>{
 const row=summarizeGuardedArchive(fixture(),args),m=await ui(row);
 assert.equal(m['count-hardware'].textContent,1);assert.equal(m['count-results'].textContent,2);assert.equal(m.results.children.length,1);
 assert.match(text(cell(m,0,3)),/Runtime \+ Quick/);assert.match(text(cell(m,0,3)),/Held-out not measured/);assert.match(text(cell(m,0,3)),new RegExp(row.provenance.badgrCommit));
 assert.notEqual(cell(m,0,4).children[0].textContent,'—');assert.notEqual(cell(m,0,8).children[0].textContent,'—');assert.match(text(cell(m,0,10)),/Not measured/);
 assert.match(m['match-note'].textContent,/not a ranking/);
 change(m,'view','observations');assert.equal(m.results.children.length,2);change(m,'view','grouped');assert.equal(m.results.children.length,1);
 change(m,'protocol',row.results[1].protocolSha256);assert.equal(m.results.children.length,1);assert.match(m['match-note'].textContent,/Exact matched/);assert.match(text(cell(m,0,4)),/Filtered out/);
 change(m,'min-quality','90');assert.equal(m.results.children.length,0);assert.equal(m.empty.hidden,false);m.reset.dispatch('click');assert.equal(m.results.children.length,1);assert.equal(m.view.value,'grouped');
 m['hardware-cards'].children[0].dispatch('click');assert.notEqual(m.hardware.value,'');assert.equal(m['hardware-cards'].children[0].attrs['aria-pressed'],'true');m['all-hardware'].dispatch('click');assert.equal(m.hardware.value,'');
});
test('informational smoke values have sortable measured numbers but are never a matched ranking',async()=>{
 const f=fixture();f[1].payload.trials[0].usage.outputTokens=5;const row=summarizeGuardedArchive(f,args),m=await ui(row);
 change(m,'protocol',row.results[0].protocolSha256);change(m,'sort','speed');assert.match(m['match-note'].textContent,/informational|not a matched ranking/);assert.equal(m.results.children.length,1);assert.match(text(cell(m,0,4)),/informational/);
});
test('similar workload groups across runner commits remain separate configurations and informational',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),b=summarizeGuardedArchive(fixture(),{...args,badgrCommit:'b'.repeat(40)}),m=await ui([a,b]);
 assert.equal(m.results.children.length,2);assert.notEqual(a.results[1].protocolSha256,b.results[1].protocolSha256);
 const g=m.workload.children.filter(x=>x.value).find(x=>x.textContent.includes(a.results[1].protocol.suite));assert.ok(g.textContent.includes('2 source versions'));
 change(m,'workload',g.value);assert.equal(m.results.children.length,2);assert.match(m['match-note'].textContent,/informative sorting only/);
 change(m,'protocol',a.results[1].protocolSha256);assert.equal(m.results.children.length,1);assert.match(m['match-note'].textContent,/Exact matched/);
 m.workload.dispatch('input');assert.equal(m.protocol.value,'');assert.equal(m.results.children.length,2);
});
test('all numeric headings can sort in both directions, missing always last, and secondary sort is explicit',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),b=structuredClone(a),c=structuredClone(a);
 b.contributionId='b'.repeat(64);b.model.repository='example/slow';b.results[0].metrics.generationTokensPerSecond=4;b.results[0].metrics.ttftMs=200;
 c.contributionId='c'.repeat(64);c.model.repository='example/no-speed';c.results=c.results.filter(r=>r.kind==='agent');
 a.results[0].metrics.generationTokensPerSecond=20;a.results[0].metrics.ttftMs=100;
 const m=await ui([a,b,c].map(valid));assert.equal(m.results.children.length,3);
 const header=(index)=>m.heads.children[index].children[0];
 header(4).dispatch('click');assert.match(text(cell(m,0,1)),new RegExp(a.model.repository));assert.match(text(cell(m,2,1)),/example\/no-speed/);assert.equal(m.heads.children[4].attrs['aria-sort'],'descending');
 header(4).dispatch('click');assert.match(text(cell(m,0,1)),/example\/slow/);assert.match(text(cell(m,2,1)),/example\/no-speed/);assert.equal(m.heads.children[4].attrs['aria-sort'],'ascending');
 header(6).dispatch('click');assert.match(text(cell(m,0,1)),new RegExp(a.model.repository));assert.equal(m.heads.children[6].attrs['aria-sort'],'ascending');
 change(m,'secondary','model');assert.equal(m.secondary.disabled,false);for(const k of ['prompt','e2e','quickQuality','quickUseful','heldoutQuality','heldoutUseful','otherQuality','otherUseful','peak','limit','utilization','headroom','hardware','runtime','model','coverage']){assert.ok(m.sort.children.some(o=>o.value===k));change(m,'sort',k);assert.equal(m.results.children.length,3)}
});
test('held-out evidence is separate and not inferred, incompatible repeated metrics show details rather than selecting a value',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),b=structuredClone(a),c=structuredClone(a);b.contributionId='b'.repeat(64);b.model.repository='example/heldout';const h=structuredClone(b.results.find(r=>r.kind==='agent'));h.protocol.suite='standard-heldout';h.protocolSha256='b'.repeat(64);h.metrics.strictSuccesses=0;b.results.push(h);
 c.contributionId='c'.repeat(64);c.model.repository='example/ambiguous';const second=structuredClone(c.results[0]);second.protocol.seed+=1;second.metrics.generationTokensPerSecond=100;c.results.push(second);
 const m=await ui([a,b,c].map(valid));assert.match(text(cell(m,0,1)),/example\/heldout/);assert.match(text(cell(m,0,10)),/0%/);assert.match(text(cell(m,0,3)),/Held-out/);
 const ambiguous=m.results.children.findIndex(r=>text(r.children[1]).includes('example/ambiguous'));assert.match(text(cell(m,ambiguous,4)),/Multiple protocols/);assert.match(text(cell(m,ambiguous,3)),/Runtime ×2/);
});
