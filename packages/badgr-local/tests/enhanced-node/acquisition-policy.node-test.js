import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pendingAcquisitions,acquisitionCheck,prioritizeAcquisitions,acquisitionSummary,DISK_RESERVE_BYTES,OPERATIONAL_TRANSFER_HEADROOM_BYTES} from '../../src/enhanced/acquisition-policy.js';
const GIB=2**30,bytes=x=>Math.round(x*GIB);
const candidate=(id,size,prefix=0,backoff=false)=>({id,eligible:!backoff,bytes:bytes(size),acquired:prefix?{reservationKey:id,resumeBytes:bytes(prefix),reserve:true,backoff,retryAt:backoff?'2026-12-23T15:00:00Z':null}:undefined});
test('Athena-like simulated free disk, two incomplete acquisitions: finish the nearly complete one, do not add a third',()=>{
 const a=candidate('first',4.9,4.23),b=candidate('second',4,.56),n=candidate('new',.3);
 const pending=pendingAcquisitions([a,b,n]),free=bytes(5);
 const s=acquisitionSummary(pending,free,2);assert.equal(s.pendingCount,2);assert.equal(s.pendingRemainingBytes,a.bytes-a.acquired.resumeBytes+b.bytes-b.acquired.resumeBytes);
 const ranked=prioritizeAcquisitions([n,b,a],free,pending,2);
 assert.equal(ranked[0].id,'first');assert.equal(ranked[0].eligible,true);assert.equal(ranked[0].acquisition.diskReserveBytes,DISK_RESERVE_BYTES);
 assert.equal(ranked.find(x=>x.id==='second').eligible,false);
 assert.match(ranked.find(x=>x.id==='new').reason,/Incomplete-download limit/);
});
test('single partial in backoff reserves remaining bytes and permits only a genuinely smaller finishable new candidate',()=>{
 const a=candidate('waiting',4,3,true),small=candidate('small',.2),large=candidate('large',1.5);
 const pending=pendingAcquisitions([a,small,large]),free=bytes(3.4);
 assert.equal(acquisitionCheck({candidate:small,freeBytes:free,pending,maxPendingDownloads:2}).allowed,true);
 const rejected=acquisitionCheck({candidate:large,freeBytes:free,pending,maxPendingDownloads:2});
 assert.equal(rejected.allowed,false);assert.match(rejected.reason,/reserved/);
 assert.equal(acquisitionCheck({candidate:small,freeBytes:free,pending,maxPendingDownloads:1}).allowed,false);
 assert.equal(acquisitionSummary(pending,free,2).nextRetryAt,'2026-12-23T15:00:00Z');
});
test('owned completed artifact needs zero additional disk, unknown capacity blocks new download, aliases deduplicate exact prefix only',()=>{
 const owned={...candidate('owned',8),acquired:{owned:true}},local={...candidate('local',8),installed:true};
 const a=candidate('a',4,3),alias={...a,id:'alias'};
 const pending=pendingAcquisitions([a,alias]);assert.equal(pending.size,1);
 for(const c of [owned,local])assert.equal(acquisitionCheck({candidate:c,freeBytes:0,pending,maxPendingDownloads:2}).transferBytes,0);
 assert.equal(acquisitionCheck({candidate:candidate('new',.1),freeBytes:null,pending,maxPendingDownloads:2}).allowed,false);
});


test('projected operational allowance leaves 200MiB beyond hard floor and existing partial claims',()=>{
 const M=2**20,a=candidate('new',3),other=candidate('waiting',2,1,true),pending=pendingAcquisitions([other]);
 const args={candidate:a,pending,maxPendingDownloads:2,freeBytes:DISK_RESERVE_BYTES+a.bytes+GIB+63*M};
 assert.equal(acquisitionCheck(args).allowed,true);
 const denied=acquisitionCheck({...args,operationalHeadroomBytes:OPERATIONAL_TRANSFER_HEADROOM_BYTES});
 assert.equal(denied.category,'operational-transfer-headroom');assert.equal(denied.projectedUnreservedBytes,63*M);
 assert.equal(denied.hardDiskReserveBytes,DISK_RESERVE_BYTES+GIB);assert.equal(denied.diskReserveBytes,DISK_RESERVE_BYTES+GIB+200*M);
 assert(!/disk|reserved for existing partial/i.test(denied.reason));
 const exact=acquisitionCheck({...args,freeBytes:args.freeBytes+137*M,operationalHeadroomBytes:OPERATIONAL_TRANSFER_HEADROOM_BYTES});assert.equal(exact.allowed,true);assert.equal(exact.projectedUnreservedBytes,200*M);
 const hard=acquisitionCheck({...args,freeBytes:args.freeBytes-64*M,operationalHeadroomBytes:OPERATIONAL_TRANSFER_HEADROOM_BYTES});assert.equal(hard.allowed,false);assert.equal(hard.category,undefined);
 const resume=candidate('resume',4,3.5);const resumeArgs={candidate:resume,pending:pendingAcquisitions([resume]),maxPendingDownloads:2,freeBytes:DISK_RESERVE_BYTES+resume.bytes-resume.acquired.resumeBytes+63*M,operationalHeadroomBytes:OPERATIONAL_TRANSFER_HEADROOM_BYTES};
 assert.equal(acquisitionCheck(resumeArgs).allowed,false);assert.equal(acquisitionCheck({...resumeArgs,freeBytes:resumeArgs.freeBytes+137*M}).allowed,true);
 for(const c of [{...a,installed:true},{...a,acquired:{owned:true}}])assert.equal(acquisitionCheck({...args,candidate:c,freeBytes:DISK_RESERVE_BYTES+63*M,operationalHeadroomBytes:OPERATIONAL_TRANSFER_HEADROOM_BYTES}).transferBytes,0);
});
