// Windows ACL equivalent of owner-only POSIX directory/file. No modification.
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {childEnvironment} from './child-environment.js';
const exec=promisify(execFile),SYSTEM='S-1-5-18',ADMIN='S-1-5-32-544';
const SID=/^S-1-(?:\d+-)*\d+$/;
const READ_MASK=(0x1|0x8|0x20|0x80|0x20000|0x100000|0x80000000|0x20000000)>>>0;
const ANCESTOR_REPLACE_MASK=(0x40|0x10000|0x40000|0x80000|0x10000000|0x40000000)>>>0;
export function validWindowsPrivatePathEvidence(evidence,requests){
 if(!evidence||!SID.test(evidence.sid??'')||!Array.isArray(evidence.items)||evidence.items.length!==requests.length)return false;
 const trusted=new Set([evidence.sid,SYSTEM,ADMIN]);
 return evidence.items.every((item,i)=>{
  const req=requests[i];
  if(!item||item.index!==i||item.reparse!==false||item.directory!==req.directory||item.hasDacl!==true||!SID.test(item.owner??'')||!Array.isArray(item.rules)||item.rules.length<1||item.rules.length>512)return false;
  if(req.policy!=='ancestor'&&!trusted.has(item.owner))return false;
  // TrustedInstaller is privileged Windows servicing identity, only for ancestors.
  if(req.policy==='ancestor'&&!trusted.has(item.owner)&&item.owner!=='S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464')return false;
  return item.rules.every(rule=>{
   if(!SID.test(rule?.sid??'')||!['Allow','Deny'].includes(rule.type)||!Number.isSafeInteger(rule.mask)||rule.mask<0||rule.mask>0xffffffff||typeof rule.inheritOnly!=='boolean')return false;
   if(rule.type==='Deny'||rule.inheritOnly||trusted.has(rule.sid))return true;
   if(req.policy==='secret')return rule.mask===0;
   if(req.policy==='ancestor')return (rule.mask&ANCESTOR_REPLACE_MASK)===0;
   return (rule.mask&(~READ_MASK))===0;
  });
 });
}
// Strict module-free .NET output protocol. No raw path or ACL payload is
// logged: only categorical failure is exposed to a caller.
export function parseWindowsAclEvidence(stdout){
 const lines=String(stdout).trim().split(/\r?\n/),head=lines.shift()?.split('\t');
 if(head?.length!==2||head[0]!=='SID'||!SID.test(head[1]))throw Error('acl-output-invalid');
 const evidence={sid:head[1],items:[]};
 for(const line of lines){
  const p=line.split('\t');
  if(p[0]==='ITEM'&&p.length===6&&Number(p[1])===evidence.items.length&&['True','False'].includes(p[2])&&['True','False'].includes(p[3])&&['True','False'].includes(p[5])){
   evidence.items.push({index:Number(p[1]),reparse:p[2]==='True',directory:p[3]==='True',owner:p[4],hasDacl:p[5]==='True',rules:[]});
  }else if(p[0]==='RULE'&&p.length===6&&Number(p[1])===evidence.items.length-1&&['True','False'].includes(p[5])){
   evidence.items.at(-1)?.rules.push({sid:p[2],type:p[3],mask:Number(p[4]),inheritOnly:p[5]==='True'});
  }else throw Error('acl-output-invalid');
 }
 return evidence;
}
export async function inspectWindowsPrivatePaths(requests,{execImpl=exec}={}){
 if(process.platform!=='win32'&&execImpl===exec)return {allowed:false,reason:'windows-acl-unavailable'};
 if(!Array.isArray(requests)||!requests.length||requests.length>64||requests.some(r=>!r||typeof r.file!=='string'||!(/^[A-Za-z]:\\/.test(r.file))||r.file.slice(2).includes(':')||r.file.includes('\0')||!['managed','secret','ancestor'].includes(r.policy)||typeof r.directory!=='boolean'))return {allowed:false,reason:'windows-acl-path-invalid'};
 const data=Buffer.from(requests.map(r=>r.file).join('\0'),'utf8').toString('base64');
 // Windows PowerShell/.NET Framework: avoid module auto-loading entirely.
 const script=[
 "$ErrorActionPreference='Stop'",
 "$files=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('"+data+"')).Split([char]0)",
 "$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value",
 "[Console]::WriteLine(('SID'+[char]9+$sid)); $i=0",
 "foreach($file in $files){",
 " $attributes=[IO.File]::GetAttributes($file)",
 " $directory=(($attributes -band [IO.FileAttributes]::Directory) -ne 0)",
 " $reparse=(($attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0)",
 " $acl=if($directory){[IO.Directory]::GetAccessControl($file)}else{[IO.File]::GetAccessControl($file)}",
 " $raw=[Security.AccessControl.RawSecurityDescriptor]::new($acl.GetSecurityDescriptorBinaryForm(),0)",
 " $owner=$acl.GetOwner([Security.Principal.SecurityIdentifier]).Value",
 " [Console]::WriteLine(([string]::Join([string][char]9,[string[]]@('ITEM',$i,$reparse,$directory,$owner,($null -ne $raw.DiscretionaryAcl)))))",
 " foreach($r in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){",
 "  $mask=([int64]$r.FileSystemRights -band 4294967295)",
 "  $inheritOnly=(($r.PropagationFlags -band [Security.AccessControl.PropagationFlags]::InheritOnly) -ne 0)",
 "  [Console]::WriteLine(([string]::Join([string][char]9,[string[]]@('RULE',$i,$r.IdentityReference.Value,$r.AccessControlType.ToString(),$mask,$inheritOnly))))",
 " };$i++",
 "}"].join('\n');
 const root=process.env.SystemRoot??'C:\\Windows';
 if(!path.win32.isAbsolute(root))return {allowed:false,reason:'windows-acl-runtime-unavailable'};
 let stdout;
 try{({stdout}=await execImpl(path.win32.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{timeout:8000,maxBuffer:256*1024,windowsHide:true,env:childEnvironment()}));}catch{return {allowed:false,reason:'windows-acl-native-probe-failed'};}
 let evidence;
 try{evidence=parseWindowsAclEvidence(stdout);}catch{return {allowed:false,reason:'windows-acl-output-invalid'};}
 if(validWindowsPrivatePathEvidence(evidence,requests))return {allowed:true,reason:null};
 const index=requests.findIndex((req,i)=>!validWindowsPrivatePathEvidence({sid:evidence.sid,items:[{...evidence.items[i],index:0}]},[req]));
 return {allowed:false,reason:index>=0?'windows-acl-policy-denied-'+requests[index].policy+'-'+index:'windows-acl-policy-denied'};
}
export async function verifyWindowsPrivatePaths(requests,options){return (await inspectWindowsPrivatePaths(requests,options)).allowed;}
export function windowsAncestorRequests(file){
 const list=[];let p=path.win32.dirname(file);
 while(p!==file&&list.length<48){list.push({file:p,directory:true,policy:'ancestor'});file=p;p=path.win32.dirname(file);}
 return list;
}
