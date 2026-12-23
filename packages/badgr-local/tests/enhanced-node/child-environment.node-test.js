import {test} from 'node:test';
import assert from 'node:assert/strict';
import {childEnvironment} from '../../src/enhanced/child-environment.js';
import {inspectExecutable} from '../../src/enhanced/runtime.js';
test('hosted research credentials are absent from copied child environments, preserving parent and ordinary variables',()=>{
 const parent={PATH:'/usr/bin',CUDA_VISIBLE_DEVICES:'0',BADGR_OPENAI_API_KEY:'fake-test-key',OPENAI_API_KEY:'fake-test-key',BADGR_OPENAI_KEY_FILE:'/private/fake-path',openai_api_key:'fake-uppercase-test'};
 assert.deepEqual(childEnvironment(parent),{PATH:'/usr/bin',CUDA_VISIBLE_DEVICES:'0'});
 assert.ok(parent.OPENAI_API_KEY);assert.ok(parent.BADGR_OPENAI_KEY_FILE);
});
test('runtime option probes receive sanitized environment',async()=>{
 const name='BADGR_OPENAI_KEY_FILE',old=process.env[name];process.env[name]='/private/fake-test-path';
 try{ const help=await inspectExecutable('unused-fixture',{execImpl:async(_file,args,options)=>{
  assert.deepEqual(args,['--help']);assert.equal(options.env[name],undefined);
  assert.equal(options.env.OPENAI_API_KEY,undefined);assert.equal(options.env.BADGR_OPENAI_API_KEY,undefined);
  return {stdout:'fixture'};
 }});assert.match(help,/fixture/); }finally{if(old===undefined)delete process.env[name];else process.env[name]=old;}
});
