// Minimal DOM contract simulation for portable CI. Visual layout checked separately in a real browser.
import {test} from 'node:test';
import {publicProvenance} from '../provenance-public.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {fixture,args} from './fixture.mjs';
import {syntheticEngineObservation} from '../../packages/badgr-local/tests/enhanced-node/fixtures/engine-observation.mjs';
import {syntheticPythonObservation} from './python-rating-fixture.mjs';
import {syntheticAgenticObservation,syntheticGeneralObservation} from './rating-fixtures.mjs';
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
async function ui(row,dates={schemaVersion:1,releases:[],tests:[]},view='grouped',generalObservations=[],architecture={schemaVersion:1,models:[]},pythonObservations=[],engineObservations=[],artifactDates={schemaVersion:1,artifacts:[]},evidenceOverride=undefined){
 const ids=['pareto-note','pareto-mode','pareto-hardware','pareto-profile','pareto-model','pareto-chart','pareto-list','pareto-detail','efficiency-note','efficiency-workload','efficiency-coverage','efficiency-search','efficiency-rows','efficiency-table','evidence-note','evidence-table','evidence-rows','evidence-source','evidence-coverage','evidence-search','count-hardware','count-models','count-results','count-submissions','date-coverage','python-domain-note','coverage-hidden','show-coverage-only','hardware-cards','all-hardware','hardware','model','backend','version','quantization','architecture','context','suite','workload','protocol','max-peak','max-limit','min-speed','min-quality','quality-filter-scope','quality-filter-note','sort','direction','secondary','view','columns','domain','domain-protocol','benchmark-table','heads','domain-matrix-panel','matrix-tier','matrix-count','matrix-heads','matrix-results','reset','match-note','shown','results','empty','rating-agentic-rows','rating-agentic-profile','rating-agentic-sort','rating-agentic-direction','rating-agentic-note','rating-general-rows','rating-general-profile','rating-general-sort','rating-general-direction','rating-general-note','rating-python-rows','rating-python-profile','rating-python-sort','rating-python-direction','rating-python-note','rating-python-controls','rating-python-table','engine-legacy-note','engine-observation-note','engine-observation-controls','engine-observation-table','engine-observation-rows','engine-observation-scope','engine-observation-profile','engine-observation-metric','engine-observation-direction','engine-measured-matrix','engine-matrix-summary','engine-matrix-metric','engine-matrix-model','engine-matrix-backend','engine-matrix-workload','engine-matrix-lineage','engine-matrix-note','engine-matrix-table','engine-matrix-head','engine-matrix-rows'];
 const options=['pareto-mode','pareto-hardware','pareto-profile','pareto-model','efficiency-workload','efficiency-coverage','evidence-source','evidence-coverage','hardware','model','backend','version','quantization','architecture','context','suite','workload','protocol','quality-filter-scope','sort','direction','secondary','view','columns','domain','domain-protocol','rating-agentic-profile','rating-agentic-sort','rating-agentic-direction','rating-general-profile','rating-general-sort','rating-general-direction','rating-python-profile','rating-python-sort','rating-python-direction','engine-observation-scope','engine-observation-profile','engine-observation-metric','engine-observation-direction','engine-matrix-metric','engine-matrix-model','engine-matrix-backend','engine-matrix-workload','engine-matrix-lineage'];
 const map=Object.fromEntries(ids.map(id=>[id,new E(options.includes(id)?'select':'div')]));
 map.sort.append(...['hardware','model','peak','limit','speed','quality','useful'].map(x=>new E('option',x,x)));map.sort.value='hardware';
 const source=await fs.readFile(new URL('../site/app.js',import.meta.url),'utf8');
 const ctx={document:{getElementById:id=>map[id],createElement:tag=>new E(tag),createElementNS:(_,tag)=>new E(tag)},Option:function(label,value){return new E('option',label,value)},fetch:async url=>({ok:true,json:async()=>url==='./provenance-public.json'?(evidenceOverride??null):url==='./artifact-dates.json'?artifactDates:({schemaVersion:1,contributions:Array.isArray(row)?row:[row],dates,generalObservations,architecture,pythonObservations,engineObservations})})};
 vm.runInNewContext(source,ctx,{filename:'app.js'});
 // Fetch chain is asynchronous; wait through the real Node event loop once.
 await new Promise(r=>setImmediate(r));if(view!=='decision'){map.view.value=view;map.view.dispatch('input')}return map;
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
 change(m,'min-quality','90');assert.equal(m.results.children.length,0);assert.equal(m.empty.hidden,false);m.reset.dispatch('click');assert.equal(m.results.children.length,1);assert.equal(m.view.value,'decision');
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
 m.reset.dispatch('click');change(m,'view','grouped');assert.equal(matrix.children.length,4);
 change(m,'quality-filter-scope','any-measured');change(m,'min-quality','51');assert.equal(m.results.children.length,1);assert.equal(matrix.children.length,1);assert.match(text(matrix),/Domain study/);
});

test('release and precise test dates sort both directions with unknowns last and respect observation filter',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),b=structuredClone(a),c=structuredClone(a);
 b.model.repository='example/newer';c.model.repository='example/unknown';[b,c].forEach(valid);
 const release=(r,day)=>({repository:r.model.repository,revision:r.model.revision,model:r.model.repository,releaseDate:day,sourceUrl:'https://example.org/releases/fictional',evidence:'publisher-release-announcement'});
 const d=(r,i,at)=>({contributionId:r.contributionId,protocolSha256:r.results[i].protocolSha256,recordedAt:at,evidence:'guarded-run-record-at'});
 const m=await ui([a,b,c],{schemaVersion:1,releases:[release(a,'2025-01-01'),release(b,'2025-02-01')],tests:[d(a,0,'2026-01-01T10:00:05.456Z'),d(a,1,'2026-01-02T11:00:00.123Z'),d(b,0,'2026-01-03T11:00:00.789Z')]});
 assert.match(m['date-coverage'].textContent,/2\/3 exact artifacts.*3\/6 observations/);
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

