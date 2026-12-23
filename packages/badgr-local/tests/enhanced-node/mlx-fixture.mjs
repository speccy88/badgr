#!/usr/bin/env node
// Mock model roster demonstrates that cached model IDs must never be chosen by position.
import http from 'node:http';
const args=process.argv.slice(2);
if(args.includes('--help')){console.log('--host HOST\n--port PORT\n--model PATH\n--max-kv-size N');process.exit(0);}
if(process.env.HF_HUB_OFFLINE!=='1'||process.env.TRANSFORMERS_OFFLINE!=='1')process.exit(3);
const get=k=>args[args.indexOf(k)+1];
const s=http.createServer((req,res)=>{
  if(req.url==='/v1/models'){res.setHeader('content-type','application/json');res.end(JSON.stringify({data:[{id:'not-the-requested-model'}]}));return;}
  if(req.url==='/v1/chat/completions'){let body='';req.on('data',c=>body+=c);req.on('end',()=>{
    const b=JSON.parse(body);
    if(b.model!=='default_model'){res.writeHead(400).end();return;}
    res.setHeader('content-type','text/event-stream');res.end('data: '+JSON.stringify({choices:[{delta:{content:'fixture'}}]})+'\n\ndata: '+JSON.stringify({choices:[{delta:{},finish_reason:'stop'}],usage:{prompt_tokens:2,completion_tokens:1}})+'\n\ndata: [DONE]\n\n');
  });return;}
  res.writeHead(404).end();
});
s.listen(Number(get('--port')),get('--host'));process.on('SIGTERM',()=>s.close(()=>process.exit(0)));
