import type { ContinuityBible, DirectorScene, SeamPlan, SceneAsset } from '../types';
import { createBlankScene } from '../data/sampleProject';

// Treat decimal seconds as integer milliseconds when building the timeline.
export function splitDuration(totalSeconds: number, slotSeconds = 8): number[] {
  const total = Math.round(totalSeconds * 1000);
  const slot = Math.round(slotSeconds * 1000);
  if (!Number.isFinite(total) || !Number.isFinite(slot) || total < 1 || slot < 1 || Math.ceil(total / slot) > 120) {
    throw new Error('Enter a positive duration with no more than 120 clips.');
  }
  const result: number[] = [];
  for (let elapsed = 0; elapsed < total; elapsed += slot) {
    result.push(Math.min(slot, total - elapsed) / 1000);
  }
  return result;
}

export const sumSeconds = (values: number[]) =>
  values.reduce((sum, value) => sum + Math.round(value * 1000), 0) / 1000;
const clean = (value?: string) => typeof value === 'string' ? value.trim() : '';
const normalized = (value?: string) => clean(value).toLowerCase().replace(/\s+/g, ' ').replace(/[.?!]+$/, '');

export function lockDirective(bible: ContinuityBible): string {
  return [
    clean(bible.protagonistLock) && `Identity: ${bible.protagonistLock}`,
    clean(bible.wardrobeLock) && `Wardrobe: ${bible.wardrobeLock}`,
    clean(bible.lightingAndLens) && `Lighting/lens: ${bible.lightingAndLens}`,
    clean(bible.colorPalette) && `Palette: ${bible.colorPalette}`,
  ].filter(Boolean).join('; ');
}

function assetMarker(asset?: SceneAsset | null) {
  if (!asset) return null;
  const url = asset.url || '';
  return [asset.name, asset.mimeType, url.length, url.slice(0,120), url.slice(Math.floor(url.length/2), Math.floor(url.length/2)+120), url.slice(-120)];
}

export function seamFingerprint(a: DirectorScene, c: DirectorScene, bible: ContinuityBible): string {
  const input = JSON.stringify([
    a.id, c.id, a.landingPrompt, c.startPrompt, a.durationSeconds, c.durationSeconds,
    a.location, c.location, a.timeOfDay, c.timeOfDay, a.aspectRatio, c.aspectRatio,
    a.transition.type, a.transition.outgoingDirection, a.transition.incomingDirection,
    a.lipSync, c.lipSync, a.audioCue, c.audioCue,
    assetMarker(a.landingAsset), assetMarker(c.startAsset),
    lockDirective(bible),
  ]);
  let hash = 2166136261;
  for (let index = 0; index < input.length; index++) hash = Math.imul(hash ^ input.charCodeAt(index), 16777619);
  return (hash >>> 0).toString(16);
}

export function maxSeamDuration(a: DirectorScene, c: DirectorScene): number {
  // Equal reservation on each side means adjacent seams cannot claim more than a full clip.
  return Math.max(0, Math.min(a.durationSeconds, c.durationSeconds));
}

export function clampSeamDuration(value: number, a: DirectorScene, c: DirectorScene): number {
  return Number.isFinite(value) ? Math.round(Math.max(0, Math.min(value, maxSeamDuration(a, c))) * 1000) / 1000 : 0;
}

export function seamWindow(boundarySeconds: number, budgetSeconds: number) {
  return {
    startSeconds: Math.round((boundarySeconds - budgetSeconds / 2) * 1000) / 1000,
    boundarySeconds: Math.round(boundarySeconds * 1000) / 1000,
    endSeconds: Math.round((boundarySeconds + budgetSeconds / 2) * 1000) / 1000,
    outgoingReservationSeconds: budgetSeconds / 2,
    incomingReservationSeconds: budgetSeconds / 2,
    additionalRuntimeSeconds: 0,
  };
}

