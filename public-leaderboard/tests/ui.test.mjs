// Minimal DOM contract simulation for portable CI. Visual layout checked separately in a real browser.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {fixture,args} from './fixture.mjs';
import {domainFixture,professionalFixture} from './domain-fixture.mjs';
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
async function ui(row,dates={schemaVersion:1,releases:[],tests:[]}){
 const ids=['count-hardware','count-models','count-results','count-submissions','date-coverage','hardware-cards','all-hardware','hardware','model','backend','version','quantization','context','suite','workload','protocol','max-peak','max-limit','min-speed','min-quality','sort','direction','secondary','view','columns','domain','domain-protocol','benchmark-table','heads','domain-matrix-panel','matrix-tier','matrix-count','matrix-heads','matrix-results','reset','match-note','shown','results','empty'];
 const options=['hardware','model','backend','version','quantization','context','suite','workload','protocol','sort','direction','secondary','view','columns','domain','domain-protocol'];
 const map=Object.fromEntries(ids.map(id=>[id,new E(options.includes(id)?'select':'div')]));
 map.sort.append(...['hardware','model','peak','limit','speed','quality','useful'].map(x=>new E('option',x,x)));map.sort.value='hardware';
 const source=await fs.readFile(new URL('../site/app.js',import.meta.url),'utf8');
 const ctx={document:{getElementById:id=>map[id],createElement:tag=>new E(tag)},Option:function(label,value){return new E('option',label,value)},fetch:async()=>({ok:true,json:async()=>({schemaVersion:1,contributions:Array.isArray(row)?row:[row],dates})})};
 vm.runInNewContext(source,ctx,{filename:'app.js'});
 // Fetch chain is asynchronous; wait through the real Node event loop once.
 await new Promise(r=>setImmediate(r));return map;
}
const change=(m,id,value)=>{m[id].value=value;m[id].dispatch('input')};
const text=e=>[e.textContent,...e.children.map(text)].join(' ');
const keys=['hardware','model','runtime','coverage','speed','prompt','ttft','e2e','quickQuality','quickUseful','heldoutQuality','heldoutUseful','otherQuality','otherUseful','peak','limit','utilization','headroom'];
const head=(m,key)=>m.heads.children.find(h=>h.attrs['data-key']===(typeof key==='number'?keys[key]:key));
const cell=(m,row,key)=>m.results.children[row].children[m.heads.children.indexOf(head(m,key))];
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
 const header=(index)=>head(m,index).children[0];
 header(4).dispatch('click');assert.match(text(cell(m,0,1)),new RegExp(a.model.repository));assert.match(text(cell(m,2,1)),/example\/no-speed/);assert.equal(head(m,4).attrs['aria-sort'],'descending');
 header(4).dispatch('click');assert.match(text(cell(m,0,1)),/example\/slow/);assert.match(text(cell(m,2,1)),/example\/no-speed/);assert.equal(head(m,4).attrs['aria-sort'],'ascending');
 header(6).dispatch('click');assert.match(text(cell(m,0,1)),new RegExp(a.model.repository));assert.equal(head(m,6).attrs['aria-sort'],'ascending');
 change(m,'secondary','model');assert.equal(m.secondary.disabled,false);for(const k of ['prompt','e2e','quickQuality','quickUseful','heldoutQuality','heldoutUseful','otherQuality','otherUseful','peak','limit','utilization','headroom','hardware','runtime','model','coverage']){assert.ok(m.sort.children.some(o=>o.value===k));change(m,'sort',k);assert.equal(m.results.children.length,3)}
});
test('held-out evidence is separate and not inferred, incompatible repeated metrics show details rather than selecting a value',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),b=structuredClone(a),c=structuredClone(a);b.contributionId='b'.repeat(64);b.model.repository='example/heldout';const h=structuredClone(b.results.find(r=>r.kind==='agent'));h.protocol.suite='standard-heldout';h.protocolSha256='b'.repeat(64);h.metrics.strictSuccesses=0;b.results.push(h);
 c.contributionId='c'.repeat(64);c.model.repository='example/ambiguous';const second=structuredClone(c.results[0]);second.protocol.seed+=1;second.metrics.generationTokensPerSecond=100;c.results.push(second);
 const m=await ui([a,b,c].map(valid));assert.match(text(cell(m,0,1)),/example\/heldout/);assert.match(text(cell(m,0,10)),/0%/);assert.match(text(cell(m,0,3)),/Held-out/);
 const ambiguous=m.results.children.findIndex(r=>text(r.children[1]).includes('example/ambiguous'));assert.match(text(cell(m,ambiguous,4)),/Multiple protocols/);assert.match(text(cell(m,ambiguous,3)),/Runtime ×2/);
});

