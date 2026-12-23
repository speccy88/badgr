// Windows NTFS IDs and native timestamps may exceed Number's exact range.
// Keep exact decimal strings in JSON; preserve POSIX existing representation.
import path from 'node:path';
const windows=process.platform==='win32';
const dec=s=>typeof s==='string'&&/^(?:0|[1-9][0-9]*)$/.test(s);
export function normalizeWindowsStat(st){
 if(typeof st.ino!=='bigint'||st.ino<=0n||typeof st.dev!=='bigint'||st.dev<0n||typeof st.mtimeNs!=='bigint'||typeof st.ctimeNs!=='bigint'||typeof st.size!=='bigint'||st.size<0n||st.size>BigInt(Number.MAX_SAFE_INTEGER))throw Error('windows-file-id-unavailable');
 return {isFile:()=>st.isFile(),isDirectory:()=>st.isDirectory(),isSymbolicLink:()=>st.isSymbolicLink(),
  ino:st.ino.toString(),dev:st.dev.toString(),size:Number(st.size),nlink:Number(st.nlink),uid:Number(st.uid),mode:Number(st.mode),
  mtimeMs:Number(st.mtimeNs)/1e6,ctimeMs:Number(st.ctimeNs)/1e6,mtimeNs:st.mtimeNs.toString(),ctimeNs:st.ctimeNs.toString()};
}
export async function exactStat(call,platform=process.platform){
 return platform==='win32'?normalizeWindowsStat(await call({bigint:true})):call();
}
export function hasExactWindowsIdentity(st){return dec(st?.ino)&&st.ino!=='0'&&dec(st?.dev)&&typeof st.mtimeNs==='string'&&typeof st.ctimeNs==='string';}
export function metadataIdentity(st){return {dev:st.dev,ino:st.ino,size:st.size,mtimeMs:st.mtimeMs,...(st.mtimeNs!==undefined?{mtimeNs:st.mtimeNs}:{})};}
export function sameMetadata(a,b){return a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.mtimeNs===b.mtimeNs;}
export function sameFullMetadata(a,b){return sameMetadata(a,b)&&a.ctimeMs===b.ctimeMs&&a.ctimeNs===b.ctimeNs;}
export function normalWindowsPath(file){
 if(typeof file!=='string')return null;
 // For canonical *local drive* paths only, remove the Win32 extended-length
 // prefix. Never translate UNC/network/device/ADS paths into local paths.
 const noPrefix=file.replace(/^\\\\\?\\(?=[A-Za-z]:\\)/,'');
 if(!/^[A-Za-z]:\\/.test(noPrefix)||noPrefix.slice(2).includes(':'))return null;
 return path.win32.normalize(noPrefix);
}
export function canonicalPathEqual(a,b,platform=process.platform){
 if(platform!=='win32')return a===b;
 const x=normalWindowsPath(a),y=normalWindowsPath(b);
 return !!x&&!!y&&x.toLowerCase()===y.toLowerCase();
}