export function makeSeam(a: DirectorScene, c: DirectorScene, bible: ContinuityBible, mode?: SeamPlan['mode']): SeamPlan {
  const promptA = clean(a.landingPrompt);
  const promptC = clean(c.startPrompt);
  const sameState = Boolean(promptA && normalized(promptA) === normalized(promptC));
  const actualMode = mode ?? (a.transition.type === 'Continuous' ? 'continuous' : 'editorial');
  const hasLocations = ![a.location, c.location].some(v => !clean(v) || normalized(v).includes('unspecified'));
  const locationChange = hasLocations && normalized(a.location) !== normalized(c.location);
  const sameSpace = !locationChange && normalized(a.timeOfDay) === normalized(c.timeOfDay);
  const vectorNotes = [
    clean(a.transition.outgoingDirection) && `Outgoing direction: ${a.transition.outgoingDirection}.`,
    clean(a.transition.incomingDirection) && `Incoming direction: ${a.transition.incomingDirection}.`,
  ].filter(Boolean).join(' ');
  const budget = sameState || (actualMode === 'editorial' && ['Hard Cut', 'Match Cut'].includes(a.transition.type)) ? 0 : actualMode === 'editorial' ? 0.5 : 1;
  const durationSeconds = clampSeamDuration(budget, a, c);
  let promptB = '';
  if (!promptA || !promptC) {
    promptB = 'Complete the outgoing landing and incoming start descriptions before resolving this seam. Do not invent missing endpoint states.';
  } else if (sameState && actualMode === 'continuous') {
    promptB = 'Reuse the matching endpoint as the next opening. Continue the existing motion naturally; no separately generated bridge is required.';
  } else if (actualMode === 'continuous') {
    promptB = [
      'Begin exactly at Prompt A. Continue the existing subject and camera motion, preserving screen direction, momentum, pose, scale and contact with the environment.',
      sameSpace ? 'Resolve only the movement needed to reach Prompt C.' : 'The endpoints change space or time: verify a physically traversable path or choose an intentional editorial cut; do not teleport or invent a new location.',
      vectorNotes,
      'Land exactly at Prompt C. Preserve all approved identity and wardrobe details and match the soundtrack across the boundary.',
    ].filter(Boolean).join(' ');
  } else {
    promptB = [
      `Use an intentional ${a.transition.type === 'Continuous' ? 'match cut' : a.transition.type.toLowerCase()} between Prompt A and Prompt C; do not morph characters or simulate an impossible physical connection.`,
      vectorNotes,
      'Match the visual or musical cue while preserving both scenes and all approved identity details.',
    ].filter(Boolean).join(' ');
  }
  return {
    toSceneId: c.id, sourceFingerprint: seamFingerprint(a, c, bible), mode: actualMode,
    promptA, promptB, promptC, durationSeconds, source: 'local_draft',
  };
}

export function readSeam(value: unknown): SeamPlan | undefined {
  if (!value || typeof value !== 'object') return;
  const s = value as Partial<SeamPlan>;
  if (typeof s.toSceneId !== 'string' || typeof s.sourceFingerprint !== 'string' ||
      !['continuous','editorial'].includes(s.mode || '') ||
      !['local_draft','ai_suggested','user'].includes(s.source || '') ||
      typeof s.promptA !== 'string' || typeof s.promptB !== 'string' || typeof s.promptC !== 'string' ||
      typeof s.durationSeconds !== 'number' || !Number.isFinite(s.durationSeconds) || s.durationSeconds < 0) return;
  return s as SeamPlan;
}

export function getSeam(a: DirectorScene, c: DirectorScene, bible: ContinuityBible): SeamPlan {
  const stored = readSeam(a.transition.seam);
  return stored?.toSceneId === c.id
    ? { ...stored, durationSeconds: clampSeamDuration(stored.durationSeconds, a, c) }
    : makeSeam(a, c, bible);
}

