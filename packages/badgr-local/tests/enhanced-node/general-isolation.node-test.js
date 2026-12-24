// SPDX-License-Identifier: Apache-2.0
// Harmless local sockets only; no model, external host, or user hardware.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import net from 'node:net';
import {closedBookLaunch,parseClosedBookMarker,verifyClosedBookProcess,verifyClosedBookStatus,CLOSED_BOOK_FILTER_SHA,parseOwnedListeners} from '../../src/enhanced/general-isolation.js';
const marker='BADGR_CLOSED_BOOK_ISOLATION '+CLOSED_BOOK_FILTER_SHA+' 1 2';
test('kernel proof parsing rejects wrong filter, missing seccomp, capabilities and unrelated listeners',()=>{
 assert.ok(parseClosedBookMarker(marker));
 assert.equal(parseClosedBookMarker(marker+'\n'+marker),null);
 assert.equal(parseClosedBookMarker(marker.replace(' 1 2',' 1 1')),null);
 const status='NoNewPrivs:\t1\nSeccomp:\t2\nSeccomp_filters:\t2\nCapEff:\t0000\nCapPrm:\t0000\nCapAmb:\t0000';
 assert.ok(verifyClosedBookStatus(status,parseClosedBookMarker(marker)));
 assert.equal(verifyClosedBookStatus(status.replace('Seccomp:\t2','Seccomp:\t0'),parseClosedBookMarker(marker)),false);
 assert.equal(verifyClosedBookStatus(status.replace('CapEff:\t0000','CapEff:\t0001'),parseClosedBookMarker(marker)),false);
 const tcp='header\n0: 0100007F:1234 00000000:0000 0A 0 0 0 1000 0 99\n1: 00000000:1234 00000000:0000 0A 0 0 0 1000 0 100';
 assert.deepEqual(parseOwnedListeners(tcp,'',new Set(['99'])),[{family:4,address:'0100007F:1234'}]);
});
test('actual Linux seccomp denies outbound socket creation/connect/send, preserves owned inbound loopback replies', {skip:process.platform!=='linux'||process.arch!=='x64'||process.getuid?.()===0,timeout:15000},async()=>{
 const code=[
 'import socket,errno',
 'def no(fn):',
 ' try: fn()',
 ' except OSError as e: assert e.errno==errno.EPERM; return',
 ' raise AssertionError("unexpected network access")',
 'with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:',
 ' no(lambda:s.connect(("127.0.0.1",9)))',
 ' no(lambda:s.sendto(b"x",("127.0.0.1",9)))',
 ' no(lambda:s.sendmsg([b"x"]))',
 ' s.bind(("127.0.0.1",0)); s.listen(1)',
 ' no(lambda:socket.socket(socket.AF_INET,socket.SOCK_DGRAM))',
 ' no(lambda:socket.socket(socket.AF_UNIX,socket.SOCK_STREAM))',
 ' print(s.getsockname()[1],flush=True)',
 ' while True:',
 '  conn,_=s.accept()',
 '  with conn: conn.sendall(b"kernel-isolated")'
 ].join('\n');
 const launch=await closedBookLaunch('/usr/bin/python3',['-I','-S','-c',code]);
 const child=spawn(launch.binary,launch.args,{stdio:['ignore','pipe','pipe']});
 let out='',err='';
 try{
  const port=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('local isolation fixture timeout')),5000);
   child.stderr.on('data',x=>err+=String(x));
   child.stdout.on('data',x=>{out+=String(x);if(/^\d+\n/.test(out)){clearTimeout(timer);resolve(Number(out.trim()));}});
   child.on('exit',()=>{clearTimeout(timer);reject(Error('local isolation fixture exited: '+err));});
   child.on('error',reject);
  });
  const proof=await verifyClosedBookProcess({child,launch,marker:parseClosedBookMarker(err),port});
  assert.ok(proof.externalNetworkDeniedVerified&&proof.privateLoopbackListener);
  const reply=await new Promise((resolve,reject)=>{const socket=net.connect(port,'127.0.0.1');let text='';socket.on('data',x=>text+=x);socket.on('end',()=>resolve(text));socket.on('error',reject);});
  assert.equal(reply,'kernel-isolated');
  assert.deepEqual(await verifyClosedBookProcess({child,launch,marker:parseClosedBookMarker(err),port,previousStart:proof.processStart}),proof);
  await assert.rejects(verifyClosedBookProcess({child,launch,marker:parseClosedBookMarker(err),port:port+1}),/loopback listener/);
 }finally{child.kill('SIGKILL');await new Promise(resolve=>child.exitCode!==null||child.signalCode!==null?resolve():child.once('exit',resolve));}
});

