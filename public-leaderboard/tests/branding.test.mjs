import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
test('ModelScout Pages entry uses exact renamed repository link and relative assets under the project subpath',async()=>{
 const page=await fs.readFile(new URL('../site/index.html',import.meta.url),'utf8');
 assert.match(page,/<title>ModelScout · Community Benchmarks<\/title>/);
 assert.match(page,/<strong>ModelScout<\/strong>/);
 assert.match(page,/<footer>ModelScout · Apache-2.0/);
 assert.match(page,/href="https:\/\/github\.com\/speccy88\/modelscout\/tree\/main\/public-leaderboard"/);
 for(const asset of ['style.css','app.js','results.json'])assert.ok(page.includes('./'+asset),asset);
 assert.doesNotMatch(page,/speccy88\/badgr|speccy88\.github\.io\/badgr/);
});
