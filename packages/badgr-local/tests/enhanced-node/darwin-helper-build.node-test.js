import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectArm64HelperMachOHeader,reviewDarwinHelperBuild,resolveDarwinHelperBuildWitness,claimDarwinHelperBuildWitness,sameDarwinHelperDirectoryIdentity,sameDarwinHelperLeaseCheckpoints} from '../../src/enhanced/darwin-helper-build.js';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
test('thin native arm64 Mach-O header only, no executable admission from synthetic bytes',()=>{
 const b=Buffer.alloc(32);b.writeUInt32LE(0xfeedfacf,0);b.writeUInt32LE(0x0100000c,4);b.writeUInt32LE(2,12);b.writeUInt32LE(3,16);b.writeUInt32LE(48,20);
 const x=inspectArm64HelperMachOHeader(b,100);assert.equal(x.architecture,'arm64');assert.equal(x.nativeAdmission,false);
 for(const [offset,v] of [[0,0xcafebabe],[4,0x01000007],[12,6],[16,0],[16,5000],[20,8],[20,9999]]){const bad=Buffer.from(b);bad.writeUInt32LE(v,offset);assert.throws(()=>inspectArm64HelperMachOHeader(bad,100));}assert.throws(()=>inspectArm64HelperMachOHeader(b,20));
});
test('actual helper CLI requires explicit review or build consent and refuses config injection, no model child',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-darwin-helper-denied-')),home=path.join(root,'not-created'),run=promisify(execFile),cli=fileURLToPath(new URL('../../bin/badgr-local.js',import.meta.url));
 const invoke=flags=>run(process.execPath,[cli,'enhance','darwin-helper-review','--home',home,...flags],{timeout:10000,maxBuffer:65536}).then(r=>({code:0,...r}),e=>({code:e.code,stderr:e.stderr}));
 try{for(const args of [[],['--build-helper'],['--authorize'],['--dry-run','--authorize'],['--dry-run','--config','not-read']]){const r=await invoke(args);assert.equal(r.code,1);}
  const r=await invoke(['--dry-run','--volume-root','/Volumes/Synthetic SSD','--volume-uuid','12345678-1234-1234-1234-123456789ABC']);assert.equal(r.code,1);await assert.rejects(fs.access(home),{code:'ENOENT'});
  if(process.platform!=='darwin'||process.arch!=='arm64')await assert.rejects(reviewDarwinHelperBuild({home,build:true,authorize:true}),/Native unprivileged Darwin arm64/);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('serialized or caller-constructed helper build receipt cannot resolve native helper execution',async()=>{const forged={status:'built-review-only',binaryPath:'/tmp/untrusted',binarySha256:'a'.repeat(64)};for(let i=0;i<2;i++){assert.throws(()=>claimDarwinHelperBuildWitness(forged),/Exact unclaimed actual/);await assert.rejects(resolveDarwinHelperBuildWitness(forged),/Exact actual in-process/);}});

test('original external directory device/inode/owner/mode and non-symlink proof cannot be replaced',()=>{const a={dev:1n,ino:2n,uid:501n,mode:0o40700n,regular:false,directory:true,symlink:false};assert.equal(sameDarwinHelperDirectoryIdentity(a,{...a}),true);for(const [key,v] of Object.entries({dev:2n,ino:3n,uid:0n,mode:0o40777n,directory:false,symlink:true}))assert.equal(sameDarwinHelperDirectoryIdentity(a,{...a,[key]:v}),false,key);});

test('late helper lease source, external volume, original directory or binary change denies mapping observation',()=>{
 const h='a'.repeat(64),a={helper:'/Volumes/Synthetic/private/helper',helperSha256:h,sourceProofDigest:h,volumeDigest:h,directoryDigest:h};assert.equal(sameDarwinHelperLeaseCheckpoints(a,{...a}),true);
 for(const k of ['helperSha256','sourceProofDigest','volumeDigest','directoryDigest']){assert.equal(sameDarwinHelperLeaseCheckpoints(a,{...a,[k]:'b'.repeat(64)}),false,k);assert.equal(sameDarwinHelperLeaseCheckpoints({...a,[k]:undefined},a),false,k);}
 assert.equal(sameDarwinHelperLeaseCheckpoints(a,{...a,helper:'/Volumes/Synthetic/private/replaced'}),false);assert.equal(sameDarwinHelperLeaseCheckpoints(null,a),false);
});