function coverageContribution(base,measured,variant={}){
 const domain=summarizeGuardedArchive(domainFixture({cap:27,completed:measured}),args),r=domain.results.find(x=>x.protocol.suite==='domain-scorecard-v1'),card=r.domainScorecard;delete r.domainScorecard;r.protocol.suite='coverage-resume-v1';r.metrics.functionalSuccesses=null;r.coverageScorecard={protocol:'coverage-resume-v1',fixtureProtocol:'domain-scorecard-v1',batches:measured/9,expected:27,measured,complete:measured===27,scorecard:card};
 const c=structuredClone(base);c.results=[r];c.provenance.evidence='completed-guarded-coverage-cohort';Object.assign(c.runtime,variant);return valid(c);
}
const recorded=(c,r,at)=>({contributionId:c.contributionId,protocolSha256:r.protocolSha256,recordedAt:at,evidence:r.protocol.suite==='coverage-resume-v1'?'guarded-coverage-batch-record-at':'guarded-run-record-at'});
test('default decision view joins only exact public configuration and displays one latest real observation, not a pooled score',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),c9=coverageContribution(a,9),c18=coverageContribution(a,18),other=coverageContribution(a,9,{cacheTypeK:'q8_0'});
 const repeated=structuredClone(a);repeated.results=[repeated.results[0]];repeated.results[0].metrics.generationTokensPerSecond=99;valid(repeated);
 const tests=[...a.results.map(r=>recorded(a,r,'2026-01-01T10:00:00.000Z')),recorded(c9,c9.results[0],'2026-01-02T10:00:00.000Z'),recorded(c18,c18.results[0],'2026-01-03T10:00:00.000Z'),recorded(other,other.results[0],'2026-01-04T10:00:00.000Z'),recorded(repeated,repeated.results[0],'2026-01-02T10:00:00.000Z')];
 const m=await ui([a,c9,c18,other,repeated],{schemaVersion:1,releases:[],tests},'decision');assert.equal(m.view.value,'decision');assert.equal(m.results.children.length,1);
 assert.match(m['coverage-hidden'].textContent,/1 coverage-only configurations hidden/);
 assert.match(text(cell(m,0,'speed')),/99.*Latest of 2/);assert.match(text(cell(m,0,'quickQuality')),/50%/);
 const evidence=text(cell(m,0,'coverage'));assert.match(evidence,/18\/27 measured.*Latest of 2 reports/);assert.match(evidence,/9\/27 measured/);assert.match(evidence,/All 5 exact observations/);assert.doesNotMatch(cell(m,0,'coverage').children[0].textContent,/27\/27/);assert.match(m['match-note'].textContent,/not an overall rank/);
 m['show-coverage-only'].checked=true;m['show-coverage-only'].dispatch('input');assert.equal(m.results.children.length,2);
 m['show-coverage-only'].checked=false;m['show-coverage-only'].dispatch('input');assert.equal(m.results.children.length,1);
 m['domain-matrix-panel'].open=true;m['domain-matrix-panel'].dispatch('toggle');assert.equal(m['matrix-results'].children.filter(r=>text(r).includes('Cumulative')).length,3);
 change(m,'view','grouped');assert.equal(m.results.children.length,5);change(m,'view','observations');assert.equal(m.results.children.length,6);
 m.reset.dispatch('click');assert.equal(m.view.value,'decision');assert.equal(m.results.children.length,1);
});
test('decision view avoids arbitrary latest selection when repeated observations lack time, partial domain displays observed denominator and neutral styling',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),c9=coverageContribution(a,9),c18=coverageContribution(a,18),repeat=structuredClone(a);repeat.results=[repeat.results[0]];repeat.results[0].metrics.generationTokensPerSecond=99;valid(repeat);
 const m=await ui([a,c9,c18,repeat],{schemaVersion:1,releases:[],tests:[recorded(c9,c9.results[0],'2026-01-02T10:00:00.000Z')]},'decision');assert.equal(m.results.children.length,1);assert.match(text(cell(m,0,'speed')),/Multiple observations; latest unverified/);assert.match(text(cell(m,0,'coverage')),/Multiple coverage reports/);
 change(m,'domain','python_coding');assert.match(text(cell(m,0,'domainQuality')),/Multiple reports; latest unverified/);
 change(m,'view','grouped');// Exact partial rows remain visible in the matrix.
 m['domain-matrix-panel'].open=true;m['domain-matrix-panel'].dispatch('toggle');const idx=m['matrix-heads'].children.findIndex(h=>h.attrs['data-key']==='python_coding');
 assert.ok(m['matrix-results'].children.some(row=>text(row.children[idx]).includes('1/3 coverage')&&text(row.children[idx]).includes('observed')&&row.children[idx].children[0].className==='partial-evidence'));
 assert.ok(m['matrix-results'].children.every(row=>!text(row.children[idx]).includes('0%')||!text(row.children[idx]).includes('1/3 coverage')));
});

test('actual public site registry groups exact configurations without hiding coverage evidence or changing metrics',async()=>{
 const {loadContributions}=await import('../build.mjs'),{loadDateMetadata}=await import('../dates.mjs');
 const contributions=await loadContributions(),dates=await loadDateMetadata(new URL('../dates.json',import.meta.url),contributions);
 const key=c=>JSON.stringify([c.model,c.hardware,c.runtime].map(o=>Object.entries(o).sort(([a],[b])=>a.localeCompare(b))));
 const groups=new Map();for(const c of contributions){const k=key(c);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(c)}
 const actionable=g=>g.some(c=>c.results.some(r=>!['domain-scorecard-v1','professional-work-v1','coverage-resume-v1'].includes(r.protocol.suite)));
 const expected=[...groups.values()].filter(actionable).length,hidden=groups.size-expected;
 const m=await ui(contributions,dates,'decision');assert.equal(m.results.children.length,expected);assert.match(m['shown'].textContent,new RegExp(contributions.reduce((n,c)=>n+c.results.length,0)+' filtered observations'));
 if(hidden)assert.match(m['coverage-hidden'].textContent,new RegExp(hidden+' coverage-only'));
 assert.ok(m.results.children.some(row=>text(row).includes('measured')&&text(row).includes('Cumulative')&&text(row).includes('gen tok/s')));
 m['show-coverage-only'].checked=true;m['show-coverage-only'].dispatch('input');assert.equal(m.results.children.length,groups.size);
 change(m,'view','observations');assert.equal(m.results.children.length,contributions.reduce((n,c)=>n+c.results.length,0));
});

