import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validWindowsPrivatePathEvidence,verifyWindowsPrivatePaths,windowsAncestorRequests,parseWindowsAclEvidence} from '../../src/enhanced/windows-private-path.js';
const user='S-1-5-21-100-200-300-1000',other='S-1-5-21-100-200-300-2000',everyone='S-1-1-0';
const allow=(sid,mask,inheritOnly=false)=>({sid,mask,type:'Allow',inheritOnly});
const req=[{file:'C:\\Users\\test\\private\\file',directory:false,policy:'secret'}];
const item=(overrides={})=>({index:0,owner:user,reparse:false,hasDacl:true,directory:false,rules:[allow(user,0x1f01ff),allow('S-1-5-18',0x1f01ff)],...overrides});
const evidence=i=>({sid:user,items:[i]});
test('Windows ACL admits owner-only file, rejects external reads for secrets, reparse points and unknown DACL',()=>{
 assert.equal(validWindowsPrivatePathEvidence(evidence(item()),req),true);
 for(const invalid of [item({owner:other}),item({reparse:true}),item({hasDacl:false}),item({rules:[allow(user,0x1f01ff),allow(everyone,1)]}),item({rules:[allow(user,0x1f01ff),allow(other,0x80000000)]})])
  assert.equal(validWindowsPrivatePathEvidence(evidence(invalid),req),false);
});
test('managed artifact permits read-only principals, rejects file writes/deletion and ancestor replacement',()=>{
 const managed=[{...req[0],policy:'managed'}],ancestor=[{...req[0],policy:'ancestor',directory:true}];
 assert.equal(validWindowsPrivatePathEvidence(evidence(item({rules:[allow(user,0x1f01ff),allow(everyone,0x1200a9)]})),managed),true);
 assert.equal(validWindowsPrivatePathEvidence(evidence(item({rules:[allow(user,0x1f01ff),allow(other,2)]})),managed),false);
 assert.equal(validWindowsPrivatePathEvidence(evidence(item({directory:true,rules:[allow(user,0x1f01ff),allow(other,64)]})),ancestor),false);
 assert.equal(validWindowsPrivatePathEvidence(evidence(item({directory:true,rules:[allow(user,0x1f01ff),allow(other,4)]})),ancestor),true);
 assert.deepEqual(windowsAncestorRequests(req[0].file).map(x=>x.file),['C:\\Users\\test\\private','C:\\Users\\test','C:\\Users','C:\\']);
});
test('Windows helper is bounded native read-only invocation, malformed/missing evidence denied',async()=>{
 let calls=0;const protocol=['SID\t'+user,'ITEM\t0\tFalse\tFalse\t'+user+'\tTrue','RULE\t0\t'+user+'\tAllow\t2032127\tFalse'].join('\n');assert.equal(parseWindowsAclEvidence(protocol).sid,user);assert.throws(()=>parseWindowsAclEvidence('invalid'));
 const fn=async(file,args,opts)=>{calls++;assert.match(file,/powershell\.exe$/i);assert.ok(args.includes('-NonInteractive'));assert.equal(opts.timeout,8000);assert.equal(opts.maxBuffer,256*1024);const script=Buffer.from(args.at(-1),'base64').toString('utf16le');assert.match(script,/File\]::GetAccessControl/);assert.doesNotMatch(script,/Get-Acl|Set-Acl|ConvertTo-Json/);return {stdout:protocol};};
 assert.equal(await verifyWindowsPrivatePaths(req,{execImpl:fn}),true);assert.equal(calls,1);
 assert.equal(await verifyWindowsPrivatePaths(req,{execImpl:async()=>({stdout:'invalid'})}),false);
 assert.equal(await verifyWindowsPrivatePaths(req,{execImpl:async()=>{throw Error('access denied')}}),false);
});
