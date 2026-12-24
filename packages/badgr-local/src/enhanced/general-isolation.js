// SPDX-License-Identifier: Apache-2.0
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
export const CLOSED_BOOK_LAUNCHER_SHA='c444e4882c53324fe24f01a579023075b1dd463f12b53728521466bdc732b877';
export const CLOSED_BOOK_FILTER_SHA='343e6df508d2fd1e711a61986f6930315c199d0e05d6085a77c093609b9560e6';
const script=fileURLToPath(new URL('./closed-book-launcher.py',import.meta.url));
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
export const closedBookLauncherEnvironment=()=>({PATH:'/usr/bin:/bin',LANG:'C.UTF-8',LC_ALL:'C.UTF-8'});
export const closedBookNativeEnvironment=binary=>({...closedBookLauncherEnvironment(),LD_LIBRARY_PATH:path.dirname(binary)});
export async function closedBookLaunch(binary,args){
 req(process.platform==='linux'&&process.arch==='x64'&&typeof process.getuid==='function'&&process.getuid()!==0,'Closed-book reference isolation requires unprivileged Linux x86-64');
 req(path.isAbsolute(binary),'Closed-book requires an exact absolute native binary');
 const native=await fs.realpath(binary),python=await fs.realpath('/usr/bin/python3');
 for(const f of [native,python,script]){const st=await fs.lstat(f);req(st.isFile()&&!st.isSymbolicLink()&&(st.mode&0o022)===0,'Unsafe closed-book native/launcher file');}
 const scriptSha256=createHash('sha256').update(await fs.readFile(script)).digest('hex');
 req(scriptSha256===CLOSED_BOOK_LAUNCHER_SHA,'Exact reviewed closed-book launcher required');
 return {binary:python,args:['-I','-S',script,native,...args],native,nativeArgs:[...args],scriptSha256};
}
export function parseClosedBookMarker(log){
 const matches=[...String(log).matchAll(/^BADGR_CLOSED_BOOK_ISOLATION ([a-f0-9]{64}) (\d+) (\d+)$/gm)];
 if(matches.length!==1)return null;
 const [,sha,before,after]=matches[0],baseline=Number(before),filters=Number(after);
 return sha===CLOSED_BOOK_FILTER_SHA&&Number.isSafeInteger(baseline)&&baseline>=0&&filters===baseline+1?{filterSha256:sha,baseline,filters}:null;
}
export function verifyClosedBookStatus(status,marker){
 const fields=Object.fromEntries(String(status).split('\n').filter(l=>l.includes(':')).map(l=>[l.slice(0,l.indexOf(':')),l.slice(l.indexOf(':')+1).trim()]));
 return !!marker&&fields.NoNewPrivs==='1'&&fields.Seccomp==='2'&&Number(fields.Seccomp_filters)>=marker.filters&&['CapEff','CapPrm','CapAmb'].every(k=>/^0+$/.test(fields[k]??''));
}
export function parseOwnedListeners(tcp,tcp6,inodes){
 const rows=[];
 for(const [family,data] of [[4,tcp],[6,tcp6]])for(const line of String(data).split('\n').slice(1)){const fields=line.trim().split(/\s+/);if(fields[3]==='0A'&&inodes.has(fields[9]))rows.push({family,address:fields[1]});}
 return rows;
}
export async function verifyClosedBookProcess({child,launch,marker,port,previousStart=null,signal}){
 signal?.throwIfAborted();
 const pid=child?.pid;
 req(Number.isSafeInteger(pid)&&pid>1&&child.exitCode===null&&child.signalCode===null&&marker&&launch?.native,'Owned isolated process unavailable');
 const root='/proc/'+pid;
 const [native,status,stat,names,tcp,tcp6,cmdline]=await Promise.all([fs.realpath(root+'/exe'),fs.readFile(root+'/status','utf8'),fs.readFile(root+'/stat','utf8'),fs.readdir(root+'/fd'),fs.readFile(root+'/net/tcp','utf8'),fs.readFile(root+'/net/tcp6','utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e;}),fs.readFile(root+'/cmdline')]);
 req(cmdline.equals(Buffer.from([launch.native,...launch.nativeArgs].join('\0')+'\0')),'Exact native runtime command identity unavailable');
 req(native===launch.native&&verifyClosedBookStatus(status,marker),'Kernel closed-book proof or native process identity unavailable');
 const start=stat.slice(stat.lastIndexOf(')')+2).split(/\s+/)[19];
 req(/^\d+$/.test(start??'')&&(!previousStart||previousStart===start),'Native process start identity changed');
 req(names.length<=4096,'Native descriptor inspection exceeds bound');
 const links=await Promise.all(names.map(n=>fs.readlink(root+'/fd/'+n).catch(e=>{if(e.code==='ENOENT')return '';throw e;})));
 const inodes=new Set(links.map(s=>/^socket:\[(\d+)\]$/.exec(s)?.[1]).filter(Boolean));
 const listeners=parseOwnedListeners(tcp,tcp6,inodes),expected='0100007F:'+port.toString(16).toUpperCase().padStart(4,'0');
 req(listeners.length===1&&listeners[0].family===4&&listeners[0].address===expected,'Exact private loopback listener proof unavailable');
 signal?.throwIfAborted();
 return {protocol:'linux-x64-seccomp-outbound-deny-v1',filterSha256:marker.filterSha256,launcherSha256:launch.scriptSha256,processStart:start,noNewPrivileges:true,unprivileged:true,privateLoopbackListener:true,exactNativeCommandVerified:true,outboundConnectDenied:true,datagramAndRawDenied:true,addressedSendDenied:true,externalNetworkDeniedVerified:true};
}
