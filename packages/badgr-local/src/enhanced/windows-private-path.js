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
// Read-only DACL + reparse-point proof in a single bounded Windows-native process.
export async function verifyWindowsPrivatePaths(requests,{execImpl=exec}={}){
 if(process.platform!=='win32'&&execImpl===exec)return false;
 if(!Array.isArray(requests)||!requests.length||requests.length>64||requests.some(r=>!r||typeof r.file!=='string'||!path.win32.isAbsolute(r.file)||!['managed','secret','ancestor'].includes(r.policy)||typeof r.directory!=='boolean'))return false;
 const data=Buffer.from(JSON.stringify(requests.map(r=>r.file)),'utf8').toString('base64');
 const script=[
 "$ErrorActionPreference='Stop'",
 "$files=ConvertFrom-Json ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('"+data+"')))",
 "$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value",
 "$items=@(); $i=0",
 "foreach($file in $files){",
 " $f=Get-Item -LiteralPath $file -Force",
 " $acl=Get-Acl -LiteralPath $file",
 " $raw=[Security.AccessControl.RawSecurityDescriptor]::new($acl.GetSecurityDescriptorBinaryForm(),0)",
 " $rules=@($acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]) | ForEach-Object {",
 " @{sid=$_.IdentityReference.Value;type=$_.AccessControlType.ToString();mask=([int64]$_.FileSystemRights -band 4294967295);inheritOnly=(($_.PropagationFlags -band [Security.AccessControl.PropagationFlags]::InheritOnly) -ne 0)}",
 " })",
 " $items+=@{index=$i;reparse=(($f.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0);directory=[bool]$f.PSIsContainer;owner=$acl.GetOwner([Security.Principal.SecurityIdentifier]).Value;hasDacl=($null -ne $raw.DiscretionaryAcl);rules=$rules};$i++",
 "}",
 "@{sid=$sid;items=$items} | ConvertTo-Json -Compress -Depth 6"].join('\n');
 const root=process.env.SystemRoot??'C:\\Windows';
 if(!path.win32.isAbsolute(root))return false;
 try{const {stdout}=await execImpl(path.win32.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{timeout:8000,maxBuffer:256*1024,windowsHide:true,env:childEnvironment()});return validWindowsPrivatePathEvidence(JSON.parse(String(stdout).trim()),requests);}catch{return false;}
}
export function windowsAncestorRequests(file){
 const list=[];let p=path.win32.dirname(file);
 while(p!==file&&list.length<48){list.push({file:p,directory:true,policy:'ancestor'});file=p;p=path.win32.dirname(file);}
 return list;
}
