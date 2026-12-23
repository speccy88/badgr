// Minimal DOM contract simulation for portable CI. Visual layout checked separately in a real browser.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {fixture,args} from './fixture.mjs';
import {summarizeGuardedArchive} from '../convert.mjs';
class E {
 constructor(tag='div',text='',value=''){this.tag=tag;this.textContent=text;this.value=value;this.children=[];this.events={};this.attrs={};this.disabled=false;this.hidden=false;}
 append(...children){this.children.push(...children);if(this.tag==='select'&&this.children.length&&this.children.length===children.length)this.value=this.children[0].value}
 replaceChildren(...children){this.children=[];this.value='';this.append(...children)}
 addEventListener(name,fn){this.events[name]=fn}
 setAttribute(k,v){this.attrs[k]=v}
 querySelector(selector){const m=/^option\[value="([^"]+)"\]$/.exec(selector);return m?this.children.find(x=>x.value===m[1]):null}
 get selectedOptions(){return this.children.filter(x=>x.value===this.value)}
 dispatch(name){this.events[name]?.()}
}
async function ui(row){
 const ids=['count-hardware','count-models','count-results','count-submissions','hardware-cards','all-hardware','hardware','model','backend','version','quantization','context','suite','protocol','max-peak','max-limit','min-speed','min-quality','sort','reset','match-note','shown','results','empty'];
 const options=['hardware','model','backend','version','quantization','context','suite','protocol','sort'];
 const map=Object.fromEntries(ids.map(id=>[id,new E(options.includes(id)?'select':'div')]));
 map.sort.append(...['hardware','model','peak','limit','speed','quality','useful'].map(x=>new E('option',x,x)));map.sort.value='hardware';
 const source=await fs.readFile(new URL('../site/app.js',import.meta.url),'utf8');
 const ctx={document:{getElementById:id=>map[id],createElement:tag=>new E(tag)},Option:function(label,value){return new E('option',label,value)},fetch:async()=>({ok:true,json:async()=>({schemaVersion:1,contributions:[row]})})};
 vm.runInNewContext(source,ctx,{filename:'app.js'});
 // Fetch chain is asynchronous; wait through the real Node event loop once.
 await new Promise(r=>setImmediate(r));return map;
}
test('static UI binds actual public hardware and benchmark rows, gates sorting by exact protocol, filters and resets',async()=>{
 const row=summarizeGuardedArchive(fixture(),args),m=await ui(row);
 assert.equal(m['count-hardware'].textContent,1);assert.equal(m['count-results'].textContent,2);assert.equal(m.results.children.length,2);
 assert.equal(m.sort.querySelector('option[value="quality"]').disabled,true);
 m.protocol.value=row.results[1].protocolSha256;m.protocol.dispatch('input');
 assert.equal(m.results.children.length,1);assert.equal(m.sort.querySelector('option[value="quality"]').disabled,false);
 m.sort.value='quality';m.sort.dispatch('input');m['min-quality'].value='90';m['min-quality'].dispatch('input');assert.equal(m.results.children.length,0);assert.equal(m.empty.hidden,false);
 m.reset.dispatch('click');assert.equal(m.results.children.length,2);
 m.protocol.value=row.results[0].protocolSha256;m.protocol.dispatch('input');assert.equal(m.sort.querySelector('option[value="speed"]').disabled,false);
 m.sort.value='speed';m.sort.dispatch('input');assert.equal(m.results.children.length,1);
 m.reset.dispatch('click');m['hardware-cards'].children[0].dispatch('click');assert.notEqual(m.hardware.value,'');assert.equal(m['hardware-cards'].children[0].attrs['aria-pressed'],'true');m['all-hardware'].dispatch('click');assert.equal(m.hardware.value,'');
});
test('informational performance protocol cannot activate speed ranking',async()=>{
 const f=fixture();f[1].payload.trials[0].usage.outputTokens=5;
 const row=summarizeGuardedArchive(f,args),m=await ui(row);
 m.protocol.value=row.results[0].protocolSha256;m.protocol.dispatch('input');assert.equal(m.sort.querySelector('option[value="speed"]').disabled,true);
});
