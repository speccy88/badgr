// SPDX-License-Identifier: Apache-2.0
// Evidence-only version comparison from replayed existing engine archives.
// No execution, update, rollback, provider, model download or publication.
import {stableHash} from './store.js';
import {listEngineArchive,listEngineStatuses} from './engine-observation-archive.js';
import {engineMetricComparable} from './engine-observation-contract.js';
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),req=(ok)=>{if(!ok)throw Error('engine-version-evidence-unverified');};
const MAX_ROWS=512,PAGE=64,MAX_READS=20000,MAX_BYTES=128*2**20,REPEATS=3,MARGIN=.05;
const same=(a,b)=>stableHash(a)===stableHash(b);
const fullAxes=o=>['generationTokensPerSecond','ttftMs','peakHostBytes',...(o.engine.backend==='cuda'?['peakDeviceBytes']:[])];
const maxAxis=k=>k==='generationTokensPerSecond';
const selected=(o,a,b)=>[a,b].includes(o.engine.buildDigest);
const engineFamily=o=>{const {buildDigest,version,...family}=o.engine;return family;};
const requestKey=o=>stableHash({engine:engineFamily(o),artifact:o.artifact,hardware:o.hardware,workload:o.workload,requested:o.configuration.requestedDigest,optimizationRequested:o.configuration.optimization.requestedDigest});
const profileKey=(o,guardPolicy,requestRosterDigest)=>stableHash({engine:engineFamily(o),artifact:o.artifact,hardware:o.hardware,workload:o.workload,configuration:o.configuration,guardPolicy,requestRosterDigest});
const label=o=>({repository:o.artifact.repository,quantization:o.artifact.quantization,artifactSha256:o.artifact.artifactSha256,backend:o.engine.backend,workloadProtocol:o.workload.protocol,contextTokens:o.workload.contextTokens});
const range=xs=>({min:Math.min(...xs),max:Math.max(...xs)});
const interval=(a,b,k)=>({method:a[0].metrics[k].method,baseline:range(a.map(o=>o.metrics[k].value)),candidate:range(b.map(o=>o.metrics[k].value))});
function state(a,b,k){
 const r=interval(a,b,k),x=r.baseline,y=r.candidate;
 const favorable=maxAxis(k)?y.min>=x.max*(1+MARGIN):y.max<=x.min*(1-MARGIN);
 const adverse=maxAxis(k)?y.max<x.min*(1-MARGIN):y.min>x.max*(1+MARGIN);
 const nonInferior=maxAxis(k)?y.min>=x.max*(1-MARGIN):y.max<=x.min*(1+MARGIN);
 return {...r,favorable,adverse,nonInferior};
}
export function validateEngineVersionPair(baselineBuild,candidateBuild){req(hex(baselineBuild)&&hex(candidateBuild)&&baselineBuild!==candidateBuild);}
const empty=(baselineBuild,candidateBuild,status)=>({schemaVersion:1,kind:'engine-version-review-v1',source:'validated-store-replay-only',archiveSnapshotVerified:false,baselineBuild,candidateBuild,status,minimumIndependentRuns:REPEATS,toleranceFraction:MARGIN,profiles:[],quality:'not-measured-by-engine-inference-v1',productionRecommendation:null,launchAuthorized:false,installAuthorized:false,rollbackAuthorized:false,publicationAuthorized:false});
function boundedStore(store){
 req(store&&typeof store.list==='function'&&typeof store.get==='function');let reads=0,bytes=0;
 const account=row=>{if(row){reads++;bytes+=Buffer.byteLength(JSON.stringify(row));if(reads>MAX_READS||bytes>MAX_BYTES)throw Error('engine-version-bound');}return row;};
 return {get:id=>account(store.get(id)),list:args=>{const xs=store.list(args);req(Array.isArray(xs)&&xs.length<=args.limit);return xs.map(account);}};
}
function pages(load,max){
 let out=[],offset=0;while(out.length<=max){const limit=Math.min(PAGE,max+1-out.length),page=load({limit,offset});out.push(...page);if(out.length>max)throw Error('engine-version-bound');if(page.length<limit)return out;offset+=page.length;}throw Error('engine-version-bound');
}
function receipt(store,o){
 // listEngineArchive already replays actual typed run/lifecycle/sample proof;
 // additionally hold the full policy and predeclared exact request roster fixed.
 const f=store.get('engine-observation-'+o.observationId),r=f&&store.get(f.payload.run.id);
 req(f?.payload?.kind==='engine-observation-finalization-v1'&&r?.payload?.kind==='engine-observation-run-v1'&&stableHash(r)===f.payload.run.digest&&same(r.payload.identity,{engine:o.engine,artifact:o.artifact,hardware:o.hardware,workload:o.workload,configuration:o.configuration}));
 req(r.payload.guardPolicy&&hex(r.payload.workloadEvidence?.requestRosterDigest));
 return {guardPolicy:r.payload.guardPolicy,requestRosterDigest:r.payload.workloadEvidence.requestRosterDigest};
}
/** A store-injected result validates/replays records, not the origin of a
 * filesystem snapshot. Call via the existing private archive CLI entry point. */
