#!/usr/bin/env node
// Protocol fixture only; this is never used as real inference or performance evidence.
import http from 'node:http';
const args=process.argv.slice(2);
if(args.includes('--help')){console.log('--host HOST\n--port PORT\n--api-key KEY\n--ctx-size N\n--n-gpu-layers N\n--alias NAME\n--parallel N\n--jinja\n--list-devices\n--device NAME\n--no-op-offload\n--no-kv-offload');process.exit(0);}
if(args.includes('--list-devices')){console.log('Available devices:\n  CUDA0: fixture only');process.exit(0);}
const get=k=>args[args.indexOf(k)+1];
const port=Number(get('--port')),host=get('--host'),key=get('--api-key'),model=get('--alias');
if(host!=='127.0.0.1'||!key||key.length<20)process.exit(2);
console.error('offloaded 0/4 layers to GPU');
const s=http.createServer((req,res)=>{
 if(req.headers.authorization!=='Bearer '+key){res.writeHead(401).end();return;}
 if(req.url==='/v1/models'){res.setHeader('content-type','application/json');res.end(JSON.stringify({data:[{id:model}]}));return;}
 if(req.url==='/v1/chat/completions'){req.resume();req.on('end',()=>{res.setHeader('content-type','text/event-stream');res.end('data: '+JSON.stringify({choices:[{delta:{content:'fixture'}}]})+'\n\ndata: '+JSON.stringify({choices:[{delta:{},finish_reason:'stop'}],usage:{prompt_tokens:5,completion_tokens:1}})+'\n\ndata: [DONE]\n\n');});return;}
 res.writeHead(404).end();
});
s.listen(port,host);process.on('SIGTERM',()=>s.close(()=>process.exit(0)));
