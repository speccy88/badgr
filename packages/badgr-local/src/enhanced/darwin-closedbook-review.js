// SPDX-License-Identifier: Apache-2.0
// Pure narrow review of actual benign hosted observations. This is not
// process admission, an App Sandbox signature verifier, or a model runner.
const req=(v,m)=>{if(!v)throw Error(m)};
const modes=['path','tcp4','tcp6','udp4','udp6','listen4','listen6'];
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...keys].sort().join(',');
const positive=v=>typeof v==='string'&&/^\d{1,20}$/.test(v)&&BigInt(v)>0n;
// Format gate only: Apple codesign defaults to a human-readable DER dump.
// The hosted runner must request XML explicitly, then plutil performs the
// property-list parse and the exact closed entitlement dictionary check.
export function requireSignedEntitlementXml(value){
 req(typeof value==='string'&&Buffer.byteLength(value,'utf8')<=65536&&value.startsWith('<?xml ')&&/<plist(?:\s[^>]*)?>/.test(value)&&value.trimEnd().endsWith('</plist>')&&!value.includes('\0'),'Actual signed entitlements raw XML unavailable');return value;
}
export function verifyOnlyAppSandboxEntitlement(value){
 req(exact(value,['com.apple.security.app-sandbox'])&&value['com.apple.security.app-sandbox']===true,'Exact sole App Sandbox entitlement required; network or extra privileges forbidden');return true;
}
// Categorical diagnostics only. Never include child output, argv, path,
// PID, port or host details. A failed child never becomes an observation.
export function classifySyntheticChildFailure({phase,reason,exitCode=null,signal=null,stderrPresent=false,stdoutBytes=0,stderrBytes=0,elapsedMs=0}={}){
 req(['control','sandboxed'].includes(phase)&&['spawn-failure','timeout','output-cap','exit-failure','stderr-present','malformed-response'].includes(reason),'Invalid synthetic phase or failure category');
 const bounded=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,65536):null;
 return {nativeFixture:'darwin-app-sandbox-child-failure',phase,reason,exitCode:Number.isInteger(exitCode)&&exitCode>=0&&exitCode<=255?exitCode:null,signal:['SIGABRT','SIGKILL','SIGTERM','SIGSEGV','SIGBUS','SIGILL','SIGSYS','SIGINT','SIGTRAP','SIGPIPE','SIGHUP'].includes(signal)?signal:signal===null?null:'other',stderrPresent:stderrPresent===true,stdoutBytes:bounded(stdoutBytes),stderrBytes:bounded(stderrBytes),elapsedMs:bounded(elapsedMs),approvedNative:false,modelExecuted:false};
}
function validProbe(x,identity,state){
 req(exact(x,[...modes,'fd','taskEntitlements'])&&exact(x.fd,['readOnly','pread','fileStream','mmapSharedRead','mmapPrivateRead','device','inode','size'])&&x.fd.readOnly===true&&x.fd.pread===true&&x.fd.fileStream===true&&x.fd.mmapSharedRead===true&&x.fd.mmapPrivateRead===true&&positive(x.fd.device)&&positive(x.fd.inode)&&x.fd.device===identity.device&&x.fd.inode===identity.inode&&Number.isSafeInteger(x.fd.size)&&x.fd.size===identity.size,'Exact inherited read-only synthetic file proof unavailable');
 req(exact(x.taskEntitlements,['appSandbox','networkClient','networkServer'])&&x.taskEntitlements.appSandbox===(state==='allowed'?'absent':'true')&&x.taskEntitlements.networkClient==='absent'&&x.taskEntitlements.networkServer==='absent','Actual task entitlement values unknown or unexpected');
 for(const k of modes){const r=x[k];req(exact(r,['state','errno'])&&r.state===state&&Number.isInteger(r.errno)&&(state==='allowed'?r.errno===0:r.errno===1||r.errno===13),'Exact positive/negative synthetic capability proof unavailable: '+k);}
}
export function evaluateDarwinClosedBookFixture({control,sandboxed,entitlements,identity,observed}={}){
 verifyOnlyAppSandboxEntitlement(entitlements);
 req(exact(identity,['device','inode','size'])&&positive(identity.device)&&positive(identity.inode)&&Number.isSafeInteger(identity.size)&&identity.size>0&&identity.size<=128,'Exact synthetic fixture inode required');
 validProbe(control,identity,'allowed');validProbe(sandboxed,identity,'denied');
 req(exact(observed,['controlTcp4','controlTcp6','controlUdp4','controlUdp6','sandboxTcp4','sandboxTcp6','sandboxUdp4','sandboxUdp6'])&&Object.keys(observed).every(k=>observed[k]===(k.startsWith('control')?1:0)),'Exact parent-observed positive loopback and no sandbox traffic required');
 return {schemaVersion:1,status:'synthetic-app-sandbox-capability-observed',taskEntitlementsObserved:true,outboundLoopbackTcpDenied:true,outboundLoopbackUdpDenied:true,inboundLoopbackListenerDenied:true,syntheticPathReadDenied:true,inheritedReadOnlyFdAndMmapObserved:true,inheritedReadOnlyFileStreamObserved:true,inheritedReadOnlySharedMmapObserved:true,completeFilesystemIsolation:false,completeNetworkIsolation:false,modelSideIsolationVerified:false,approvedNative:false,comparisonEligible:false,modelExecuted:false};
}
