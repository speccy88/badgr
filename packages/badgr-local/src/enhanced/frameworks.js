// Optional framework orchestration; all executable tools remain behind Badgr's verified sandbox.
// SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { InfrastructureError } from './agent.js';

const PI_VERSION='1.11.0';
const PI_UPSTREAM='58bdf0f7f0a31a2866e592a663c3410449fdbebe';
async function loadPiPackage(name,depsDir){
 const full='@earendil-works/'+name;
 const metadata=depsDir?pathToFileURL(join(resolve(depsDir),'node_modules',full,'package.json')).href:import.meta.resolve(full+'/package.json');
 const info=JSON.parse(await readFile(fileURLToPath(metadata),'utf8'));
 if(info.version!==PI_VERSION||info.name!==full)throw new Error(full+' must be exact audited '+PI_VERSION+' (found '+info.version+')');
 // Fixed published entry path from the audited package metadata, not a model-controlled import.
 const entry=join(dirname(fileURLToPath(metadata)),'dist','index.js');
 return import(pathToFileURL(entry).href);
}
const textOf=m=>typeof m.content==='string'?m.content:(m.content??[]).filter(c=>c.type==='text').map(c=>c.text).join('');
function toOpenAI(messages){
 return messages.flatMap(m=>{
   if(m.role==='system'||m.role==='user')return [{role:m.role,content:textOf(m)}];
   if(m.role==='assistant'){
     const tool_calls=(m.content??[]).filter(c=>c.type==='toolCall').map(c=>({id:c.id,type:'function',function:{name:c.name,arguments:JSON.stringify(c.arguments??{})}}));
     return [{role:'assistant',content:textOf(m)||null,...(tool_calls.length?{tool_calls}:{})}];
   }
   if(m.role==='toolResult')return [{role:'tool',tool_call_id:m.toolCallId,content:textOf(m)}];
   return [];
 });
}
const piUsage=u=>({input:u?.prompt_tokens??0,output:u?.completion_tokens??0,cacheRead:0,cacheWrite:0,totalTokens:(u?.prompt_tokens??0)+(u?.completion_tokens??0),cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}});
const errorText=e=>String(e?.message??e).slice(0,1000);

/**
 * The Pi native core executes only the registered Badgr tool schemas. Its normal coding-agent CLI,
 * filesystem tools, network providers, plugins, sessions and account discovery are not loaded.
 * The custom stream calls the same bounded Badgr model transport used by the reference loop.
 */
