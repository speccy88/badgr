import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseLinuxRss,parseNvidiaProcessMemory,processMetrics} from '../../src/enhanced/process-metrics.js';
test('per-process telemetry sums only matching PID across GPUs',async()=>{
 assert.equal(parseLinuxRss('Name: test\nVmRSS:\t1504 kB\n'),1504*1024);
 assert.equal(parseNvidiaProcessMemory('23, 10\n42, 100\n42, 200\n',42),300*1024*1024);
 assert.equal(parseNvidiaProcessMemory('23, 10',42),null);
 const r=await processMetrics(42,{platform:'linux',readImpl:async path=>{assert.equal(path,'/proc/42/status');return 'VmRSS: 2000 kB\n';},execImpl:async()=>({stdout:'42, 123\n'})});
 assert.equal(r.ramSource,'linux-proc-vmrss');assert.equal(r.vramBytes,123*1024*1024);
});
test('mac unified-memory RSS not misrepresented as VRAM',async()=>{
 const r=await processMetrics(42,{platform:'darwin',execImpl:async()=>({stdout:'1024\n'})});
 assert.equal(r.ramBytes,1024*1024);assert.equal(r.vramBytes,null);
});
