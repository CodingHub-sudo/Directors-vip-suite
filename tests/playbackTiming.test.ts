import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playbackDurationSeconds } from '../src/utils/playbackTiming';
import { splitDuration, sumSeconds } from '../src/utils/continuityEngine';

test('unrendered playback honors a subsecond tail and the full planned runtime', () => {
  const durations = splitDuration(8.4, 8);
  assert.deepEqual(durations, [8, 0.4]);
  const playbackDurations = durations.map(playbackDurationSeconds);
  assert.deepEqual(playbackDurations, [8, 0.4]);
  assert.equal(sumSeconds(playbackDurations), 8.4);
});

test('ordinary clip durations and legacy fallback behavior remain unchanged', () => {
  assert.equal(playbackDurationSeconds(3), 3);
  assert.equal(playbackDurationSeconds(5), 5);
  assert.equal(playbackDurationSeconds(8), 8);
  assert.equal(playbackDurationSeconds(0), 5);
  assert.equal(playbackDurationSeconds(Number.NaN), 5);
  assert.equal(playbackDurationSeconds(-0.4), 1);
});
