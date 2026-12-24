/** Display-only public model links; never guess from a local name or path. */
const repoPattern=/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const revisionPattern=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const shaPattern=/^[a-f0-9]{64}$/;
export function modelCardUrls(model){
 const repository=model?.repository,revision=model?.revision;
 if(typeof repository!=='string'||!repoPattern.test(repository)||repository.includes('..')||repository.includes('--')||repository.split('/').some(x=>/[.-]$/.test(x))||typeof revision!=='string'||!revisionPattern.test(revision))return null;
 const root='https://huggingface.co/'+repository.split('/').map(encodeURIComponent).join('/');
 return {card:root,pinned:root+'/tree/'+encodeURIComponent(revision)};
}
/** An explicit public, immutable discovery descriptor, not a model label.
 * Historical descriptors may omit private:false, but published resolve URLs
 * were recorded only for public, nongated variants. Validate those bytes too. */
export function catalogModelIdentity(v){
 if(v?.source!=='huggingface'||v.private===true||v.gated===true)return null;
 const identity={repository:v.repo,revision:v.revision},urls=modelCardUrls(identity);
 if(!urls||!Array.isArray(v.files)||!v.files.length||v.files.length>100||!Array.isArray(v.urls))return null;
 const expected=v.files.map(f=>typeof f.path==='string'&&f.path.length&&f.path.split('/').every(x=>x&&x!=='.'&&x!=='..')&&!/[\\\\\x00-\x1f]/.test(f.path)?urls.card+'/resolve/'+identity.revision+'/'+f.path.split('/').map(encodeURIComponent).join('/'):null);
 if(expected.some(x=>!x)||expected.length!==v.urls.length||!expected.every(x=>v.urls.includes(x)))return null;
 return identity;
}
/** Read-only bounded archive projection. Join exact candidate ID and full
 * publisher checksum from an explicitly linked catalog; conflicting public
 * identities for the same bytes remain unlinked. No name-based matching. */
export function archivedModelCards(store,cycles,{wanted=null,maxCatalogs=1000}={}){
 const seen=new Map(),conflicts=new Set(),cache=new Map();
 const wantedSet=wanted?new Set(wanted):null;
 function load(id){if(typeof id!=='string'||!id||id.length>120)return null;if(cache.has(id))return cache.get(id);if(cache.size>=maxCatalogs)throw Error('Model card catalog proof bound reached');const row=store.get(id);const p=row?.kind==='catalog'&&row.payload?.variants;const list=Array.isArray(p)&&p.length<=2000?p:null;cache.set(id,list);return list;}
 try{
  if(!store?.get||!Array.isArray(cycles)||cycles.length>10000)return {};
  for(const cycle of cycles){const p=cycle?.kind==='plan'&&cycle.payload;if(p?.kind!=='automation-cycle'||!Array.isArray(p.results)||p.results.length>100)continue;
   for(const r of p.results){if(r?.status!=='completed'||!Array.isArray(r.archiveIds)||!r.archiveIds.length||r.archiveIds.length>100)continue;const sha=r?.sha256;if(!shaPattern.test(sha??''))continue;const artifact='sha256:'+sha;if(wantedSet&&!wantedSet.has(artifact))continue;
    const linked=store.get(r.archiveIds[0]),life=linked?.payload;
    if(linked?.kind!=='plan'||life?.kind!=='scheduled-result'||life.completed!==true||life.artifactId!==artifact||life.memorySafety?.cleanup?.confirmed!==true||life.memorySafety?.breach!==null||!Array.isArray(life.reportIds)||!life.reportIds.length||!life.reportIds.every(id=>r.archiveIds.includes(id)))continue;
    const catalogs=[r.catalogDescriptorId,p.catalogId].filter(Boolean);
    for(const id of new Set(catalogs)){
     const list=load(id);if(!list)continue;
     for(const v of list){if(v?.id!==r.id||v.files?.length!==1||v.files[0]?.sha256!==sha)continue;
      const identity=catalogModelIdentity(v);if(!identity)continue;
      const previous=seen.get(artifact);if(previous&&(previous.repository!==identity.repository||previous.revision!==identity.revision))conflicts.add(artifact);else if(!previous)seen.set(artifact,identity);
     }
    }
   }
  }
 }catch{return {}}
 return Object.fromEntries([...seen].filter(([key])=>!conflicts.has(key)));
}
export function appendModelCardLinks(parent,model){
 const urls=modelCardUrls(model);if(!urls)return parent;
 const wrapper=document.createElement('span');wrapper.className='model-card-links';
 for(const [label,href,title] of [['Model card ↗',urls.card,'Hugging Face model card for exact artifact repository'],['Pinned revision ↗',urls.pinned,'Files at the immutable archived revision']]){
  const a=document.createElement('a');a.textContent=label;a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.title=title;wrapper.append(a);
 }parent.append(wrapper);return parent;
}