export function compileSeam(seam: SeamPlan, bible: ContinuityBible, boundarySeconds: number): string {
  return [
    `A — OUTGOING ENDPOINT: ${seam.promptA || '[Missing endpoint]'}`,
    `B — CONNECTION (${seam.mode}; ${seam.durationSeconds}s within existing timeline at ${boundarySeconds}s): ${seam.promptB}`,
    `C — INCOMING START: ${seam.promptC || '[Missing starting point]'}`,
    lockDirective(bible) && `PROTECTED CONTINUITY: ${lockDirective(bible)}. No unauthorized changes.`,
    'Preserve soundtrack timing; the bridge adds zero runtime.',
  ].filter(Boolean).join('\n\n');
}

export type DraftBeat = Pick<DirectorScene, 'title' | 'startPrompt' | 'connectionPrompt' | 'landingPrompt'> &
  Partial<Pick<DirectorScene, 'location' | 'setting' | 'timeOfDay' | 'audioCue'>>;

export function assembleDraft(beats: DraftBeat[], durations: number[], source: 'user' | 'ai_suggested'): DirectorScene[] {
  if (!Array.isArray(beats) || beats.length !== durations.length || beats.some(b => !clean(b.startPrompt) || !clean(b.connectionPrompt) || !clean(b.landingPrompt))) {
    throw new Error('Draft must contain a complete A/B/C prompt for each timed clip.');
  }
  return beats.map((beat, index) => ({
    ...createBlankScene(index + 1),
    title: clean(beat.title) || `Clip ${index + 1}`,
    startPrompt: clean(beat.startPrompt),
    connectionPrompt: clean(beat.connectionPrompt),
    landingPrompt: clean(beat.landingPrompt),
    location: clean(beat.location) || 'Location Unspecified',
    setting: clean(beat.setting) || 'EXT',
    timeOfDay: clean(beat.timeOfDay) || 'NIGHT',
    audioCue: clean(beat.audioCue),
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `draft-${Date.now()}-${index}`,
    durationSeconds: durations[index],
    startPromptSource: source, connectionPromptSource: source, landingPromptSource: source,
    lipSync: false, approved: false,
    transition: { type: beats[index+1] && ((clean(beat.location) && clean(beats[index+1].location) && normalized(beat.location) !== normalized(beats[index+1].location)) || (clean(beat.timeOfDay) && clean(beats[index+1].timeOfDay) && normalized(beat.timeOfDay) !== normalized(beats[index+1].timeOfDay))) ? 'Match Cut' : 'Continuous', outgoingDirection: '', incomingDirection: '' },
  }));
}

export function scaffoldIdea(idea: string, durations: number[]): DirectorScene[] {
  const lines = idea.split(/\n+/).map(line=>clean(line).replace(/[.?!]+$/, '')).filter(Boolean);
  if (!lines.length) throw new Error('Enter a rough concept first.');
  if (lines.length > durations.length) throw new Error('Use fewer concept lines or a longer timeline so no beat is discarded.');
  const beats: DraftBeat[] = durations.map((_, i) => {
    const beat = lines[Math.min(lines.length - 1, Math.floor(i * lines.length / durations.length))];
    const prior = i > 0 ? lines[Math.min(lines.length - 1, Math.floor((i - 1) * lines.length / durations.length))] : beat;
    const phase = i === 0 ? 'Establish' : i === durations.length - 1 ? 'Resolve' : 'Develop';
    return {
      title: `${phase} · ${beat.slice(0, 48)}`,
      startPrompt: i === 0 ? `Opening composition for: ${beat}. Establish subject, environment and initial pose.` : `Continue the exact final pose and framing of the preceding shot: ${prior}. Maintain continuity into: ${beat}.`,
      connectionPrompt: `${phase} this story beat through a concrete physical action: ${beat}. Advance naturally without random scene changes; specify movement and camera direction before rendering.`,
      landingPrompt: `End on a deliberate, stable final visual state for: ${beat}. Preserve pose, direction and location for the next shot.`,
    };
  });
  return assembleDraft(beats, durations, 'user');
}
