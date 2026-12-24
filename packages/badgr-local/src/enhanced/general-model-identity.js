// SPDX-License-Identifier: Apache-2.0
// Publisher-discovery identity, never inferred from the display alias or local filename.
import {stableHash} from './store.js';
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
const HEX=/^[a-f0-9]{64}$/,REV=/^[a-f0-9]{40}$/,REPO=/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\/[A-Za-z0-9][A-Za-z0-9._-]{0,175}$/;
// Exact official llama.cpp 29bf7a1 include/llama.h llama_ftype values.
// Only publisher labels with a recognized corresponding native GGUF header
// type are admitted. Retain the publisher's UD-specific label verbatim.
const FILE_TYPES=Object.freeze({0:'F32',1:'F16',2:'Q4_0',3:'Q4_1',7:'Q8_0',8:'Q5_0',9:'Q5_1',10:'Q2_K',11:'Q3_K_S',12:'Q3_K_M',13:'Q3_K_L',14:'Q4_K_S',15:'Q4_K_M',16:'Q5_K_S',17:'Q5_K_M',18:'Q6_K',19:'IQ2_XXS',20:'IQ2_XS',21:'Q2_K_S',22:'IQ3_XS',23:'IQ3_XXS',24:'IQ1_S',25:'IQ4_NL',26:'IQ3_S',27:'IQ3_M',28:'IQ2_S',29:'IQ2_M',30:'IQ4_XS',31:'IQ1_M',32:'BF16',36:'TQ1_0',37:'TQ2_0',38:'MXFP4',39:'NVFP4',40:'Q1_0',41:'Q2_0',42:'F8_E4M3',143:'PTQ1_0'});
export function generalQuantizationMatches(label,fileType){
 return typeof label==='string'&&/^[A-Z0-9_-]{1,40}$/.test(label)&&Number.isInteger(fileType)&&Object.hasOwn(FILE_TYPES,fileType)&&label.replace(/^UD-/,'').replace(/^FP16$/,'F16').replace(/^FP32$/,'F32')===FILE_TYPES[fileType];
}
const validFilename=p=>typeof p==='string'&&p.length<=512&&p.split('/').every(s=>/^[A-Za-z0-9][A-Za-z0-9._+-]{0,199}$/.test(s)&&s!=='.'&&s!=='..')&&/\.gguf$/i.test(p)&&!/-\d{5}-of-\d{5}\.gguf$/i.test(p);
const modelKeys='artifactSha256,filename,ggufFileType,quantization,repository,revision,sizeBytes';
export function validateGeneralModelDescriptor(m){
 return !!m&&Object.keys(m).sort().join(',')===modelKeys&&REPO.test(m.repository??'')&&REV.test(m.revision??'')&&HEX.test(m.artifactSha256??'')&&validFilename(m.filename)&&Number.isSafeInteger(m.sizeBytes)&&m.sizeBytes>0&&generalQuantizationMatches(m.quantization,m.ggufFileType);
}
export function normalizeGeneralModelReference(value){
 req(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join(',')==='catalogId,filename,quantization,repository,sizeBytes,variantId','General requires typed immutable model discovery reference');
 req(/^[A-Za-z0-9._:-]{1,120}$/.test(value.catalogId??'')&&typeof value.variantId==='string'&&value.variantId.length>0&&value.variantId.length<=1024&&REPO.test(value.repository??'')&&/^[A-Z0-9_-]{1,40}$/.test(value.quantization??'')&&validFilename(value.filename)&&Number.isSafeInteger(value.sizeBytes)&&value.sizeBytes>0,'Invalid General model discovery reference');
 return {...value};
}
function catalogVariant(store,reference,identity){
 normalizeGeneralModelReference(reference);
 const row=store.get(reference.catalogId),variants=row?.payload?.variants;
 req(row?.kind==='catalog'&&Array.isArray(variants)&&variants.length<=10000,'Authorized public discovery snapshot unavailable');
 const found=variants.filter(v=>v.id===reference.variantId);req(found.length===1,'Exact unique discovery variant unavailable');
 const v=found[0],f=v.files?.[0];
 const expectedUrl='https://huggingface.co/'+reference.repository+'/resolve/'+identity.revision+'/'+reference.filename.split('/').map(encodeURIComponent).join('/');
 req(v.source==='huggingface'&&v.format==='gguf'&&v.complete===true&&v.gated===false&&v.private!==true&&v.repo===reference.repository&&v.revision===identity.revision&&v.quantization===reference.quantization&&v.weightBytes===reference.sizeBytes&&Array.isArray(v.files)&&v.files.length===1&&f.path===reference.filename&&f.sizeBytes===reference.sizeBytes&&f.sha256===identity.artifactSha256&&identity.sizeBytes===reference.sizeBytes&&Array.isArray(v.urls)&&v.urls.length===1&&v.urls[0]===expectedUrl,'Publisher exact revision, quantization, file size or SHA does not match authorized discovery');
 return {row,v};
}
export function verifyGeneralDiscoveryReference({store,reference,revision,sha256}){
 req(REV.test(revision??'')&&HEX.test(sha256??''),'Exact publisher revision and SHA required');
 const {row,v}=catalogVariant(store,reference,{revision,artifactSha256:sha256,sizeBytes:reference.sizeBytes});
 return {catalogDigest:stableHash(row),variantDigest:stableHash(v)};
}
export function verifyGeneralModel({store,candidate,info,computedSha256,metadata}){
 const r=normalizeGeneralModelReference(candidate.generalModel);
 req(computedSha256===candidate.sha256&&info.size===r.sizeBytes&&metadata?.complete===true&&generalQuantizationMatches(r.quantization,metadata.kv?.['general.file_type']),'Verified local GGUF SHA, size or native file type does not match discovery');
 const model={repository:r.repository,quantization:r.quantization,filename:r.filename,sizeBytes:r.sizeBytes,artifactSha256:candidate.sha256,revision:candidate.revision,ggufFileType:metadata.kv['general.file_type']};
 req(validateGeneralModelDescriptor(model),'Invalid exact model descriptor');
 const {row,v}=catalogVariant(store,r,model);
 return {model,evidence:{reference:r,catalogDigest:stableHash(row),variantDigest:stableHash(v),metadataDigest:stableHash(model)}};
}
export function revalidateGeneralModelEvidence({store,model,evidence}){
 req(validateGeneralModelDescriptor(model)&&evidence?.metadataDigest===stableHash(model)&&evidence.reference.repository===model.repository&&evidence.reference.quantization===model.quantization&&evidence.reference.filename===model.filename&&evidence.reference.sizeBytes===model.sizeBytes,'General model metadata proof differs');
 const {row,v}=catalogVariant(store,evidence.reference,model);
 req(evidence.catalogDigest===stableHash(row)&&evidence.variantDigest===stableHash(v),'General discovery provenance changed');
 return true;
}
