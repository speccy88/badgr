// SPDX-License-Identifier: Apache-2.0
// Conservative repository metadata attribution only. A filename is never
// evidence of architecture, parameters, base model or runtime compatibility.
const GGUF=/\.gguf$/i,OTHER_WEIGHTS=/\.(?:safetensors?|bin|pt|pth|onnx|npz)$/i;
const ANCILLARY=/(?:^|[-_.\/])(?:mmproj|projector|adapter|lora|controlvector|imatrix|importance-matrix|tokenizer|vocab|mtp|draft|dspark|dflash|embed|reranker)(?:[-_.\/]|$)/i;
const QUANT_SUFFIX=/(?:[-_.](?:UD-)?(?:IQ[1-8]|Q[1-8]|TQ[12]|PTQ[1-8])(?:_[A-Z0-9]+)*|[-_.](?:MXFP4|BF16|F16|F32|FP16|FP32|FP8|INT[248]|TERNARY))$/i;
const SHA=/^[a-f0-9]{64}$/i;
const nameOf=f=>f?.rfilename??f?.path;
const fileName=v=>typeof v==='string'&&v.length>0&&v.length<=4096&&!v.startsWith('/')&&!v.includes('\\')&&!/[\u0000-\u001f\u007f]/.test(v)&&!v.split('/').some(x=>!x||x==='.'||x==='..');
function familyOf(name){const stem=name.replace(/\.gguf$/i,'');return stem.replace(QUANT_SUFFIX,'')||null;}
/** Use only an explicitly observed bounded roster and an exact target path.
 * Nested, mixed, ancillary or multiple-family artifacts are artifact-only.
 * A flat single family is still merely repository-revision declaration scope. */
export function ggufRepositoryMetadataScope(files,target,{complete=false}={}){
 const refused=reason=>({scope:'artifact-only',reason});
 if(complete!==true||!Array.isArray(files)||!files.length||files.length>20000)return refused('roster-incomplete');
 if(!fileName(target)||!GGUF.test(target)||target.includes('/'))return refused('nested-or-unknown-artifact');
 const names=new Set(),hashes=new Set(),families=new Set();let found=0,weights=0;
 for(const f of files){const p=nameOf(f);if(f?.rfilename!==undefined&&f?.path!==undefined&&f.rfilename!==f.path||!fileName(p)||names.has(p))return refused('roster-ambiguous');names.add(p);
  if(OTHER_WEIGHTS.test(p))return refused('mixed-weight-formats');
  if(!GGUF.test(p))continue;weights++;if(p===target)found++;
  if(p.includes('/')||ANCILLARY.test(p))return refused('nested-or-companion-weight');
  if(/-\d{5}-of-\d{5}\.gguf$/i.test(p))return refused('split-weight-roster');
  const family=familyOf(p);if(!family)return refused('unrecognized-family');families.add(family);
  const hash=f.lfs?.sha256??f.lfs?.oid??f.sha256;if(typeof hash!=='string'||!SHA.test(hash))return refused('artifact-sha-unverified');const h=hash.toLowerCase();if(hashes.has(h))return refused('artifact-alias');hashes.add(h);
 }
 if(found!==1||!weights||families.size!==1)return refused('multiple-or-unverified-families');
 return {scope:'repository-revision',reason:'single-flat-family-roster'};
}
/** Old cached/display fields never constitute an artifact-header claim. */
export function artifactOnlyGguf(v){const f=v?.files?.[0]?.path;return v?.format==='gguf'&&(v.repositoryMetadataScope==='artifact-only'||typeof f==='string'&&f.includes('/'));}
export function headerOnlyArchitectureEvidence(e){return !!e&&Array.isArray(e.evidence)&&e.evidence.every(x=>x.kind==='gguf-header')&&(e.parameterScope===null||e.parameterScope==='artifact-header');}

/** An exact header source must name the exact pinned artifact path, not a
 * sibling under the same repository/revision. Scoped nested claims also
 * require the bounded prefix SHA. */
export function headerEvidenceMatchesArtifact(e,d,{requireHeaderDigest=false}={}){
 if(!e||!d||typeof d.repo!=='string'||typeof d.revision!=='string'||!fileName(d.filename)||!Array.isArray(e.evidence))return false;
 const url='https://huggingface.co/'+d.repo.split('/').map(encodeURIComponent).join('/')+'/resolve/'+d.revision+'/'+d.filename.split('/').map(encodeURIComponent).join('/');
 return e.evidence.every(x=>x.kind!=='gguf-header'||x.sourceUrl===url&&(!requireHeaderDigest||typeof x.sha256==='string'&&SHA.test(x.sha256)));
}