test('core desktop columns compact numeric cells; presets and hidden sort keys are always accessible',async()=>{
 const row=summarizeGuardedArchive(fixture(),args),m=await ui(row);assert.equal(m.columns.value,'core');assert.equal(m.heads.children.length,11);
 for(const k of ['hardware','model','runtime','coverage','speed','ttft','quickQuality','heldoutQuality','peak'])assert.ok(head(m,k));
 assert.equal(head(m,'prompt'),undefined);assert.ok(!text(cell(m,0,'speed')).includes(row.results[0].protocolSha256.slice(0,12)));
 change(m,'sort','prompt');assert.ok(head(m,'prompt'));assert.equal(m.heads.children.length,12);change(m,'secondary','limit');assert.ok(head(m,'limit'));
 change(m,'columns','all');assert.equal(m.heads.children.length,20);assert.equal(m['benchmark-table'].className,'all-columns');
 change(m,'columns','quality');assert.ok(head(m,'quickUseful'));assert.ok(head(m,'heldoutUseful'));assert.ok(head(m,'prompt'));
 m.reset.dispatch('click');assert.equal(m.heads.children.length,11);assert.equal(m.columns.value,'core');assert.match(text(cell(m,0,3)),new RegExp(row.model.artifactSha256));
});

test('domain selector shows dedicated observed metrics, explicit missing coverage and only complete matched row fingerprints',async()=>{
 const completed=summarizeGuardedArchive(domainFixture(),args),partial=summarizeGuardedArchive(domainFixture({cap:9,completed:5}),args),old=summarizeGuardedArchive(fixture(),args),different=summarizeGuardedArchive(domainFixture(),{...args,badgrCommit:'b'.repeat(40)});
 const m=await ui([completed,partial,old,different]);assert.equal(m.heads.children.length,11);assert.equal(m.results.children.length,4);
 change(m,'domain','python_coding');assert.ok(head(m,'domainQuality'));assert.ok(head(m,'domainUseful'));assert.equal(m.results.children.length,4);assert.match(m['match-note'].textContent,/Informative domain ordering/);
 const exact=m['domain-protocol'].children.filter(x=>x.value);assert.equal(exact.length,2);assert.ok(m.results.children.some(row=>text(row).includes('Not measured')));assert.ok(m.results.children.some(row=>text(row).includes('partial')));
 change(m,'domain-protocol',exact[0].value);assert.equal(m.results.children.length,1);assert.match(m['match-note'].textContent,/Exact matched complete domain protocol/);
 change(m,'sort','domainUseful');assert.match(m['match-note'].textContent,/Exact matched complete domain protocol/);
 change(m,'domain','science');assert.equal(m['domain-protocol'].value,'');assert.equal(m.results.children.length,4);assert.match(m['match-note'].textContent,/Informative domain ordering/);
 m.reset.dispatch('click');assert.equal(m.heads.children.length,11);assert.equal(m.domain.value,'');assert.ok(m.sort.children.every(o=>o.value!=='domainQuality'));
});