test('decision date sort uses original contribution timestamp and source-specific measurement, unknown groups last both ways',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),b=coverageContribution(a,9),other=structuredClone(a),unknown=structuredClone(a);
 other.model.repository='example/newer-release';unknown.model.repository='example/unknown-date';[other,unknown].forEach(valid);
 const release=(r,date)=>({repository:r.model.repository,revision:r.model.revision,model:r.model.repository,releaseDate:date,sourceUrl:'https://example.org/releases/fictional',evidence:'publisher-release-announcement'});
 const tests=[...a.results.map(r=>recorded(a,r,'2026-01-01T10:00:00.000Z')),recorded(b,b.results[0],'2026-01-04T10:00:00.000Z'),...other.results.map(r=>recorded(other,r,'2026-01-03T10:00:00.000Z'))];
 const m=await ui([a,b,other,unknown],{schemaVersion:1,releases:[release(a,'2025-01-01'),release(other,'2025-02-01')],tests},'decision');
 change(m,'sort','testDate');assert.match(text(cell(m,0,'testDate')),/2026-01-04.*3\/3 observations dated/);assert.match(text(cell(m,2,'model')),/unknown-date/);
 change(m,'direction','asc');assert.match(text(cell(m,0,'model')),/newer-release/);assert.match(text(cell(m,2,'model')),/unknown-date/);
 change(m,'sort','releaseDate');assert.match(text(cell(m,0,'model')),/newer-release/);change(m,'direction','asc');assert.match(text(cell(m,0,'model')),/FICTIONAL-model/);assert.match(text(cell(m,2,'model')),/unknown-date/);
});

test('decision memory sorts actual peak, ceiling, utilization and headroom null-last in both directions',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),b=structuredClone(a),u=structuredClone(a),u2=structuredClone(a);
 b.model.repository='example/higher-peak';b.memory.peakBytes=5*2**30;b.memory.ceilingBytes=7*2**30;valid(b);
 u.model.repository='example/unknown-memory';u.results=[u.results[0]];valid(u);
 u2.model.repository=u.model.repository;u2.results=[u2.results[0]];u2.results[0].metrics.generationTokensPerSecond+=1;valid(u2);
 const m=await ui([a,b,u,u2],{schemaVersion:1,releases:[],tests:[]},'decision');assert.equal(m.results.children.length,3);
 for(const [k,ascFirst,descFirst] of [['peak','FICTIONAL-model','higher-peak'],['limit','higher-peak','FICTIONAL-model'],['utilization','FICTIONAL-model','higher-peak'],['headroom','higher-peak','FICTIONAL-model']]){
  change(m,'sort',k);change(m,'direction','asc');assert.match(text(cell(m,0,'model')),new RegExp(ascFirst));assert.match(text(cell(m,2,'model')),/unknown-memory/);assert.equal(cell(m,2,k).children[0].textContent,'—');
  change(m,'direction','desc');assert.match(text(cell(m,0,'model')),new RegExp(descFirst));assert.match(text(cell(m,2,'model')),/unknown-memory/);
 }
 assert.equal(cell(m,0,'headroom').children[0].textContent,'5 GiB');assert.equal(cell(m,1,'headroom').children[0].textContent,'2 GiB');
});

test('separate rating panels show meaningful zero vs unmeasured, never infer from ordinary Quick/Other data',async()=>{
 const old=summarizeGuardedArchive(fixture(),args),empty=await ui(old);
 assert.match(empty['rating-agentic-note'].textContent,/Unmeasured/);assert.match(empty['rating-general-note'].textContent,/Unmeasured/);assert.equal(empty['rating-agentic-rows'].children.length,0);assert.equal(empty['rating-general-rows'].children.length,0);
 const a=syntheticAgenticObservation({earned:0}),g=syntheticGeneralObservation({earned:0}),m=await ui(a,undefined,'decision',[g]);
 assert.equal(m['rating-agentic-rows'].children.length,1);assert.equal(m['rating-general-rows'].children.length,1);
 assert.match(text(m['rating-agentic-rows'].children[0]),/0%.*0\/216 objective criteria/);assert.match(text(m['rating-general-rows'].children[0]),/0%.*0\/108 objective criteria/);
 change(m,'columns','quality');assert.match(text(cell(m,0,'otherQuality')),/Not measured/);assert.match(text(cell(m,0,'quickQuality')),/Not measured/);
 change(m,'protocol',a.results[0].protocolSha256);assert.match(m['match-note'].textContent,/independently/);
 const partial=structuredClone(a);partial.results[0].agenticScorecard.complete=false;const wrong=structuredClone(a);wrong.results[0].protocol.framework='hermes';const bad=structuredClone(g);bad.complete=false;const mismatch=structuredClone(g);mismatch.closedBook.toolsExecuted=1;
 const denied=await ui([partial,wrong],undefined,'decision',[bad,mismatch]);assert.equal(denied['rating-agentic-rows'].children.length,0);assert.equal(denied['rating-general-rows'].children.length,0);
});
test('objective ratings sort independently, exact comparison profiles filter distinct configurations, UTC unknown last',async()=>{
 const a=syntheticAgenticObservation({name:'fixture/zero',earned:0}),b=syntheticAgenticObservation({name:'fixture/high',earned:4}),c=syntheticAgenticObservation({name:'fixture/different-runtime',earned:1,runtimeVersion:'b1235-abcdef01234'});
 const g1=syntheticGeneralObservation({name:'fixture/general-zero',earned:0,cohort:'a'.repeat(64),date:'2026-12-24T12:00:00.000Z'}),g2=syntheticGeneralObservation({name:'fixture/general-high',earned:2,cohort:'f'.repeat(64),date:'2026-12-24T11:00:00.000Z'}),g3=syntheticGeneralObservation({name:'fixture/general-other-device',earned:1,cohort:'e'.repeat(64),hardwareDigest:'d'.repeat(64)});
 const dates={schemaVersion:1,releases:[],tests:[a,b].map((x,i)=>({contributionId:x.contributionId,protocolSha256:x.results[0].protocolSha256,recordedAt:i?'2026-12-24T11:00:00.000Z':'2026-12-24T12:00:00.000Z',evidence:'guarded-coverage-batch-record-at'}))};
 const m=await ui([a,b,c],dates,'decision',[g1,g2,g3]),ar=()=>m['rating-agentic-rows'].children,gr=()=>m['rating-general-rows'].children;
 assert.match(text(ar()[0]),/fixture\/high/);assert.match(text(gr()[0]),/fixture\/general-high/);assert.match(m['rating-agentic-note'].textContent,/informational/);
 change(m,'rating-agentic-direction','asc');assert.match(text(ar()[0]),/fixture\/zero/);assert.match(text(gr()[0]),/fixture\/general-high/);
 change(m,'rating-general-sort','date');assert.match(text(gr()[0]),/fixture\/general-zero/);
 change(m,'rating-agentic-sort','date');assert.match(text(ar().at(-1)),/different-runtime/);change(m,'rating-agentic-direction','desc');assert.match(text(ar()[0]),/fixture\/zero/);assert.match(text(ar().at(-1)),/different-runtime/);
 assert.equal(m['rating-agentic-profile'].children.length,3);assert.equal(m['rating-general-profile'].children.length,3);assert.equal(new Set(m['rating-general-profile'].children.map(x=>x.textContent)).size,3);
 const agenticMatch=m['rating-agentic-profile'].children.find(x=>x.value&&x.value.includes(a.runtime.version));change(m,'rating-agentic-profile',agenticMatch.value);assert.equal(ar().length,2);assert.match(m['rating-agentic-note'].textContent,/Exact matched profile/);
 const generalMatch=m['rating-general-profile'].children.find(x=>x.value&&x.value.includes(g1.hardware.identityDigest));change(m,'rating-general-profile',generalMatch.value);assert.equal(gr().length,2);assert.match(m['rating-general-note'].textContent,/Exact matched profile/);
});

