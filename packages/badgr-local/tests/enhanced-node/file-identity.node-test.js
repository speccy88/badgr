import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeWindowsStat,exactStat,metadataIdentity,sameMetadata,sameFullMetadata,hasExactWindowsIdentity,canonicalPathEqual,normalWindowsPath} from '../../src/enhanced/file-identity.js';
const stat={ino:90071992547409931n,dev:0n,size:1000n,nlink:1n,uid:0n,mode:0n,mtimeNs:1798038180000000123n,ctimeNs:1798038180000000124n,isFile:()=>true,isSymbolicLink:()=>false,isDirectory:()=>false};
test('Windows exact file identity preserves adjacent IDs/timestamps beyond Number precision across JSON',async()=>{
 const a=await exactStat(async o=>{assert.equal(o.bigint,true);return stat;},'win32');
 const b=normalizeWindowsStat({...stat,ino:stat.ino+1n});
 assert.equal(a.ino,stat.ino.toString());assert.ok(hasExactWindowsIdentity(a));assert.equal(a.dev,'0');
 assert.notEqual(a.ino,b.ino);assert.equal(sameMetadata(a,b),false);
 assert.equal(sameMetadata(a,JSON.parse(JSON.stringify(metadataIdentity(a)))),true);
 assert.equal(sameMetadata(a,normalizeWindowsStat({...stat,mtimeNs:stat.mtimeNs+1n})),false);
 assert.equal(sameFullMetadata(a,normalizeWindowsStat({...stat,ctimeNs:stat.ctimeNs+1n})),false);
 assert.throws(()=>normalizeWindowsStat({...stat,ino:0n}),/unavailable/);
 assert.throws(()=>normalizeWindowsStat({...stat,ino:Number(stat.ino)}),/unavailable/);
});
test('Windows canonical comparison removes only extended local-drive prefix, rejects UNC and ADS',()=>{
 assert.equal(canonicalPathEqual('C:\\Users\\Test\\file','\\\\?\\c:\\users\\test\\file','win32'),true);
 assert.equal(canonicalPathEqual('C:\\Users\\Test\\file','D:\\Users\\Test\\file','win32'),false);
 assert.equal(normalWindowsPath('\\\\server\\share\\file'),null);
 assert.equal(normalWindowsPath('\\\\?\\UNC\\server\\share\\file'),null);
 assert.equal(normalWindowsPath('C:\\Users\\test\\file:stream'),null);
});