test('professional accounting, tabular and bilingual domain columns keep separate protocol and unavailable capabilities',async()=>{
 const domain=summarizeGuardedArchive(domainFixture(),args),prof=summarizeGuardedArchive(professionalFixture(),args),partial=summarizeGuardedArchive(professionalFixture({cap:8,completed:3}),{...args,badgrCommit:'b'.repeat(40)});const m=await ui([domain,prof,partial]);
 for(const k of ['accounting','spreadsheet_tabular','multilingual_fr_en','agent_memory_state','data_analytics','code_maintenance','reasoning_instruction','document_synthesis'])assert.ok(m.domain.children.some(o=>o.value===k));
 change(m,'domain','accounting');assert.equal(m.results.children.length,3);assert.ok(m.results.children.some(r=>text(r).includes('Not measured: multimodal, native XLSX, long-term memory, live web')));const opts=m['domain-protocol'].children.filter(o=>o.value);assert.equal(opts.length,1);assert.ok(opts[0].value.startsWith('professional-work-v1@'));
 change(m,'domain-protocol',opts[0].value);assert.equal(m.results.children.length,1);assert.match(m['match-note'].textContent,/Exact matched complete domain protocol/);
 change(m,'domain','python_coding');assert.equal(m['domain-protocol'].children.filter(o=>o.value).length,1);assert.ok(m['domain-protocol'].children[1].value.startsWith('domain-scorecard-v1@'));
});

test('cumulative scope is separate, cohort-wide peak labeled, partial cumulative rows cannot rank',async()=>{
 const make=(n)=>{const r=summarizeGuardedArchive(domainFixture({cap:27,completed:n}),args),d=r.results.find(x=>x.protocol.suite==='domain-scorecard-v1'),card=d.domainScorecard;delete d.domainScorecard;d.protocol.suite='coverage-resume-v1';d.metrics.functionalSuccesses=null;d.coverageScorecard={protocol:'coverage-resume-v1',fixtureProtocol:'domain-scorecard-v1',batches:n===27?3:1,expected:27,measured:n,complete:n===27,scorecard:card};r.provenance.evidence='completed-guarded-coverage-cohort';r.results=[d];return valid(r)};
 const m=await ui([make(27),make(9),summarizeGuardedArchive(domainFixture(),args)]);assert.equal(m.results.children.length,3);assert.ok(m.results.children.some(r=>text(r).includes('Cohort maximum')));change(m,'domain','python_coding');const opts=m['domain-protocol'].children.filter(o=>o.value.startsWith('coverage-resume-v1@'));assert.equal(opts.length,1);change(m,'domain-protocol',opts[0].value);assert.equal(m.results.children.length,1);assert.match(text(m.results.children[0]),/3 finalized batches/);assert.match(m['match-note'].textContent,/Exact matched complete/);
});

test('all-domain matrix keeps protocols separate and differentiates missing, outside protocol, unmeasured and partial evidence',async()=>{
 const domain=summarizeGuardedArchive(domainFixture(),args),partial=summarizeGuardedArchive(domainFixture({cap:9,completed:0}),args),professional=summarizeGuardedArchive(professionalFixture(),args),none=summarizeGuardedArchive(fixture(),args);const m=await ui([domain,partial,professional,none]);
 m['domain-matrix-panel'].open=true;m['domain-matrix-panel'].dispatch('toggle');
 const matrix=m['matrix-results'],heads=m['matrix-heads'];
 assert.equal(matrix.children.length,4);assert.equal(heads.children.length,23);assert.match(text(matrix),/Outside protocol/);assert.match(text(matrix),/No scorecard/);assert.match(text(matrix),/Not measured/);assert.match(text(matrix),/Partial/);assert.match(text(matrix),/strict/);assert.match(text(matrix.children[0]),/3 complete domains|9 complete domains/);assert.match(m['matrix-count'].textContent,/2 measured scorecards \(2 dedicated\/cumulative\) · 1 empty scorecards/);
 change(m,'matrix-tier','measured');assert.equal(matrix.children.length,2);change(m,'matrix-tier','dedicated-measured');assert.equal(matrix.children.length,2);change(m,'matrix-tier','all');
 const py=heads.children.find(x=>x.attrs['data-key']==='python_coding');py.children[0].dispatch('click');assert.match(text(matrix.children[0]),/Domain study/);assert.match(text(matrix.children[0]),/3\/3 measured/);assert.match(m['matrix-count'].textContent,/informational ordering only/);
 change(m,'matrix-tier','missing');assert.equal(matrix.children.length,1);assert.match(text(matrix),/No scorecard/);
 change(m,'matrix-tier','dedicated');assert.equal(matrix.children.length,3);
 change(m,'view','observations');assert.equal(matrix.children.length,3);
 m.reset.dispatch('click');assert.equal(matrix.children.length,4);
 change(m,'min-quality','51');assert.equal(m.results.children.length,1);assert.equal(matrix.children.length,1);assert.match(text(matrix),/Domain study/);
});