test('rating profile labels retain human version and stable duplicate numbers; digests are exact evidence only',async()=>{
 const a=syntheticAgenticObservation({comparison:'a'.repeat(64)}),b=syntheticAgenticObservation({name:'fixture/agentic-b',comparison:'b'.repeat(64)});
 const g=syntheticGeneralObservation({cohort:'c'.repeat(64)}),h=syntheticGeneralObservation({name:'fixture/general-b',cohort:'d'.repeat(64),hardwareDigest:'a'.repeat(64)});
 const m=await ui([a,b],undefined,'decision',[g,h]),reverse=await ui([b,a],undefined,'decision',[h,g]);
 for(const kind of ['agentic','general']){
  const opts=m['rating-'+kind+'-profile'].children.filter(x=>x.value),other=reverse['rating-'+kind+'-profile'].children.filter(x=>x.value);
  assert.equal(opts.length,2);assert.deepEqual(opts.map(x=>[x.value,x.textContent]),other.map(x=>[x.value,x.textContent]));
  assert.match(opts[0].textContent,/Profile 1$/);assert.match(opts[1].textContent,/Profile 2$/);
  for(const o of opts){assert.doesNotMatch(o.textContent,/[a-f0-9]{7,}/);assert.match(o.textContent,/NVIDIA GeForce RTX 2060 SUPER/);assert.match(o.textContent,/CUDA.*build [0-9]+.*ctx/);}
  const rows=m['rating-'+kind+'-rows'].children;
  for(const tr of rows){const td=tr.children.at(-1),primary=td.children[0].textContent,exact=td.children[1];
   assert.ok(opts.some(o=>o.textContent===primary));assert.doesNotMatch(primary,/[a-f0-9]{7,}/);assert.equal(exact.tag,'details');assert.match(text(exact),/Exact evidence/);assert.match(text(exact),/[a-f0-9]{64}/);
  }
  change(m,'rating-'+kind+'-profile',opts[1].value);assert.equal(m['rating-'+kind+'-rows'].children.length,1);
 }
});

test('exact public model card and pinned revision links cover all historical rows, ratings and domains without rewriting identity',async()=>{
 const {loadContributions}=await import('../build.mjs'),{loadDateMetadata}=await import('../dates.mjs');
 const contributions=await loadContributions(),dates=await loadDateMetadata(new URL('../dates.json',import.meta.url),contributions);
 const a=syntheticAgenticObservation(),g=syntheticGeneralObservation();
 const m=await ui([...contributions,a],dates,'decision',[g]);
 const anchors=e=>[...(e.tag==='a'?[e]:[]),...e.children.flatMap(anchors)];
 const check=(e,model)=>{const links=anchors(e);assert.equal(links.length,2);assert.equal(links[0].href,'https://huggingface.co/'+model.repository);assert.equal(links[1].href,links[0].href+'/tree/'+model.revision);for(const l of links){assert.equal(l.target,'_blank');assert.equal(l.rel,'noopener noreferrer');}assert.match(links[0].textContent,/Model card/);};
 change(m,'view','observations');
 for(let i=0;i<m.results.children.length;i++){const e=cell(m,i,'model'),repo=e.children[0].textContent;const links=anchors(e);const exact=[...contributions,a].find(c=>c.model.repository===repo&&links[1]?.href.endsWith(c.model.revision));assert.ok(exact,repo);check(e,exact.model);}
 check(m['rating-agentic-rows'].children[0].children[0],a.model);check(m['rating-general-rows'].children[0].children[0],g.model);
 m['domain-matrix-panel'].open=true;m['domain-matrix-panel'].dispatch('toggle');assert.ok(m['matrix-results'].children.length>0);for(const row of m['matrix-results'].children){assert.equal(anchors(row).filter(x=>x.textContent.includes('Model card')).length,1);}
 const bad=structuredClone(contributions[0]);bad.model.repository='bad/../external';const unsafe=await ui(bad);assert.equal(anchors(cell(unsafe,0,'model')).length,0);
});

test('exact architecture evidence is compact, filterable and separates declared model capability from requested/effective runtime settings',async()=>{
 const {loadContributions}=await import('../build.mjs');
 const {loadDateMetadata}=await import('../dates.mjs');
 const {loadArchitectureMetadata}=await import('../architecture-metadata.mjs');
 const c=await loadContributions(),dates=await loadDateMetadata(new URL('../dates.json',import.meta.url),c),traits=await loadArchitectureMetadata(new URL('../architecture.json',import.meta.url),c);
 assert.equal(traits.models.length,18);
 const m=await ui(c,dates,'observations',[],traits);assert.equal(m.results.children.length,c.reduce((n,x)=>n+x.results.length,0));
 assert.ok(m['architecture'].children.some(x=>x.textContent==='Dense'));assert.ok(m['architecture'].children.some(x=>x.textContent.includes('Hybrid')));
 assert.ok(m.results.children.some(row=>text(row).includes('DFlash capability: Declared supported (target)')));
 assert.ok(m.results.children.every(row=>text(row).includes('Flash Attention effective: Unknown')&&text(row).includes('MTP used: Unknown · DFlash used: Unknown')));
 assert.ok(m.results.children.some(row=>text(row).includes('FA requested: On')));assert.ok(m.results.children.some(row=>text(row).includes('FA requested: Default')));
 change(m,'architecture','hybrid-dense');assert.ok(m.results.children.length>0);assert.ok(m.results.children.every(row=>text(row).includes('Architecture: Hybrid · dense')&&text(row).includes('(repo)')));
 change(m,'architecture','unknown');assert.ok(m.results.children.length>0);assert.ok(m.results.children.every(row=>text(row).includes('Architecture: Unknown')));
 const wrong=structuredClone(c[0]);wrong.model.artifactSha256='e'.repeat(64);const unmatched=await ui(wrong,undefined,'decision',[],traits);assert.match(text(cell(unmatched,0,'model')),/Architecture: Unknown/);
});

