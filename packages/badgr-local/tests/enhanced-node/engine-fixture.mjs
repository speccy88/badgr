#!/usr/bin/env node
// Real HTTP/process lifecycle fixture, synthetic logs; never evidence of GPU acceleration.
import http from 'node:http';
import fs from 'node:fs';
const args=process.argv.slice(2),get=k=>args.includes(k)?args[args.indexOf(k)+1]:null;
if(args.includes('--version')){console.error('version: 1234 (synthetic-fixture)');process.exit(0);}
if(args.includes('--help')){console.log('--host HOST\n--port PORT\n--api-key KEY\n--ctx-size N\n--n-gpu-layers N\n--alias NAME\n--parallel N\n--jinja\n--list-devices\n--device NAME\n--fit on|off\n--lazy-mode on|off\n--spec-type none,ngram-cache\n--lookup-cache-static FNAME\n--lookup-cache-dynamic FNAME');process.exit(0);}
if(args.includes('--list-devices')){console.log('Available devices:\n  CUDA0: synthetic-fixture');process.exit(0);}
const port=Number(get('--port')),host=get('--host'),key=get('--api-key'),model=get('--alias');
if(host!=='127.0.0.1'||!key||get('--device')!=='CUDA0'||get('--fit')!=='off')process.exit(2);
if(process.env.LLAMA_ARG_DEVICE||process.env.GGML_CUDA_ENABLE_UNIFIED_MEMORY)process.exit(3);
console.error(model==='partial'?'offloaded 3/4 layers to GPU':'offloaded 4/4 layers to GPU');
console.error('CUDA0 model buffer size = 128.00 MiB\nCPU_Mapped model buffer size = 8.00 MiB\nCPU compute buffer size = 1.00 MiB');
if(model==='spill')console.error('CPU KV buffer size = 16.00 MiB');
else if(model!=='unknown')console.error('CUDA0 KV buffer size = 16.00 MiB');
const stage=get('--lookup-cache-static');
if(stage&&!fs.existsSync(stage))process.exit(4);
const server=http.createServer((req,res)=>{
 if(req.headers.authorization!=='Bearer '+key){res.writeHead(401).end();return;}
 if(req.url==='/v1/models'){res.setHeader('content-type','application/json');res.end(JSON.stringify({data:[{id:model}]}));return;}
 res.writeHead(404).end();
});
server.listen(port,host);
process.on('SIGTERM',()=>{const dynamic=get('--lookup-cache-dynamic');if(dynamic)fs.writeFileSync(dynamic,'synthetic cache only');server.close(()=>process.exit(0));});