test('release and precise test dates sort both directions with unknowns last and respect observation filter',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),b=structuredClone(a),c=structuredClone(a);
 b.model.repository='example/newer';c.model.repository='example/unknown';[b,c].forEach(valid);
 const release=(r,day)=>({repository:r.model.repository,revision:r.model.revision,model:r.model.repository,releaseDate:day,sourceUrl:'https://example.org/releases/fictional',evidence:'publisher-release-announcement'});
 const d=(r,i,at)=>({contributionId:r.contributionId,protocolSha256:r.results[i].protocolSha256,recordedAt:at,evidence:'guarded-run-record-at'});
 const m=await ui([a,b,c],{schemaVersion:1,releases:[release(a,'2025-01-01'),release(b,'2025-02-01')],tests:[d(a,0,'2026-01-01T10:00:05.456Z'),d(a,1,'2026-01-02T11:00:00.123Z'),d(b,0,'2026-01-03T11:00:00.789Z')]});
 assert.match(m['date-coverage'].textContent,/2\/3 model revisions.*3\/6 observations/);
 for(const key of ['releaseDate','testDate'])assert.ok(head(m,key)&&m.sort.children.some(x=>x.value===key));
 head(m,'releaseDate').children[0].dispatch('click');assert.match(text(cell(m,0,'model')),/example\/newer/);assert.match(text(cell(m,2,'model')),/example\/unknown/);
 head(m,'releaseDate').children[0].dispatch('click');assert.match(text(cell(m,0,'model')),/FICTIONAL-model/);assert.match(text(cell(m,2,'model')),/example\/unknown/);
 assert.match(text(cell(m,0,'releaseDate')),/2025-01-01.*Publisher release/);
 change(m,'sort','testDate');assert.match(text(cell(m,0,'testDate')),/2026-01-03 11:00:00 UTC.*1\/2 observations dated/);assert.match(text(cell(m,2,'testDate')),/Verified test time unavailable/);
 change(m,'direction','asc');assert.match(text(cell(m,0,'testDate')),/2026-01-02 11:00:00 UTC.*2\/2 observations dated/);
 change(m,'protocol',a.results[0].protocolSha256);assert.match(text(cell(m,0,'testDate')),/2026-01-01 10:00:05 UTC/);
 change(m,'view','observations');assert.equal(m.results.children.length,3);assert.match(text(cell(m,0,'testDate')),/Recorded after test/);
 m.reset.dispatch('click');assert.ok(head(m,'releaseDate')&&head(m,'testDate'));
});

test('runtime cells show concise release with exact distinct builds in expandable details',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),b=structuredClone(a);
 a.runtime.version='0.7.0-dev-b12178-03ec60072';b.runtime.version='0.7.0-dev-b12179-0abcdef12';[a,b].forEach(valid);
 const m=await ui([a,b]);assert.equal(m.results.children.length,2);
 const versions=new Set();for(let i=0;i<2;i++){const td=cell(m,i,'runtime');assert.equal(td.children[0].textContent,'CUDA · 0.7.0-dev');assert.match(td.children[1].textContent,/4,096 ctx/);assert.equal(td.children[2].tag,'details');assert.equal(td.children[2].children[0].textContent,'Build details');assert.equal(cell(m,i,'model').children[1].textContent,a.model.quantization);assert.match(cell(m,i,'model').title,new RegExp(a.model.revision));versions.add(td.title);}
 assert.deepEqual([...versions].sort(),['Exact runtime '+a.runtime.version,'Exact runtime '+b.runtime.version]);assert.ok(m.version.children.some(o=>o.value===a.runtime.version)&&m.version.children.some(o=>o.value===b.runtime.version));
 change(m,'version',b.runtime.version);assert.equal(m.results.children.length,1);assert.match(text(cell(m,0,'runtime')),/12179-0abcdef12/);
});