test('Python domain explicitly explains strict tool workflow and separate unmeasured direct-code ability without altering scores',async()=>{
 const {loadContributions}=await import('../build.mjs');
 const rows=await loadContributions(),m=await ui(rows,undefined,'observations');
 assert.equal(m['python-domain-note'].hidden,true);
 change(m,'domain','python_coding');assert.equal(m['python-domain-note'].hidden,false);
 assert.match(m['python-domain-note'].textContent,/native write_file.*hidden tests.*exact final reply DONE.*0% strict task score.*direct chat response.*not measured/);
 const n=m.results.children.length;assert.ok(n>0);assert.ok(m.results.children.some((_,i)=>/0%|0\/[1-3] observed/.test(text(cell(m,i,'domainQuality')))));
 m['domain-matrix-panel'].open=true;m['domain-matrix-panel'].dispatch('toggle');const idx=m['matrix-heads'].children.findIndex(h=>h.attrs['data-key']==='python_coding');
 assert.match(text(m['matrix-heads'].children[idx]),/Python tasks \(strict\)/);
 assert.ok(m['matrix-results'].children.some(row=>typeof row.children[idx].title==='string'&&row.children[idx].title.includes('native write_file')));
 change(m,'domain','science');assert.equal(m['python-domain-note'].hidden,true);m.reset.dispatch('click');assert.equal(m['python-domain-note'].hidden,true);
 const html=await fs.readFile(new URL('../site/index.html',import.meta.url),'utf8');assert.match(html,/Python tasks are strict agent-task outcomes, not a general Python rating/);
});

test('independent Python code generation panel: empty/not measured, complete zero, exact-profile filter and independent sorting',async()=>{const row=summarizeGuardedArchive(fixture(),args),none=await ui(row);assert.match(none['rating-python-note'].textContent,/Not measured/);assert.equal(none['rating-python-rows'].children.length,0);assert.equal(none['rating-python-controls'].hidden,true);assert.equal(none['rating-python-table'].hidden,true);const a=syntheticPythonObservation({name:'low',passed:0,format:12}),b=syntheticPythonObservation({name:'high',passed:33,format:4}),c=syntheticPythonObservation({name:'other',passed:36,profile:'two',testedAt:'2026-01-03T00:00:00.000Z'}),bad=syntheticPythonObservation({name:'bad'});bad.groups.measured=35;const m=await ui(row,undefined,'decision',[],undefined,[a,b,c,bad]);const body=m['rating-python-rows'];assert.equal(body.children.length,3);assert.equal(m['rating-python-controls'].hidden,false);assert.equal(m['rating-python-table'].hidden,false);assert.match(text(body.children[0]),/example\/other/);assert.match(text(body.children[2]),/example\/low.*0%.*0\/36/);assert.equal(m.results.children.length,none.results.children.length);assert.equal(m['rating-general-rows'].children.length,0);assert.equal(m['rating-agentic-rows'].children.length,0);assert.match(m['rating-python-note'].textContent,/informational/);const profile=m['rating-python-profile'].children.filter(o=>o.value);assert.equal(profile.length,2);assert.ok(profile.every(o=>!/\b[a-f0-9]{12,}\b/.test(o.textContent)));const key=profile.find(o=>o.value.includes(b.runtime.sourceClosureDigest)).value;change(m,'rating-python-profile',key);assert.equal(body.children.length,2);assert.match(m['rating-python-note'].textContent,/Exact matched/);assert.equal(m['rating-python-table'].hidden,false);assert.match(text(body.children[0]),/example\/high/);change(m,'rating-python-profile','missing-profile');assert.equal(body.children.length,0);assert.equal(m['rating-python-controls'].hidden,false);assert.equal(m['rating-python-table'].hidden,true);assert.match(m['rating-python-note'].textContent,/No completed observations for this exact profile/);change(m,'rating-python-profile',key);assert.equal(m['rating-python-table'].hidden,false);change(m,'rating-python-sort','format');assert.match(text(body.children[0]),/example\/low/);change(m,'rating-python-direction','asc');assert.match(text(body.children[0]),/example\/high/);assert.match(text(body.children[0]),/2026-01-02/);assert.ok(body.children[0].children[0].children.some(el=>text(el).includes('Model card'))||JSON.stringify(body.children[0].children[0]).includes('huggingface.co'));});

test('engine evidence panel keeps existing metrics, hides empty controls/table, and distinguishes matched controlled, informational, measured/unavailable and no match',async()=>{const row=summarizeGuardedArchive(fixture(),args),none=await ui(row);assert.match(none['engine-legacy-note'].textContent,/legacy, not reclassified/);assert.match(none['engine-observation-note'].textContent,/Not measured/);assert.equal(none['engine-observation-controls'].hidden,true);assert.equal(none['engine-observation-table'].hidden,true);const a=syntheticEngineObservation({speed:10}),b=syntheticEngineObservation({speed:20,buildDigest:'b'.repeat(64)}),untested=syntheticEngineObservation({name:'unavailable',kind:'untested'}),bad=syntheticEngineObservation({name:'invalid'});bad.metrics.generationTokensPerSecond.value=null;const m=await ui(row,undefined,'decision',[],undefined,[],[a,b,untested,bad]);assert.equal(m.results.children.length,none.results.children.length);assert.equal(m['engine-observation-rows'].children.length,3);assert.equal(m['engine-observation-controls'].hidden,false);assert.equal(m['engine-observation-table'].hidden,false);const body=m['engine-observation-rows'];assert.match(text(body.children[0]),/20.*Native decode counter/);assert.match(text(body.children[2]),/Untested.*Unavailable/);assert.match(m['engine-observation-note'].textContent,/Informational ordering/);const key=m['engine-observation-profile'].children.find(o=>o.value===a.comparison.fingerprint).value;assert.ok(m['engine-observation-profile'].children.every(o=>!/\b[a-f0-9]{12,}\b/.test(o.textContent)));change(m,'engine-observation-profile',key);assert.match(m['engine-observation-note'].textContent,/Exact controlled comparison/);assert.equal(body.children.length,2);change(m,'engine-observation-metric','ttftMs');assert.match(m['engine-observation-note'].textContent,/Informational ordering/);assert.ok(body.children.every(r=>text(r).includes('Unavailable')));change(m,'engine-observation-profile','none');assert.equal(body.children.length,0);assert.equal(m['engine-observation-controls'].hidden,false);assert.equal(m['engine-observation-table'].hidden,true);assert.match(m['engine-observation-note'].textContent,/No observations/);});

