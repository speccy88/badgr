import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {inventoryEngineInstallations,engineResearchMatrix} from '../../src/enhanced/engine-inventory.js';
import {installedEngineCapabilities} from '../../src/enhanced/engine-profile.js';
async function scratch(fn){const dir=await fs.mkdtemp(path.join(tmpdir(),'badgr-engine-inventory-'));try{await fn(dir);}finally{await fs.rm(dir,{recursive:true,force:true});}}
async function metadata(root,folder,body){await fs.mkdir(path.join(root,folder));await fs.writeFile(path.join(root,folder,'METADATA'),body);}
const installed=(r,id)=>r.engines.find(e=>e.id===id);
test('PATH hint is not runtime identity: files are never executed and no paths reported',()=>scratch(async root=>{
 const bin=path.join(root,process.platform==='win32'?'sushi.exe':'sushi'),marker=path.join(root,'should-not-exist');
 await fs.writeFile(bin,'#!/bin/sh\ntouch '+marker+'\n',{mode:0o755});
 const r=await inventoryEngineInstallations({pathValue:[root,root,'.'].join(path.delimiter)});
 assert.equal(r.scan.pathDirectories,1);
 assert.equal(installed(r,'sushi').status,'installation-hint');
 assert.equal(installed(r,'sushi').adapter,'no-managed-adapter');
 assert.equal(installed(r,'sushi').modelCompatibility,'unverified');
 assert.equal(installed(r,'sushi').version,null);
 assert.equal(installed(r,'colibri').status,'not-observed');
 assert.equal(JSON.stringify(r).includes(root),false);
 await assert.rejects(fs.stat(marker),{code:'ENOENT'});
}));
test('package hints only from explicit bounded roots and matching metadata name/version',()=>scratch(async root=>{
 await metadata(root,'mlx_lm-0.29.0.dist-info','Metadata-Version: 2.1\r\nName: mlx-lm\r\nVersion: 0.29.0\r\n\r\nignore body');
 await metadata(root,'vllm-0.9.dist-info','Name: vllm\nVersion: 0.9\n\nName: sglang');
 await metadata(root,'sglang-0.1.dist-info','Name: unrelated\nVersion: 0.1\n');
 await metadata(root,'omlx-0.2.dist-info','Name: omlx\nVersion: 0.3\n');
 await metadata(root,'mlx_dspark-1.0.dist-info','Name: mlx-dspark\nVersion: 1.0\n'+('x'.repeat(70000)));
 const empty=await inventoryEngineInstallations({pathValue:''});assert.equal(installed(empty,'mlx-lm').status,'not-observed');
 const r=await inventoryEngineInstallations({pathValue:'',sitePackages:[root]});
 assert.equal(installed(r,'mlx-lm').version,'0.29.0');assert.equal(installed(r,'mlx-lm').versionEvidence,'package-metadata-only');
 assert.equal(installed(r,'vllm').version,'0.9');assert.equal(installed(r,'vllm').adapter,'no-managed-adapter');
 for(const id of ['sglang','omlx','mlx-dspark'])assert.equal(installed(r,id).status,'not-observed');
 await metadata(root,'mlx_lm-0.30.dist-info','Name: mlx-lm\nVersion: 0.30\n');
 const mixed=installed(await inventoryEngineInstallations({pathValue:'',sitePackages:[root]}),'mlx-lm');
 assert.equal(mixed.version,null);assert.equal(mixed.versionEvidence,'multiple-package-versions');
 await assert.rejects(inventoryEngineInstallations({sitePackages:['relative']}),/absolute/);
 await assert.rejects(inventoryEngineInstallations({sitePackages:Array(5).fill(root)}),/four/);
}));
test('dry-run slate never authorizes launches or weight spill; unknown capability remains unknown',()=>{
 const byId=(rows,id)=>rows.find(r=>r.id===id);
 const unknown=engineResearchMatrix();
 assert.equal(byId(unknown,'llama.ngram-static').state,'probe-required');assert.equal(byId(unknown,'colibri.tiered').state,'policy-blocked');
 const help='--spec-type [none|ngram-cache]\n--lookup-cache-static FNAME\n--lookup-cache-dynamic FNAME\n--cache-disk PATH\n--cache-disk-max-size N';
 const capabilities=installedEngineCapabilities({id:'llama.cpp',version:'8680'},help);
 const rows=engineResearchMatrix(capabilities);
 assert.equal(byId(rows,'llama.ngram-static').state,'advertised-needs-validation');assert.equal(byId(rows,'llama.ngram-dynamic').state,'not-advertised-or-blocked');
 assert.equal(byId(rows,'llama.prompt-cache-disk').state,'policy-blocked');assert.equal(byId(rows,'sushi.engram').state,'adapter-unavailable');
 assert.ok(rows.every(x=>!x.launchAuthorized&&!x.fitVerified));
});
test('CLI inventory-only ignores probe binary and does not open the selected private database',()=>scratch(async root=>{
 const {enhancedCli}=await import('../../src/enhanced/cli.js');let result;
 const code=await enhancedCli(['engines','--inventory-only','--binary',path.join(root,'no-executable'),'--home',path.join(root,'private-new')],{say:s=>{result=JSON.parse(s)}});
 assert.equal(code,0);assert.equal(result.installed,null);assert.equal(result.probeError,null);assert.ok(result.inventory.engines.length>4);
 await assert.rejects(fs.stat(path.join(root,'private-new')),{code:'ENOENT'});
}));
