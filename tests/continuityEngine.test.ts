import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_MUSIC_VIDEO_SCENES, DEFAULT_CONTINUITY_BIBLE } from '../src/data/sampleProject';
import { buildRenderPrompt } from '../src/utils/studioEngine';
import { parseJsonScript } from '../src/utils/jsonScriptParser';
import { clampSeamDuration, compileSeam, getSeam, makeSeam, seamFingerprint, seamWindow, splitDuration, sumSeconds, scaffoldIdea } from '../src/utils/continuityEngine';

const bible = DEFAULT_CONTINUITY_BIBLE;
const [a,c] = SAMPLE_MUSIC_VIDEO_SCENES;

test('32 seconds has four 8-second slots; 286.4 has exact tail and no drift', () => {
  assert.deepEqual(splitDuration(32,8),[8,8,8,8]);
  const full=splitDuration(286.4,8);
  assert.equal(full.length,36);
  assert.equal(full.at(-1),6.4);
  assert.equal(sumSeconds(full),286.4);
  assert.throws(()=>splitDuration(0,8));
});

test('seam reads the outgoing landing and incoming start; existing shot text and timing remain unchanged', () => {
  const before = JSON.stringify([a,c]);
  const seam = makeSeam(a,c,bible);
  assert.equal(seam.promptA,a.landingPrompt);
  assert.equal(seam.promptC,c.startPrompt);
  assert.equal(seam.mode,'editorial');
  assert.equal(JSON.stringify([a,c]),before);
  const window = seamWindow(a.durationSeconds,seam.durationSeconds);
  assert.equal(window.additionalRuntimeSeconds,0);
  assert.equal(window.outgoingReservationSeconds+window.incomingReservationSeconds,seam.durationSeconds);
});
test('identical continuous endpoints require no separate bridge budget',()=>{
  const matching = {...c, startPrompt:a.landingPrompt};
  const seam=makeSeam(a,matching,bible,'continuous');
  assert.equal(seam.durationSeconds,0);
  assert.match(seam.promptB,/no separately generated bridge/);
});
test('bridge cannot claim more time than either adjacent clip',()=>{
  assert.equal(clampSeamDuration(99,a,c),5);
  assert.equal(clampSeamDuration(-1,a,c),0);
});
test('source edits invalidate saved seam without altering it',()=>{
  const seam=makeSeam(a,c,bible);
  const saved={...a,transition:{...a.transition,seam}};
  const changed={...c,startPrompt:'Different opening'};
  assert.equal(getSeam(saved,changed,bible).promptC,c.startPrompt);
  assert.notEqual(seam.sourceFingerprint,seamFingerprint(saved,changed,bible));
  assert.notEqual(seam.sourceFingerprint,seamFingerprint(saved,c,{...bible,protagonistLock:'Other identity'}));
});
test('identity and palette are compiled into both prompt types',()=>{
  const compiled=buildRenderPrompt(a,bible);
  assert.ok(compiled.includes(bible.protagonistLock));
  assert.ok(compiled.includes(bible.colorPalette));
  const seam=compileSeam(makeSeam(a,c,bible),bible,5);
  assert.ok(seam.includes(bible.protagonistLock));
  assert.ok(seam.includes(bible.colorPalette));
});
test('offline draft prepares all three fields for every exact-duration slot without claiming lip-sync',()=>{
  const clips=scaffoldIdea('Enter the boutique.\nLook at the display.', splitDuration(32,8));
  assert.equal(clips.length,4);
  assert.equal(sumSeconds(clips.map(s=>s.durationSeconds)),32);
  assert.ok(clips.every(s=>s.startPrompt && s.connectionPrompt && s.landingPrompt && !s.lipSync && !s.approved));
  assert.equal(new Set(clips.map(s=>s.id)).size,4);
});
test('JSON export and import preserves a manually prepared seam',()=>{
  const seam={...makeSeam(a,c,bible),source:'user' as const,promptB:'Custom handoff, preserve exactly.'};
  const data={continuityBible:bible,scenes:[{...a, transition:{...a.transition,seam}},c]};
  const parsed=parseJsonScript(JSON.stringify(data));
  assert.equal(parsed.scenes.length,2);
  assert.deepEqual(parsed.scenes[0].transition.seam,seam);
  assert.equal(parsed.scenes[1].id,c.id);
});