export function reviewEngineVersion({store,baselineBuild,candidateBuild}={}){
 validateEngineVersionPair(baselineBuild,candidateBuild);
 try{
  const s=boundedStore(store),observations=pages(args=>listEngineArchive({store:s,...args,external:false}),MAX_ROWS),statuses=pages(args=>listEngineStatuses({store:s,...args}),MAX_ROWS-observations.length);
  const all=[...observations,...statuses].filter(o=>selected(o,baselineBuild,candidateBuild));
  const ids=new Set(),lives=new Set(),samples=new Set();
  for(const o of all){req(!ids.has(o.observationId));ids.add(o.observationId);for(const [key,set] of [['lifecycleDigest',lives],['sampleEvidenceDigest',samples]])if(o.evidence[key]!==null){req(!set.has(o.evidence[key]));set.add(o.evidence[key]);}}
  const baseline=all.filter(o=>o.engine.buildDigest===baselineBuild),candidate=all.filter(o=>o.engine.buildDigest===candidateBuild),versions=xs=>[...new Set(xs.map(o=>o.engine.version))];
  const av=versions(baseline),bv=versions(candidate);const result=empty(baselineBuild,candidateBuild,'version-review-only');
  if(!baseline.length||!candidate.length)return {...result,status:'build-evidence-missing',next:'establish-both-exact-builds'};
  if(av.length!==1||bv.length!==1||av[0]===null||bv[0]===null||av[0]===bv[0]||new Set(all.map(o=>stableHash(engineFamily(o)))).size!==1)return {...result,status:'version-or-family-unverified'};
  const incomplete=new Map(),groups=new Map();
  for(const o of all){
   if(o.outcome.state!=='measured'||!o.comparison.rankEligible){const k=requestKey(o);incomplete.set(k,(incomplete.get(k)??0)+1);continue;}
   const {guardPolicy,requestRosterDigest}=receipt(s,o),key=profileKey(o,guardPolicy,requestRosterDigest);let g=groups.get(key);
   if(!g){g={key,label:label(o),requestKey:requestKey(o),a:[],b:[]};groups.set(key,g);}
   (o.engine.buildDigest===baselineBuild?g.a:g.b).push(o);
  }
  const rows=[];
  for(const g of [...groups.values()].sort((x,y)=>x.key.localeCompare(y.key))){
   const row={profileDigest:g.key,...g.label,baselineRuns:g.a.length,candidateRuns:g.b.length,incompleteOrUnmatchedStatus:incomplete.get(g.requestKey)??0,metrics:null,quality:'unmeasured',decision:'re-evaluate',reason:null};
   if(row.incompleteOrUnmatchedStatus)row.reason='incomplete-or-failed-matched-request';
   else if(g.a.length<REPEATS||g.b.length<REPEATS)row.reason='insufficient-independent-runs';
   else{
    const axes=fullAxes(g.a[0]),both=[...g.a,...g.b];
    if(!axes.every(k=>both.every(o=>engineMetricComparable(g.a[0],o,k))))row.reason='required-metric-or-method-unavailable';
    else{
     row.metrics=Object.fromEntries(axes.map(k=>[k,state(g.a,g.b,k)]));
     const counts=Object.values(row.metrics),regression=counts.some(x=>x.adverse),advantage=row.metrics.generationTokensPerSecond.favorable&&counts.every(x=>x.nonInferior);
     row.decision=regression?'retain-baseline-for-performance':advantage?'candidate-for-further-performance-validation':'re-evaluate';
     row.reason=regression?'separated-adverse-performance-interval':advantage?'separated-speed-gain-within-other-axis-tolerance':'overlap-or-tradeoff';
    }
   }
   rows.push(row);
  }
  for(const [key,count] of incomplete)if(![...groups.values()].some(g=>g.requestKey===key))rows.push({profileDigest:key,baselineRuns:null,candidateRuns:null,incompleteOrUnmatchedStatus:count,metrics:null,quality:'unmeasured',decision:'re-evaluate',reason:'no-complete-matched-profile'});
  return {...result,baselineVersion:av[0],candidateVersion:bv[0],profiles:rows,status:rows.length?'version-review-only':'no-matched-profile',next:'independent-quality-and-controlled-runtime-validation-required'};
 }catch(e){return empty(baselineBuild,candidateBuild,e?.message==='engine-version-bound'?'archive-bound-exceeded':'archive-evidence-unverified');}
}