test('real isolated loopback SSE fixture receives only exact direct General request, tool-shaped response is never executed', {skip:process.platform!=='linux'||process.arch!=='x64'||process.getuid?.()===0,timeout:15000},async()=>{
 const {ManagedServerBackend}=await import('../../src/enhanced/runtime.js');
 const alias='Synthetic Direct Test';
 const code=[
 'import socket,json',
 'with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:',
 ' s.bind(("127.0.0.1",0)); s.listen(1); print(s.getsockname()[1],flush=True)',
 ' while True:',
 '  conn,_=s.accept()',
 '  with conn:',
 '   data=b""',
 '   while b"\\r\\n\\r\\n" not in data: data+=conn.recv(4096)',
 '   h,b=data.split(b"\\r\\n\\r\\n",1)',
 '   size=int(next(x.split(b":",1)[1] for x in h.split(b"\\r\\n") if x.lower().startswith(b"content-length:")))',
 '   while len(b)<size: b+=conn.recv(4096)',
 '   body=json.loads(b[:size])',
 '   assert "tools" not in body and "tool_choice" not in body and len(body["messages"])==2 and [x["role"] for x in body["messages"]]==["system","user"]',
 '   assert body["seed"]==47381 and body["max_tokens"]==256 and body["temperature"]==0 and body["cache_prompt"] is False and body["chat_template_kwargs"]["enable_thinking"] is False',
 '   prompt=body["messages"][1]["content"]',
 '   delta={"content":"{\\"country\\":\\"Japan\\",\\"ocean\\":\\"Pacific\\"}"}; finish="stop"',
 '   if "greatest common divisor" in prompt: delta={"tool_calls":[{"index":0,"function":{"name":"never-executed","arguments":"{}"}}]};finish="tool_calls"',
 '   if "rectangle" in prompt: delta={"reasoning_content":"unwanted"}',
 '   r={"model":body["model"],"choices":[{"index":0,"delta":delta,"finish_reason":finish}],"timings":{"prompt_n":21,"predicted_n":8}}',
 '   payload=("data: "+json.dumps(r)+"\\n\\ndata: [DONE]\\n\\n").encode()',
 '   conn.sendall(b"HTTP/1.1 200 OK\\r\\nContent-Type: text/event-stream\\r\\nConnection: close\\r\\nContent-Length: "+str(len(payload)).encode()+b"\\r\\n\\r\\n"+payload)'
 ].join('\n');
 const launch=await closedBookLaunch('/usr/bin/python3',['-I','-S','-c',code]),child=spawn(launch.binary,launch.args,{stdio:['ignore','pipe','pipe']});
 let out='',err='';
 try{
  const port=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('fixture timeout')),5000);child.stderr.on('data',x=>err+=String(x));child.stdout.on('data',x=>{out+=String(x);if(/^\d+\n/.test(out)){clearTimeout(timer);resolve(Number(out.trim()));}});child.once('exit',()=>{clearTimeout(timer);reject(Error('fixture exited: '+err));});child.once('error',reject);});
  const marker=parseClosedBookMarker(err),isolation=await verifyClosedBookProcess({child,launch,marker,port});
  // Synthetic response server; native b13688 admission is not being asserted.
  const backend=new ManagedServerBackend({kind:'llama.cpp',acceleration:'cuda',strictGpu:true,onChildSpawn:()=>{},binary:'/usr/bin/python3',model:alias,generalIntelligence:true});
  backend.child=child;backend.generalProof={isolation,port};backend.generalLaunch=launch;backend.generalMarker=marker;backend.residency='gpu-reported-full';backend.baseURL='http://127.0.0.1:'+port;
  const r=await backend.generateGeneral('gi-v1/stable-knowledge/01');assert.equal(r.responseModel,alias);assert.equal(r.toolCalls,0);assert.ok(r.actualInference&&r.isolationVerified);
  const tool=await backend.generateGeneral('gi-v1/mathematics/01');assert.equal(tool.finishReason,'tool_calls');assert.equal(tool.returnedToolCalls,1);assert.equal(tool.toolCalls,0);
  await assert.rejects(backend.generateGeneral('gi-v1/mathematics/02'),/generation\/configuration evidence incomplete/);
  await assert.rejects(backend.generate({messages:[{role:'user',content:'arbitrary'}]}),/exact closed-book request/);
 }finally{child.kill('SIGKILL');await new Promise(resolve=>child.exitCode!==null||child.signalCode!==null?resolve():child.once('exit',resolve));}
});