test('measured-only engine/model matrix displays individual real legacy reports separately from independent observations, never invents a missing value',async()=>{const legacy=summarizeGuardedArchive(fixture(),args),a=syntheticEngineObservation({speed:20}),u=syntheticEngineObservation({name:'untested',kind:'untested'});const m=await ui(legacy,undefined,'decision',[],undefined,[],[a,u]);assert.equal(m['engine-measured-matrix'].hidden,false);assert.match(m['engine-matrix-note'].textContent,/measured metric reports.*informational, no pooled rank/);assert.equal(m['engine-matrix-table'].hidden,false);const h=m['engine-matrix-head'],body=m['engine-matrix-rows'];assert.ok(h.children.some(x=>text(x).includes('(legacy)')));assert.ok(h.children.some(x=>text(x).includes('(independent)')));assert.match(text(body),/example\/fixture/);assert.doesNotMatch(text(body),/example\/untested/);assert.match(text(body),/No measured report/);assert.match(text(body),/legacy unspecified/i);change(m,'engine-matrix-lineage','legacy');assert.ok(h.children.every(x=>!text(x).includes('(independent)')));assert.doesNotMatch(text(body),/example\/fixture/);change(m,'engine-matrix-metric','ttftMs');assert.equal(m['engine-matrix-table'].hidden,true);assert.match(m['engine-matrix-note'].textContent,/No measured reports.*No compatibility or zero-score/);change(m,'engine-matrix-metric','legacyStrictFraction');assert.equal(m['engine-matrix-table'].hidden,false);assert.match(text(body),/Legacy strict task outcome.*not direct-code or engine quality/);change(m,'engine-matrix-lineage','independent');change(m,'engine-matrix-metric','generationTokensPerSecond');assert.equal(body.children.length,1);assert.match(text(body),/20.*Native decode counter/);assert.equal(m['count-results'].textContent,2);});
test('actual latest public data matrix shows only observed legacy reports and preserves all archived counts',async()=>{const {loadContributions}=await import('../build.mjs'),{loadDateMetadata}=await import('../dates.mjs'),contributions=await loadContributions(),dates=await loadDateMetadata(new URL('../dates.json',import.meta.url),contributions),expected=contributions.flatMap(c=>c.results.filter(r=>r.kind==='performance'&&r.metrics.completed>0&&Number.isFinite(r.metrics.generationTokensPerSecond)&&r.metrics.generationTokensPerSecond>0).map(()=>c)),m=await ui(contributions,dates,'decision');assert.equal(m['count-results'].textContent,contributions.reduce((n,c)=>n+c.results.length,0));assert.match(m['engine-matrix-note'].textContent,new RegExp('^'+expected.length+' measured metric reports'));assert.equal(m['engine-matrix-head'].children.length,new Set(expected.map(c=>c.runtime.backend)).size+1);assert.ok(m['engine-matrix-head'].children.slice(1).every(x=>text(x).includes('(legacy)')));assert.equal(m['engine-matrix-rows'].children.length,new Set(expected.map(c=>JSON.stringify([c.model.repository,c.model.revision,c.model.artifactSha256,c.model.quantization]))).size);change(m,'engine-matrix-metric','legacyPeakBytes');assert.match(m['engine-matrix-note'].textContent,new RegExp('^'+contributions.filter(c=>Number.isFinite(c.memory?.peakBytes)&&c.memory.peakBytes>0).length+' measured metric reports'));assert.match(text(m['engine-matrix-rows']),/whole contribution, not per-case/);change(m,'engine-matrix-metric','ttftMs');assert.equal(m['engine-matrix-table'].hidden,true);assert.match(m['engine-matrix-note'].textContent,/No measured reports/);});

test('exact artifact date and model identity cannot leak to an unrelated sibling under the same revision',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),b=structuredClone(a);b.model.artifactSha256='f'.repeat(64);valid(b);
 const release={repository:a.model.repository,revision:a.model.revision,model:'fixture/Reviewed-identity',releaseDate:'2025-12-31',sourceUrl:'https://example.org/releases/fictional',evidence:'publisher-release-announcement'};
 const exact={...release,artifactSha256:a.model.artifactSha256,evidence:'legacy-reviewed-publisher-release-link'};
 const m=await ui([a,b],{schemaVersion:1,releases:[release],tests:[]},'decision',[],{schemaVersion:1,models:[]},[],[],{schemaVersion:1,artifacts:[exact]});
 assert.match(m['date-coverage'].textContent,/1\/2 exact artifacts/);change(m,'sort','releaseDate');
 assert.match(text(cell(m,0,'model')),/Reviewed-identity/);assert.doesNotMatch(text(cell(m,1,'model')),/Reviewed-identity/);
 assert.match(text(cell(m,0,'releaseDate')),/2025-12-31/);assert.match(text(cell(m,1,'releaseDate')),/Publisher date unavailable/);
 change(m,'direction','asc');assert.match(text(cell(m,1,'releaseDate')),/Publisher date unavailable/);
});

test('public provenance exact join, source and coverage filter, missing samples and stale evidence refusal',async()=>{
 const row=summarizeGuardedArchive(fixture(),args),dates={schemaVersion:1,releases:[],tests:[]};
 const evidence=publicProvenance({contributions:[row],dates});
 const m=await ui(row,dates,'grouped',[],{schemaVersion:1,models:[]},[],[],{schemaVersion:1,artifacts:[]},evidence);
 assert.equal(m['evidence-rows'].children.length,2);
 assert.match(text(m['evidence-rows']),/Locally measured/);
 assert.match(text(m['evidence-rows']),/Sample count unavailable/);
 assert.match(text(m['evidence-rows']),/Measurement source URL not recorded/);
 assert.match(text(m['evidence-rows']),/Recorded time unavailable/);
 assert.ok(!text(m['evidence-rows']).includes(row.contributionId));
 change(m,'evidence-source','unmeasured');assert.equal(m['evidence-rows'].children.length,0);
 change(m,'evidence-source','locally-measured');change(m,'evidence-search','impossible');assert.equal(m['evidence-rows'].children.length,0);
 change(m,'evidence-search','');assert.equal(m['evidence-rows'].children.length,2);
 const bad=structuredClone(evidence);bad.observations[0].id='invalid';
 const n=await ui(row,dates,'grouped',[],{schemaVersion:1,models:[]},[],[],{schemaVersion:1,artifacts:[]},bad);
 assert.equal(n['evidence-table'].hidden,true);assert.match(n['evidence-note'].textContent,/inconsistent/);assert.equal(n.results.children.length,1);
});

