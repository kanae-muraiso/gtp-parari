// Run with Node 22.18+ (native type stripping).
import assert from "node:assert/strict";
import { readCaptureMetadata,normalizeLocalCapture,groupPhotos } from "../src/lib/parari/photoDiary/metadata.ts";
import { photoAssetRef,parsePhotoAssetRef } from "../src/lib/parari/photoDiary/assets.ts";
const owner="11111111-1111-4111-8111-111111111111",id="22222222-2222-4222-8222-222222222222";
assert.deepEqual(parsePhotoAssetRef(photoAssetRef(owner,id)),{owner,path:owner+"/"+id+".jpg"});
for(const value of ["https://other.test/a.jpg","/api/photo-diary/assets/../a.jpg",photoAssetRef(owner,id)+"?token=x",photoAssetRef(owner,id)+"/"])assert.equal(parsePhotoAssetRef(value),null);
assert.equal(normalizeLocalCapture("2026:12:22 23:59:59"),"2026-12-22T23:59:59");
assert.equal(normalizeLocalCapture("2026:02:29 10:10:00"),null);
assert.equal(normalizeLocalCapture("2024:02:29 10:10:00"),"2024-02-29T10:10:00");
assert.equal(normalizeLocalCapture("2026-12-22T24:00"),null);
const photos=[{id:"unknown",capturedAt:null},{id:"day2",capturedAt:"2026-12-23T00:01:00"},{id:"late",capturedAt:"2026-12-22T23:59:00"},{id:"early",capturedAt:"2026-12-22T07:00:00"}];
assert.deepEqual(groupPhotos(photos).map(g=>[g.day,g.photos.map(p=>p.id)]),[["2026-12-22",["early","late"]],["2026-12-23",["day2"]],[null,["unknown"]]]);
assert.equal(groupPhotos(photos,true).length,1);
assert.equal(groupPhotos([]).length,0);
// Construct a real little-endian Exif APP1 containing capture time, UTC offset and GPS.
const tiff=Buffer.alloc(220);
tiff.write("II",0);tiff.writeUInt16LE(42,2);tiff.writeUInt32LE(8,4);
const entry=(p,tag,type,count,value)=>{tiff.writeUInt16LE(tag,p);tiff.writeUInt16LE(type,p+2);tiff.writeUInt32LE(count,p+4);tiff.writeUInt32LE(value,p+8);};
tiff.writeUInt16LE(2,8);entry(10,0x8769,4,1,38);entry(22,0x8825,4,1,68);
tiff.writeUInt16LE(2,38);entry(40,0x9003,2,20,122);entry(52,0x9011,2,7,142);
tiff.writeUInt16LE(4,68);entry(70,1,2,2,78);entry(82,2,5,3,152);entry(94,3,2,2,87);entry(106,4,5,3,176);
tiff.write("2026:12:22 23:59:59\0",122);tiff.write("-10:00\0",142);
for(const [p,n] of [[152,21],[160,30],[168,0],[176,158],[184,7],[192,30]]){tiff.writeUInt32LE(n,p);tiff.writeUInt32LE(1,p+4);}
const app1=Buffer.concat([Buffer.from("Exif\0\0"),tiff]);
const header=Buffer.from([0xff,0xd8,0xff,0xe1,0,0]);header.writeUInt16BE(app1.length+2,4);
const jpeg=Buffer.concat([header,app1,Buffer.from([0xff,0xd9])]);
const meta=readCaptureMetadata(jpeg);
assert.equal(meta.capturedAt,"2026-12-22T23:59:59");assert.equal(meta.offset,"-10:00");assert.equal(meta.latitude,21.5);assert.ok(Math.abs(meta.longitude+158.125)<1e-8);
assert.deepEqual(readCaptureMetadata(jpeg.subarray(0,10)),{capturedAt:null,offset:null,latitude:null,longitude:null});
assert.equal(readCaptureMetadata(new Uint8Array(200)).capturedAt,null);
console.log("photo diary metadata, chronological grouping and stable references: PASS");
