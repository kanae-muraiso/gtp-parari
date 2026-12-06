const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const original = require.extensions[".ts"];
require.extensions[".ts"] = (module, filename) => {
  const result = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    reportDiagnostics: true, fileName: filename
  });
  assert.equal((result.diagnostics || []).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  module._compile(result.outputText, filename);
};
try {
  const { createVideoCompositionSsot, initialVideoMixerSettings, parseVideoMixer, serializeVideoMixer, VIDEO_MIXER_TAG } = require("../src/lib/parari/video-mixer/videoMixerSsot.ts");
  const { parseBlocks } = require("../src/lib/parari/ssot-v2/parseBlocks.ts");
  const initial = initialVideoMixerSettings();
  const raw = createVideoCompositionSsot("Test video");
  const panels = parseBlocks(raw);
  assert.deepEqual(panels.map(p=>p.tag), ["PAGE","VIDEO_MIXER"]);
  assert.deepEqual(parseVideoMixer(panels[1].raw), initial);
  assert.deepEqual(parseVideoMixer("[VIDEO_MIXER]"), initial);
  const state={...initial,layout:"crop",mirrorA:true,audioSource:"external",sync:{offsetA:1.25,offsetB:2.5,duration:180}};
  assert.deepEqual(parseVideoMixer(serializeVideoMixer(state)),state);
  assert.equal(serializeVideoMixer({...state, localPath:"/Users/private.mp4", blob:"media"}).includes("private.mp4"),false);
  assert.throws(()=>parseVideoMixer('[VIDEO_MIXER] {"version":2}'));
  assert.throws(()=>serializeVideoMixer({...state,sync:{offsetA:-1,offsetB:null,duration:180}}));
  assert.throws(()=>parseVideoMixer("[VIDEO_MIXER]\n[TEXT]"));
  assert.equal(parseBlocks(createVideoCompositionSsot("x\n[VIDEO_MIXER]")).filter(p=>p.tag===VIDEO_MIXER_TAG).length,1);
  console.log("PASS: VIDEO COMPOSITION SSOT and validated VIDEO MIXER settings.");
} finally {
  if(original) require.extensions[".ts"]=original; else delete require.extensions[".ts"];
}
