import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
const src=await readFile(new URL('../src/lib/parari/instagram/reelJobPolicy.ts',import.meta.url),'utf8');
const m=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(src)).toString('base64'));
const id='11111111-1111-4111-8111-111111111111',key='22222222-2222-4222-8222-222222222222';
const intent={workId:id,idempotencyKey:key,sha256:'a'.repeat(64),bytes:500,caption:'test',shareToFeed:false,username:'creator.test',confirmed:true};
assert.deepEqual(m.parseReelIntent(intent),intent);
for(const patch of [{confirmed:false},{workId:'bad'},{idempotencyKey:'bad'},{sha256:'x'},{bytes:0},{bytes:26214401},{caption:'x'.repeat(2201)},{username:'a/b'},{shareToFeed:'false'}])assert.equal(m.parseReelIntent({...intent,...patch}),null);
assert.equal(m.jobPath(id,key),id+'/'+key+'.mp4');assert.throws(()=>m.jobPath(id,'../x'));
const job={id:key,owner_user_id:id,work_id:id,account_generation:key,ig_user_id:'123',idempotency_key:key,video_sha256:intent.sha256,video_bytes:500,caption:'test',share_to_feed:false,status:'processing',destination_username:'creator.test',permalink:null,error_code:null,media_removed_at:null,expires_at:'2027-01-01'};
assert.equal(m.sameReelIntent(job,intent),true);assert.equal(m.sameReelIntent(job,{...intent,caption:'other'}),false);
assert.equal(m.projectReelJob(job).username,'creator.test');for(const k of ['ig_user_id','owner_user_id','account_generation','video_sha256'])assert.equal(k in m.projectReelJob(job),false);
assert.equal(m.isTerminal('publishing'),false);assert.equal(m.isTerminal('uncertain'),true);assert.equal(m.isActive('uncertain'),true);
function box(kind,...data){const b=Buffer.concat(data);const h=Buffer.alloc(8);h.writeUInt32BE(8+b.length);h.write(kind,4);return Buffer.concat([h,b]);}
const mvhd=Buffer.alloc(20);mvhd.writeUInt32BE(1000,12);mvhd.writeUInt32BE(6000,16);
const avc=Buffer.alloc(28);avc.writeUInt16BE(720,24);avc.writeUInt16BE(1280,26);
function track(k,d){const desc=Buffer.alloc(8);desc.writeUInt32BE(1,4);return box('trak',box('mdia',box('minf',box('stbl',box('stsd',desc,box(k,d))))));}
const mp4=Buffer.concat([box('ftyp',Buffer.from('isom')),box('moov',box('mvhd',mvhd),track('avc1',avc),track('mp4a',Buffer.alloc(28))),box('mdat',Buffer.alloc(60))]);
assert.equal(m.validGeneratedMp4(mp4),true);assert.equal(m.validGeneratedMp4(mp4.subarray(0,-8)),false);assert.equal(m.validGeneratedMp4(Buffer.alloc(500)),false);
const wrong=Buffer.from(mp4);wrong.write('vp09',wrong.indexOf('avc1'));assert.equal(m.validGeneratedMp4(wrong),false);
const short=Buffer.from(mp4);short.writeUInt32BE(1000,short.indexOf('mvhd')+20);assert.equal(m.validGeneratedMp4(short),false);
// Source-level guard checks. The route's external calls are behind persisted
// CAS; ambiguous provider outcomes must never call media_publish twice.
const route=await readFile(new URL('../src/app/api/instagram/reel-jobs/route.ts',import.meta.url),'utf8');
assert.match(route,/PARARI_INSTAGRAM_PUBLISH_ENABLED==="1"\?connectionConfig\(\):null/);assert.match(route,/PARARI_INSTAGRAM_PUBLISH_ENABLED==="1"/);assert.match(route,/transition\(row,"publishing"\)/);assert.match(route,/if\(row.status==="publishing"\)/);assert.match(route,/return terminal\(claim,"uncertain","publishUnknown"\)/);assert.equal((route.match(/await publishInstagramReel\(/g)||[]).length,1);
console.log('Instagram Reel job policy tests passed');