test('actual public archive evidence projection renders all observations and filters exact coverage',async()=>{
 const {loadContributions}=await import('../build.mjs'),{loadDateMetadata}=await import('../dates.mjs');
 const contributions=await loadContributions(),dates=await loadDateMetadata(new URL('../dates.json',import.meta.url),contributions);
 const e=publicProvenance({contributions,dates}),m=await ui(contributions,dates,'decision',[],{schemaVersion:1,models:[]},[],[],{schemaVersion:1,artifacts:[]},e);
 assert.equal(m['evidence-rows'].children.length,contributions.reduce((n,c)=>n+c.results.length,0));
 assert.equal(e.observations.filter(o=>o.recordedAt).length,dates.tests.length);
 change(m,'evidence-coverage','complete');assert.equal(m['evidence-rows'].children.length,e.observations.filter(o=>o.coverage.complete).length);
 change(m,'evidence-coverage','partial');assert.equal(m['evidence-rows'].children.length,e.observations.filter(o=>!o.coverage.complete&&o.coverage.measured>0).length);
 change(m,'evidence-coverage','none');assert.equal(m['evidence-rows'].children.length,e.observations.filter(o=>!o.coverage.measured).length);
 change(m,'evidence-coverage','');change(m,'evidence-source','unmeasured');assert.equal(m['evidence-rows'].children.length,0);
 assert.ok(!text(m['evidence-rows']).includes(contributions[0].contributionId));
});

test('task efficiency displays only observed ratios without mixing runtime speed, absent costs or protocols',async()=>{
 const c=summarizeGuardedArchive(fixture(),args),m=await ui(c),r=c.results.find(r=>r.kind==='agent');
 assert.equal(m['efficiency-rows'].children.length,1);
 assert.match(text(m['efficiency-rows']),/strict/);assert.match(text(m['efficiency-rows']),/Not available/);
 const expected=(3600*r.metrics.strictSuccesses/r.metrics.elapsedSeconds).toLocaleString('en',{maximumFractionDigits:2});
 assert.ok(text(m['efficiency-rows']).includes(expected));assert.match(m['efficiency-note'].textContent,/no combined ranking/);
 change(m,'efficiency-search','nonexistent');assert.equal(m['efficiency-table'].hidden,true);
 change(m,'efficiency-search','');change(m,'efficiency-workload','nonexistent');assert.equal(m['efficiency-table'].hidden,true);
 change(m,'efficiency-workload',r.protocol.suite);assert.equal(m['efficiency-rows'].children.length,1);
});
test('actual archive task efficiency includes every real measured report, including real zero, excludes speed-only reports',async()=>{
 const {loadContributions}=await import('../build.mjs'),c=await loadContributions(),m=await ui(c);
 const reports=c.flatMap(x=>x.results.filter(r=>r.kind==='agent'&&r.metrics.measured>0&&r.metrics.elapsedSeconds>0));
 assert.equal(m['efficiency-rows'].children.length,reports.length);
 const zeros=reports.filter(r=>r.metrics.strictSuccesses===0);
 assert.ok(zeros.length>0);assert.match(m['efficiency-note'].textContent,new RegExp(zeros.length+' measured zero-success'));
 change(m,'efficiency-coverage','partial');assert.equal(m['efficiency-rows'].children.length,reports.filter(r=>r.metrics.measured<r.protocol.samples).length);
 change(m,'efficiency-coverage','complete');assert.equal(m['efficiency-rows'].children.length,reports.filter(r=>r.metrics.measured===r.protocol.samples).length);
});

test('observed frontier only matches full recorded configurations and refuses same artifact alone',async()=>{
 const a=summarizeGuardedArchive(fixture(),args),b=structuredClone(a),c=structuredClone(a),d=summarizeGuardedArchive(domainFixture(),args);
 b.model.repository='example/b';b.model.artifactSha256='b'.repeat(64);b.results.find(r=>r.kind==='agent').metrics.elapsedSeconds=100;valid(b);
 c.model.repository='example/c';c.model.artifactSha256='c'.repeat(64);c.runtime.threads=5;valid(c);
 d.model.repository='example/d';d.model.artifactSha256='d'.repeat(64);d.results=d.results.filter(r=>r.protocol.suite==='domain-scorecard-v1');valid(d);
 const m=await ui([a,b,c,d]);change(m,'pareto-mode','agent');
 assert.equal(m['pareto-list'].children.length,2);assert.match(m['pareto-note'].textContent,/2 measured reports · 1 observed frontier points/);
 assert.ok(!text(m['pareto-list']).includes('example/c')&&!text(m['pareto-list']).includes('example/d'));
 change(m,'pareto-model','example/b');assert.ok(m['pareto-detail'].textContent.includes('example/b'));
 assert.equal(m['pareto-list'].children[1].attrs['aria-label'].includes('observed frontier'),false);
 const same=structuredClone(a);same.results.find(r=>r.kind==='agent').metrics.elapsedSeconds=101;valid(same);
 const single=await ui([a,same]);change(single,'pareto-mode','agent');assert.match(single['pareto-note'].textContent,/No matching recorded cohort/);
});
test('actual archive trade-off chart renders both observed modes and filters unavailable hardware',async()=>{
 const {loadContributions}=await import('../build.mjs'),c=await loadContributions(),m=await ui(c);
 assert.ok(m['pareto-profile'].children.length>0);assert.ok(m['pareto-list'].children.length>=2);
 assert.match(m['pareto-note'].textContent,/recorded configuration only/);
 assert.ok(m['pareto-chart'].children[0].children.some(e=>e.tag==='circle'));
 const choice=m['pareto-model'].children[1].value;change(m,'pareto-model',choice);
 assert.match(m['pareto-detail'].textContent,/generation tok\/s/);
 change(m,'pareto-mode','agent');assert.ok(m['pareto-profile'].children.length>0);
 assert.match(text(m['pareto-chart']),/Strict success/);m['pareto-list'].children[0].dispatch('click');assert.match(m['pareto-detail'].textContent,/measured seconds/);
 change(m,'pareto-hardware','unavailable');assert.match(m['pareto-note'].textContent,/No matching recorded cohort/);assert.equal(m['pareto-chart'].children.length,0);
});