export async function createPiDriver({depsDir}={}){
 let core,ai;
 try{
   if(Number(process.versions.node.split('.')[0])<22)throw Error('Node 22.19+ required by Pi');
   [core,ai]=await Promise.all([loadPiPackage('pi-agent-core',depsDir),loadPiPackage('pi-ai',depsDir)]);
   if(typeof core.runAgentLoop!=='function'||typeof ai.createAssistantMessageEventStream!=='function')throw new Error('Audited Pi API unavailable');
 }catch(error){throw new InfrastructureError('Pi cannot be enabled: '+errorText(error));}
 return {id:'pi-core',version:PI_VERSION,upstream:PI_UPSTREAM,
  async run({initialMessages,tools,complete,invoke,signal,budget,model}){
   let failure, directToolError=false, finalContent='', lastStopReason;
   const modelToolCalls=new Map(),invoked=new Set();
   let sequence=0;
   const modelRef={id:model,name:model,api:'openai-completions',provider:'badgr-local',baseUrl:'http://127.0.0.1',reasoning:false,input:['text'],contextWindow:budget.context,maxTokens:budget.maxTokens,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}};
   const toRaw=(name,id,args)=>modelToolCalls.get(id)??{id,function:{name,arguments:JSON.stringify(args??{})}};
   const restricted=tools.map(t=>{
     const f=t.function;
     return {name:f.name,label:f.name,description:f.description,parameters:f.parameters,executionMode:'sequential',execute:async(id,args)=>{
       invoked.add(id);
       try{
         const r=await invoke(toRaw(f.name,id,args));
         return {content:[{type:'text',text:JSON.stringify(r).slice(0,128*1024)}],details:{},isError:!r.ok};
       }catch(e){failure=e;return {content:[{type:'text',text:'Benchmark terminated: '+errorText(e)}],details:{},isError:true,terminate:true};}
     }};
   });
   const streamFn=async(_m,ctx)=>{
     const stream=ai.createAssistantMessageEventStream();
     const response={role:'assistant',api:modelRef.api,provider:modelRef.provider,model:modelRef.id,content:[],usage:piUsage({}),stopReason:'error',timestamp:Date.now()};
     try{
       if(failure)throw failure;
       const r=await complete(toOpenAI(ctx.messages));
       const msg=r.message??{},rawCalls=msg.tool_calls??[];
       if(!tools.length&&rawCalls.length){directToolError=true;throw new Error('Tool calls on direct mission');}
       response.usage=piUsage(r.usage);
       if(msg.content)response.content.push({type:'text',text:String(msg.content)});
       for(const c of rawCalls){
         const id='badgr-'+(++sequence);let args;
         try{args=JSON.parse(c.function?.arguments??'{}');if(args===null||typeof args!=='object'||Array.isArray(args))throw new Error('not object');}
         catch{args={__badgrMalformed:true};}
         modelToolCalls.set(id,{...c,id});
         response.content.push({type:'toolCall',id,name:String(c.function?.name??''),arguments:args});
       }
       response.stopReason=r.finishReason==='length'?'length':rawCalls.length?'toolUse':'stop';
       stream.push({type:'start',partial:{...response,content:[]}});
       stream.push({type:'done',reason:response.stopReason,message:response});
     }catch(e){
       if(!directToolError)failure=e;
       response.errorMessage=errorText(e);response.stopReason=signal?.aborted?'aborted':'error';
       stream.push({type:'error',reason:response.stopReason,error:response});
     }
     stream.end();
     return stream;
   };
   const emit=async event=>{
     if(event.type==='tool_execution_end'&&!invoked.has(event.toolCallId)&&!failure){
       // Pi rejects malformed or nonexistent commands before execute(); log them without running a tool.
       invoked.add(event.toolCallId);
       try{await invoke(toRaw(event.toolName,event.toolCallId,{}),{rejected:'Pi rejected unknown, malformed or truncated tool request'});}
       catch(e){failure=e;}
     }
     if(event.type==='message_end'&&event.message?.role==='assistant'){
       finalContent=textOf(event.message);lastStopReason=event.message.stopReason;
     }
   };
   const config={model:modelRef,toolExecution:'sequential',convertToLlm:x=>x,finishTurn:()=>failure||directToolError?{action:'end'}:undefined};
   await core.runAgentLoop(initialMessages.map(m=>({...m,timestamp:Date.now()})),{messages:[],tools:restricted},config,emit,signal,streamFn);
   if(failure)throw failure;
   if(directToolError)return {status:'model_failure',error:'Tool calls on direct mission',content:finalContent};
   if(lastStopReason==='error'||lastStopReason==='aborted')throw new InfrastructureError('Pi ended in '+lastStopReason);
   return {content:finalContent,status:'completed'};
  }};
}

export async function probeFramework(name,{depsDir}={}){
 if(name==='reference')return {id:name,available:true,execution:'Badgr reference loop'};
 if(name==='pi'||name==='pi-core'){
   try{const driver=await createPiDriver({depsDir});return {id:driver.id,version:driver.version,upstream:driver.upstream,available:true,execution:'Pi core with custom Badgr transport and sandbox-backed tools; secure sandbox still required for executable missions'};}
   catch(e){return {id:'pi-core',version:PI_VERSION,upstream:PI_UPSTREAM,available:false,reason:e.message};}
 }
 if(name==='nanobot')return {id:name,available:false,upstream:'c6bbf0cd560abb2562f5678961de04c7a0317396',reason:'Native AgentRunner/ToolRegistry RPC adapter not yet verified; never run Nanobot CLI with its host workspace, native shell/file tools, plugins, sessions or network providers as a benchmark substitute.'};
 return {id:name,available:false,reason:'Unknown framework'};
}
export async function createFramework(name,options){
 if(!name||name==='reference')return undefined;
 if(name==='pi'||name==='pi-core')return createPiDriver(options);
 const capability=await probeFramework(name,options);
 throw new InfrastructureError(capability.reason);
}
