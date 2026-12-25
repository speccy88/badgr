// SPDX-License-Identifier: Apache-2.0
// Code-owned immutable prelaunch artifact proof, not a download/lock bypass.
import fs from 'node:fs/promises';
import path from 'node:path';
import {lockedHash,verifyHashProofs} from './coverage-resume.js';
import {verifyGeneralModel,revalidateGeneralModelEvidence} from './general-model-identity.js';
import {readGgufMetadata} from './gguf.js';
import {checkPythonNativeGuard} from './memory-watchdog.js';
import {metadataIdentity,sameMetadata} from './file-identity.js';
import {stableHash} from './store.js';
const receipts=new WeakMap(),req=(ok,msg)=>{if(!ok)throw Error(msg)};
export async function preparePythonNativeArtifact({store,candidate,managedRoot,owned,watchdog,signal}={}){
 await checkPythonNativeGuard(watchdog,null,'prelaunch');const stop=AbortSignal.any([watchdog.signal,AbortSignal.timeout(30000),...(signal?[signal]:[])]),file=candidate?.modelPath;
 req(path.isAbsolute(file??'')&&path.isAbsolute(managedRoot??'')&&await fs.realpath(managedRoot)===managedRoot&&await fs.realpath(file)===file,'Canonical managed Python artifact required');
 const rel=path.relative(managedRoot,file);req(rel&&!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel),'Python artifact outside managed root');
 const root=await fs.lstat(managedRoot),st=await fs.lstat(file);req(root.isDirectory()&&root.uid===process.getuid()&&(root.mode&0o022)===0&&st.isFile()&&st.uid===process.getuid()&&st.nlink===1&&(st.mode&0o022)===0&&owned?.file===file&&owned.sha256===candidate.sha256&&sameMetadata(st,owned),'Exact private local Python ownership differs');
 const fp=await lockedHash(file,{signal:stop,maxBytes:8*2**30,returnProof:true});req(fp.sha256===candidate.sha256&&Number(fp.stat.size)===st.size,'Exact Python artifact SHA/bytes mismatch');
 const proof=verifyGeneralModel({store,candidate:{...candidate,generalModel:candidate.pythonModel},info:{size:st.size},computedSha256:fp.sha256,metadata:await readGgufMetadata(file,{maxBytes:64*2**20})});await verifyHashProofs([fp],stop);await checkPythonNativeGuard(watchdog,null,'prelaunch');
 const receipt=Object.freeze({schema:1,model:proof.model,evidence:proof.evidence,artifactIdentityDigest:stableHash(metadataIdentity(st))});receipts.set(receipt,{watchdog,store,file,managedRoot,fp,digest:stableHash(receipt)});return receipt;
}
export async function verifyPythonNativeArtifact(receipt,{watchdog,file,signal}={}){
 const r=receipts.get(receipt);req(r&&r.watchdog===watchdog&&r.file===file&&stableHash(receipt)===r.digest,'Exact code-owned Python artifact receipt unavailable');signal?.throwIfAborted();await verifyHashProofs([r.fp],signal);req(await fs.realpath(file)===file&&await fs.realpath(r.managedRoot)===r.managedRoot&&revalidateGeneralModelEvidence({store:r.store,model:receipt.model,evidence:receipt.evidence}),'Python artifact or discovery identity changed');return receipt;
}