test('quality threshold defaults to selected complete evidence, not older high or ambiguous reports',async()=>{
 const base=summarizeGuardedArchive(fixture(),args),make=(success,repo=base.model.repository)=>{const c=structuredClone(base);c.model.repository=repo;c.results=[c.results.find(r=>r.kind==='agent')];c.results[0].metrics.strictSuccesses=success;return valid(c)};
 const older=make(2),newer=make(0),ambHigh=make(2,'example/ambiguous-quality'),ambLow=make(0,'example/ambiguous-quality'),speed=structuredClone(base);speed.model.repository='example/speed-only';speed.results=speed.results.filter(r=>r.kind==='performance');valid(speed);
 const dates={schemaVersion:1,releases:[],tests:[recorded(older,older.results[0],'2026-01-01T00:00:00.000Z'),recorded(newer,newer.results[0],'2026-01-02T00:00:00.000Z'),recorded(ambHigh,ambHigh.results[0],'2026-01-01T00:00:00.000Z')]};
 const m=await ui([older,newer,ambHigh,ambLow,speed],dates,'decision');assert.equal(m.results.children.length,3);assert.equal(m['quality-filter-scope'].value,'selected-complete');assert.equal(m['quality-filter-note'].hidden,true);
 change(m,'min-quality','90');assert.equal(m.results.children.length,0);assert.match(m['quality-filter-note'].textContent,/older unselected, partial, missing and ambiguous/);
 change(m,'min-quality','0');assert.equal(m.results.children.length,1);assert.match(text(cell(m,0,'quickQuality')),/0%/);assert.ok(head(m,'otherQuality'));assert.equal(m['quality-filter-note'].hidden,false);
 change(m,'quality-filter-scope','any-measured');change(m,'min-quality','90');assert.equal(m.results.children.length,2);assert.match(m['quality-filter-note'].textContent,/Exploratory only.*older, incomplete or mixed.*not a rank/);assert.ok(m.results.children.some((_,i)=>text(cell(m,i,'quickQuality')).includes('0%')));assert.ok(m.results.children.some((_,i)=>text(cell(m,i,'quickQuality')).includes('Multiple observations; latest unverified')));
 m.reset.dispatch('click');assert.equal(m['quality-filter-scope'].value,'selected-complete');assert.equal(m['min-quality'].value,'');assert.equal(m.results.children.length,3);assert.equal(m['quality-filter-note'].hidden,true);
 change(m,'min-quality','101');assert.equal(m.results.children.length,0);assert.match(m['quality-filter-note'].textContent,/0 to 100/);
});

test('selected complete domain threshold refuses partial cohort and missing domain while exploratory mode remains explicit',async()=>{
 const base=summarizeGuardedArchive(fixture(),args),complete=coverageContribution(base,27),partial=coverageContribution(base,9,{cacheTypeK:'q8_0'}),speed=structuredClone(base);speed.model.repository='example/no-domain';valid(speed);
 const m=await ui([complete,partial,speed],undefined,'grouped');assert.equal(m.results.children.length,3);
 change(m,'domain','python_coding');change(m,'min-quality','0');assert.equal(m.results.children.length,1);assert.match(m['quality-filter-note'].textContent,/selected complete domain result only/);assert.match(text(cell(m,0,'coverage')),/3 finalized batches/);
 change(m,'quality-filter-scope','any-measured');assert.equal(m.results.children.length,3);assert.match(m['quality-filter-note'].textContent,/Exploratory only/);
 change(m,'quality-filter-scope','selected-complete');const row=complete.results[0].coverageScorecard.scorecard.rows.find(r=>r.domain==='python_coding');assert.equal(row.status,'complete');change(m,'min-quality',String(row.strictSuccessRate*100+1));assert.equal(m.results.children.length,0);
});

test('actual public data complete selected threshold matches one qualifying shown report per decision configuration',async()=>{
 const {loadContributions}=await import('../build.mjs'),{loadDateMetadata}=await import('../dates.mjs'),cs=await loadContributions(),dates=await loadDateMetadata(new URL('../dates.json',import.meta.url),cs),m=await ui(cs,dates,'decision');
 const before=m.results.children.length;assert.equal(m['count-submissions'].textContent,147);assert.equal(m['count-results'].textContent,181);const dateMap=new Map(dates.tests.map(d=>[d.contributionId+'@'+d.protocolSha256,d.recordedAt]));
 const groups=new Map();for(const c of cs){const k=JSON.stringify([c.model,c.hardware,c.runtime].map(o=>Object.entries(o).sort(([a],[b])=>a.localeCompare(b))));if(!groups.has(k))groups.set(k,[]);for(const r of c.results)groups.get(k).push({r,at:dateMap.get(c.contributionId+'@'+r.protocolSha256)});}
 const excluded=new Set(['domain-scorecard-v1','professional-work-v1','coverage-resume-v1','agentic-rating-v1']);const bucket=r=>r.protocol.suite==='quick'?'quick':r.protocol.suite.startsWith('standard-heldout')?'heldout':'other';
 let expected=0;for(const rows of groups.values()){const eligible=rows.filter(({r})=>r.kind==='agent'&&!excluded.has(r.protocol.suite));const selected=[];for(const b of ['quick','heldout','other']){const xs=eligible.filter(({r})=>bucket(r)===b);if(xs.length===1)selected.push(xs[0].r);else if(xs.length>1&&xs.every(x=>x.at)){xs.sort((a,b)=>b.at.localeCompare(a.at));if(xs[0].at!==xs[1].at)selected.push(xs[0].r)}}if(selected.some(r=>r.comparable&&r.metrics.measured===r.protocol.samples&&r.metrics.strictSuccesses/r.metrics.measured>=.5))expected++;}
 change(m,'min-quality','50');assert.equal(m.results.children.length,expected);assert.ok(expected<=before);assert.ok(m.results.children.every((_,i)=>['quickQuality','heldoutQuality','otherQuality'].some(k=>{const x=cell(m,i,k).children[0].textContent;return x.endsWith('%')&&Number.parseFloat(x)>=50})));m.reset.dispatch('click');assert.equal(m.results.children.length,before);assert.equal(m['count-results'].textContent,181);
});
