// Private archive contract; never a public attestation by itself.
import fs from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {stableHash} from './store.js';
const exec=promisify(execFile), hex=/^[a-f0-9]{64}$/, rev=/^[a-f0-9]{40}$/;
const sourceDir=path.dirname(fileURLToPath(import.meta.url));
const SHA=bytes=>createHash('sha256').update(bytes).digest('hex');
const closurePaths=['packages/badgr-local/src','packages/shared','packages/badgr-local/package.json','package.json','package-lock.json'];
export async function verifyRunnerSource({cwd=sourceDir,signal}={}){
 try{
  const deadline=AbortSignal.any([AbortSignal.timeout(15000),...(signal?[signal]:[])]);
  const git=async(args,root=cwd)=> (await exec('git',['-C',root,...args],{encoding:'buffer',timeout:10000,maxBuffer:16*2**20,signal:deadline})).stdout;
  const root=(await git(['rev-parse','--show-toplevel'])).toString().trim(),commit=(await git(['rev-parse','HEAD'],root)).toString().trim();
  if(!rev.test(commit)||!root||!(await git(['status','--porcelain=v1','--untracked-files=normal'],root)).equals(Buffer.alloc(0)))return null;
  const files=(await git(['ls-files','-z','--',...closurePaths],root)).toString().split('\0').filter(Boolean).sort();
  if(!files.includes('packages/badgr-local/src/enhanced/coverage-finalization.js')||!files.includes('package-lock.json')||files.length>2000)return null;
  let total=0;const hashes=[];
  // Use git hash-object to compare file to index tree, followed by SHA-256 of bytes.
  const tree=(await git(['ls-tree','-r','-z',commit,'--',...closurePaths],root)).toString().split('\0').filter(Boolean);
  const blobs=new Map(tree.map(x=>{const match=x.match(/^100[67][45][45] blob ([a-f0-9]{40})\t(.+)$/s);return match?[match[2],match[1]]:[]}));
  if(blobs.size!==files.length)return null;
  for(const relative of files){
   const p=path.join(root,relative),st=await fs.lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.size>16*2**20)return null;
   total+=st.size;if(total>128*2**20||deadline.aborted)return null;
   const bytes=await fs.readFile(p),blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
   if(blob!==blobs.get(relative))return null;
   hashes.push({path:relative,sha256:SHA(bytes),gitBlob:blob});
  }
  if((await git(['rev-parse','HEAD'],root)).toString().trim()!==commit||!(await git(['status','--porcelain=v1','--untracked-files=normal'],root)).equals(Buffer.alloc(0)))return null;
  return {protocol:'verified-git-closure-v1',commit,files:hashes,closureDigest:stableHash(hashes)};
 }catch{return null;}
}
export function validSourceProof(p){
 return p?.protocol==='verified-git-closure-v1'&&rev.test(p.commit??'')&&Array.isArray(p.files)&&p.files.length>0&&p.files.length<=2000&&p.files.every(f=>typeof f.path==='string'&&!path.isAbsolute(f.path)&&!f.path.split('/').includes('..')&&hex.test(f.sha256??'')&&rev.test(f.gitBlob??''))&&new Set(p.files.map(f=>f.path)).size===p.files.length&&p.closureDigest===stableHash(p.files);
}
const recordDigest=r=>stableHash(r);
const guardSettings=g=>({kind:g.kind,ceilingBytes:g.ceilingBytes,hostReserveBytes:g.hostReserveBytes,gpuReserveBytes:g.gpuReserveBytes,sampleIntervalMs:g.sampleIntervalMs});
function validGuard(lifecycle){
 const p=lifecycle?.payload,g=p?.memorySafety;
 if(lifecycle?.kind!=='plan'||p.kind!=='scheduled-result'||p.scheduled!==true||p.completed!==true||p.failure||g?.breach!==null||g.cleanup?.confirmed!==true||g.killRequested!==false||g.swapoutDelta!==0||!Number.isSafeInteger(g.devicePeakBytes)||g.devicePeakBytes<=0||g.devicePeakBytes>g.ceilingBytes||!Number.isSafeInteger(g.processSamples)||g.processSamples<3||!Number.isSafeInteger(g.minHostAvailableBytes)||g.minHostAvailableBytes<g.hostReserveBytes||!Number.isFinite(g.sampleIntervalMs)||!Number.isFinite(g.hostReserveBytes)||!Number.isFinite(g.ceilingBytes))return false;
 return g.kind==='llama.cpp-cuda'?g.strictCudaEvidence?.state==='verified'&&g.residency==='gpu-reported-full'&&g.devicePeakBytes===g.peakGpuProcessBytes&&Number.isFinite(g.minGpuFreeBytes)&&g.minGpuFreeBytes>=g.gpuReserveBytes:g.kind==='llama.cpp-cpu'?g.devicePeakBytes===g.peakRssBytes:g.kind==='llama.cpp-metal'?g.devicePeakBytes===g.peakPhysicalFootprintBytes:false;
}
function manifestGuardMatches(m,l){
 const p=l.payload,g=p.memorySafety,h=p.hardware;
 return p.engineEvidence?.version===m.engine.version&&g.residency===m.residency&&h?.platform===m.hardware.platform&&h?.architecture===m.hardware.architecture&&h?.release===m.hardware.release&&h?.memory?.totalBytes===m.hardware.memory.totalBytes&&h?.cpu?.model===m.hardware.cpu.model;
}
export function verifyFinalizationChain(store,cohortId){
 const records=store.listCoverageFinalizations(cohortId);
 if(records.length>100)throw Error('Finalization history limit');
 const ordered=records.slice().sort((a,b)=>a.payload.sequence-b.payload.sequence),known=new Set();let prev=null,settings=null;
 for(let i=0;i<ordered.length;i++){
  const r=ordered[i],p=r.payload;
  const batch=store.get(p.batchId),life=store.get(p.lifecycleId);
  if(p.kind!=='coverage-finalization'||p.sequence!==i+1||p.previousFinalizationDigest!==prev||p.cohortId!==cohortId||!validSourceProof(p.sourceProof)||!batch||!life||recordDigest(batch)!==p.batchDigest||recordDigest(life)!==p.lifecycleDigest||!validGuard(life)||!manifestGuardMatches(batch.payload.manifest,life)||stableHash(life.payload.memorySafety)!==p.guardDigest||!life.payload.reportIds?.includes(batch.id)||stableHash(batch.payload.manifest)!==cohortId||stableHash(batch.payload.manifest.runnerSourceProof)!==stableHash(p.sourceProof)||p.manifestDigest!==cohortId||stableHash(p.rejectedHistoryIds??[])!==stableHash(batch.payload.rejectedHistoryIds??[])||!Array.isArray(p.trials)||p.trials.length!==batch.payload.trialRefs.length)throw Error('Invalid immutable finalization chain');
  const gs=stableHash(guardSettings(life.payload.memorySafety));if(settings!==null&&settings!==gs)throw Error('Changed cohort guard settings');settings=gs;
  for(let j=0;j<p.trials.length;j++){
   const t=p.trials[j],ref=batch.payload.trialRefs[j],trial=store.get(t.trialId);
   if(!trial||t.caseId!==ref.caseId||t.trialId!==ref.trialId||recordDigest(trial)!==t.recordDigest||known.has(t.caseId))throw Error('Invalid or duplicate finalized trial');
   known.add(t.caseId);
  }
  const expected=batch.payload.coverageReport.expected;
  if(p.counts.measured!==known.size||p.counts.expected!==expected||p.counts.missing!==expected-known.size||p.counts.attempted!==batch.payload.attemptedCaseIds.length||p.counts.newMeasured!==p.trials.length)throw Error('Invalid finalized counts');
  prev=recordDigest(r);
 }
 return {previousFinalizationDigest:prev,sequence:ordered.length,known,ordered,settings};
}
export async function finalizeCoverageBatch({store,batchId,lifecycleId,verifySource=verifyRunnerSource,signal}){
 const batch=store.get(batchId),life=store.get(lifecycleId),b=batch?.payload;
 if(b?.kind!=='coverage-batch'||!validGuard(life)||!life.payload.reportIds?.includes(batchId)||life.payload.scheduleRunId!==b.scheduleRunId||life.payload.artifactId!==b.artifactId||!validSourceProof(b.manifest?.runnerSourceProof)||!manifestGuardMatches(b.manifest,life))return null;
 const proof=await verifySource({signal});
 if(!validSourceProof(proof)||stableHash(proof)!==stableHash(b.manifest.runnerSourceProof)||stableHash(b.manifest)!==b.cohortId)return null;
 const chain=verifyFinalizationChain(store,b.cohortId);
 if(chain.settings!==null&&chain.settings!==stableHash(guardSettings(life.payload.memorySafety)))throw Error('Changed cohort guard settings');
 if(chain.ordered.some(r=>r.payload.batchId===batchId))throw Error('Batch already finalized');
 const cohortBatches=store.listCoverageBatches(b.cohortId);
 if(cohortBatches.length>100)throw Error('Coverage history limit');
 const finalizedIds=new Set(chain.ordered.map(r=>r.payload.batchId));
 for(const prior of cohortBatches){
  if(prior.id===batchId)continue;
  const enclosing=store.findCoverageLifecycle(prior.payload.scheduleRunId);
  if(!enclosing||!enclosing.payload.reportIds?.includes(prior.id))throw Error('Missing preceding lifecycle evidence');
  if(enclosing.payload.completed===true&&enclosing.payload.memorySafety?.breach===null&&enclosing.payload.memorySafety?.cleanup?.confirmed===true&&!finalizedIds.has(prior.id))throw Error('Unfinalized preceding accepted batch');
 }

 const trials=b.trialRefs.map(ref=>{
  const t=store.get(ref.trialId);
  if(!t||t.payload.kind!=='coverage-trial'||t.payload.cohortId!==b.cohortId||t.payload.scheduleRunId!==b.scheduleRunId||t.payload.trial.id!==ref.caseId||chain.known.has(ref.caseId))throw Error('Invalid or duplicate finalized trial');
  chain.known.add(ref.caseId);return {trialId:t.id,caseId:ref.caseId,recordDigest:recordDigest(t)};
 });
 const expected=b.coverageReport.expected;
 if(chain.known.size!==b.coverageReport.measured||chain.known.size>expected)throw Error('Unfinalized preceding batch or invalid coverage count');
 return {kind:'coverage-finalization',protocol:'coverage-finalization-v1',cohortId:b.cohortId,sourceProof:proof,sequence:chain.sequence+1,previousFinalizationDigest:chain.previousFinalizationDigest,batchId,batchDigest:recordDigest(batch),lifecycleId,lifecycleDigest:recordDigest(life),guardDigest:stableHash(life.payload.memorySafety),manifestDigest:stableHash(b.manifest),trials,counts:{expected,measured:chain.known.size,missing:expected-chain.known.size,attempted:b.attemptedCaseIds.length,newMeasured:trials.length},rejectedHistoryIds:b.rejectedHistoryIds??[],publicEligibility:'requires-independent-trusted-blob-and-guard-audit'};
}
