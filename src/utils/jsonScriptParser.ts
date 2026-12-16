import type {
  AspectRatioOption,
  CameraMovementOption,
  ContinuityBible,
  DirectorScene,
  RenderModelOption,
  SceneAsset,
  TransitionTypeOption,
} from '../types';
import { readSeam } from './continuityEngine';
import {
  ASPECT_RATIOS,
  CAMERA_MOVEMENTS,
  RENDER_MODELS,
  TRANSITION_TYPES,
} from './studioEngine';

export interface ParsedScriptResult {
  scenes: DirectorScene[];
  continuityBiblePatch?: Partial<ContinuityBible>;
  stats: {
    totalClips: number;
    withStart: number;
    withConnection: number;
    withLanding: number;
    withAudio: number;
    withHandoff: number;
  };
}

function normKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/**
 * Extracts a clean readable string from a value that might be a string,
 * array of strings, or nested object like { prompt: "...", description: "..." }.
 */
function extractTextValue(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    const parts = val
      .map((item) => extractTextValue(item))
      .filter(Boolean);
    return parts.join(' ');
  }
  if (isPlainObject(val)) {
    const preferred = [
      'prompt',
      'text',
      'description',
      'visual',
      'visualPrompt',
      'content',
      'direction',
      'instruction',
      'cue',
      'summary',
      'composition',
      'action',
      'motion',
      'lyrics',
      'lyric',
      'line',
      'notes',
      'details',
      'value',
    ];
    for (const key of preferred) {
      const found = findKeyInObject(val, [key]);
      if (found !== undefined) {
        const text = extractTextValue(found);
        if (text) return text;
      }
    }
    // Fallback: join all short string properties (skip urls/ids/filenames)
    const strings: string[] = [];
    for (const [k, v] of Object.entries(val)) {
      const nk = normKey(k);
      if (
        nk.includes('url') ||
        nk.includes('base64') ||
        nk.includes('image') ||
        nk.includes('file') ||
        nk === 'id' ||
        nk === 'source' ||
        nk === 'type' ||
        nk === 'status'
      ) {
        continue;
      }
      if (typeof v === 'string' && v.trim()) {
        strings.push(v.trim());
      }
    }
    return strings.join(' — ');
  }
  return '';
}

function findKeyInObject(
  obj: Record<string, unknown>,
  aliases: string[]
): unknown {
  const normalizedAliases = aliases.map(normKey);
  const entries = Object.entries(obj);
  for (const target of normalizedAliases) {
    for (const [k, v] of entries) {
      if (normKey(k) === target && v !== undefined && v !== null && v !== '') {
        return v;
      }
    }
  }
  return undefined;
}

function getStringField(
  obj: Record<string, unknown>,
  aliases: string[],
  nestedContainers: string[] = []
): string {
  const direct = findKeyInObject(obj, aliases);
  if (direct !== undefined) {
    const text = extractTextValue(direct);
    if (text) return text;
  }

  for (const containerKey of nestedContainers) {
    const container = findKeyInObject(obj, [containerKey]);
    if (isPlainObject(container)) {
      const nested = findKeyInObject(container, aliases);
      if (nested !== undefined) {
        const text = extractTextValue(nested);
        if (text) return text;
      }
    }
  }

  return '';
}

function parseNumberField(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const m = val.match(/(\d+(?:\.\d+)?)/);
    if (m) {
      const num = Number(m[1]);
      if (Number.isFinite(num) && num > 0) return num;
    }
  }
  return fallback;
}

function normalizeCameraMovement(raw: string): CameraMovementOption {
  if (!raw.trim()) return 'Slow Dolly Push-In';
  const low = raw.toLowerCase();
  const exact = CAMERA_MOVEMENTS.find((m) => m.toLowerCase() === low);
  if (exact) return exact;
  if (low.includes('handheld') || low.includes('shaky')) return 'Dynamic Handheld Push-In';
  if (low.includes('dolly') && (low.includes('in') || low.includes('push'))) return 'Slow Dolly Push-In';
  if (low.includes('zoom in')) return 'Slow Dolly Push-In';
  if (low.includes('pull') || low.includes('zoom out')) return 'Slow Pullback';
  if (low.includes('orbit') || low.includes('arc') || low.includes('360')) return 'Sweeping Orbital Move';
  if (low.includes('track') || low.includes('steadicam') || low.includes('follow')) return 'Steadicam Tracking';
  if (low.includes('crane') || low.includes('jib') || low.includes('tilt up')) return 'Crane / Jib Up';
  if (low.includes('whip')) return 'Whip Pan';
  if (low.includes('static') || low.includes('locked')) return 'Static Medium Shot';
  return raw.trim() as CameraMovementOption;
}

function normalizeTransitionType(raw: string): TransitionTypeOption {
  if (!raw.trim()) return 'Cross Dissolve';
  const low = raw.toLowerCase();
  const exact = TRANSITION_TYPES.find((t) => t.toLowerCase() === low);
  if (exact) return exact;
  if (low.includes('dissolve') || low.includes('crossfade')) return 'Cross Dissolve';
  if (low.includes('match')) return 'Match Cut';
  if (low.includes('whip')) return 'Whip Pan';
  if (low.includes('fade') || low.includes('black')) return 'Fade to Black';
  if (low.includes('zoom') || low.includes('blur')) return 'Zoom Blur';
  if (low.includes('hard') || low.includes('cut')) return 'Hard Cut';
  return raw.trim() as TransitionTypeOption;
}

function normalizeAspectRatio(raw: string): AspectRatioOption {
  const clean = raw.trim();
  if (clean.includes('9:16') || clean.toLowerCase().includes('portrait')) return '9:16';
  if (clean.includes('2.39') || clean.includes('2.35') || clean.toLowerCase().includes('anamorphic')) {
    return '2.39:1';
  }
  const exact = ASPECT_RATIOS.find((a) => a === clean);
  return exact || '16:9';
}

function normalizeRenderModel(raw: string): RenderModelOption {
  const low = raw.toLowerCase();
  const exact = RENDER_MODELS.find((m) => m.toLowerCase() === low);
  if (exact) return exact;
  if (low.includes('veo')) return 'Veo 3.1';
  if (low.includes('pro')) return 'Omni 1.2 Pro';
  if (low.includes('omni')) return 'Omni 1.2 Flash';
  return (raw.trim() || 'Omni 1.2 Flash') as RenderModelOption;
}

function extractAsset(raw: unknown): SceneAsset | null {
  if (typeof raw === 'string' && (raw.startsWith('http') || raw.startsWith('data:') || raw.startsWith('/'))) {
    const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(raw) || raw.startsWith('data:video/');
    return {
      url: raw,
      mimeType: isVideo ? 'video/mp4' : 'image/jpeg',
      kind: isVideo ? 'video' : 'image',
      name: raw.split('/').pop() || 'imported-asset',
    };
  }
  if (isPlainObject(raw)) {
    const url = typeof raw.url === 'string' ? raw.url : '';
    const base64 = typeof raw.base64 === 'string' ? raw.base64 : '';
    const mimeType = typeof raw.mimeType === 'string' ? raw.mimeType : 'image/png';
    const resolvedUrl =
      url || (base64 ? (base64.startsWith('data:') ? base64 : `data:${mimeType};base64,${base64}`) : '');
    if (resolvedUrl) {
      const isVideo =
        raw.kind === 'video' || raw.type === 'video' || mimeType.startsWith('video/');
      return {
        url: resolvedUrl,
        mimeType,
        kind: isVideo ? 'video' : 'image',
        name: typeof raw.name === 'string' ? raw.name : 'imported-asset',
      };
    }
  }
  return null;
}

/**
 * Recursively locates the primary array of scene/clip objects anywhere inside
 * an arbitrary JSON document (handles nested wrappers, acts/chapters, or keyed maps).
 */
function findSceneArray(root: unknown): Record<string, unknown>[] {
  if (Array.isArray(root)) {
    const objects = root.filter(isPlainObject);
    if (objects.length > 0) return objects;
  }

  if (!isPlainObject(root)) return [];

  const priorityKeys = [
    'scenes',
    'clips',
    'shots',
    'sequence',
    'renderQueue',
    'render_queue',
    'shotList',
    'shot_list',
    'storyboard',
    'timeline',
    'segments',
    'cuts',
    'production',
    'script',
    'items',
    'data',
    'beats',
    'frames',
    'videoClips',
    'video_clips',
    'manifest',
  ];

  // Breadth-first search over nested objects so top-level scene arrays win first
  const queue: Record<string, unknown>[] = [root];
  const visited = new Set<unknown>();
  let fallbackArray: Record<string, unknown>[] | null = null;

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);

    for (const key of priorityKeys) {
      const found = findKeyInObject(current, [key]);
      if (Array.isArray(found)) {
        const objs = found.filter(isPlainObject);
        if (objs.length > 0) {
          // Handle acts/sections array containing nested scenes/clips
          const flattened: Record<string, unknown>[] = [];
          for (const item of objs) {
            const inner = findKeyInObject(item, ['scenes', 'clips', 'shots']);
            if (Array.isArray(inner) && inner.some(isPlainObject)) {
              flattened.push(...inner.filter(isPlainObject));
            }
          }
          return flattened.length > 0 ? flattened : objs;
        }
      } else if (isPlainObject(found)) {
        queue.push(found);
      }
    }

    // Check any other array of objects on this level as fallback
    for (const [k, v] of Object.entries(current)) {
      if (Array.isArray(v)) {
        const objs = v.filter(isPlainObject);
        if (objs.length > 0 && (!fallbackArray || objs.length > fallbackArray.length)) {
          // Ignore obvious non-scene arrays like issues/tags
          if (!['issues', 'warnings', 'errors', 'tags', 'characters'].includes(normKey(k))) {
            fallbackArray = objs;
          }
        }
      } else if (isPlainObject(v)) {
        queue.push(v);
      }
    }
  }

  if (fallbackArray) return fallbackArray;

  // Check if root is a keyed dictionary of scenes: { "clip_01": { ... }, "clip_02": { ... } }
  const childObjects = Object.entries(root)
    .filter(([, v]) => isPlainObject(v))
    .map(([k, v]) => ({ __key: k, ...(v as Record<string, unknown>) }));
  const looksLikeSceneMap =
    childObjects.length >= 2 &&
    childObjects.some((c) =>
      Boolean(
        findKeyInObject(c, [
          'title',
          'prompt',
          'startPrompt',
          'connectionPrompt',
          'motionPrompt',
          'landingPrompt',
          'start',
          'sceneNumber',
          'description',
        ])
      )
    );
  if (looksLikeSceneMap) return childObjects;

  return [root];
}

function extractContinuityBiblePatch(
  root: unknown
): Partial<ContinuityBible> | undefined {
  if (!isPlainObject(root)) return undefined;

  const container =
    (findKeyInObject(root, [
      'continuityBible',
      'continuity_bible',
      'continuity',
      'bible',
      'project',
      'metadata',
      'meta',
      'globalSettings',
      'global_settings',
    ]) as Record<string, unknown> | undefined) || root;

  const target = isPlainObject(container) ? container : root;
  const mergedSource = { ...root, ...target };

  const projectTitle = getStringField(mergedSource, [
    'projectTitle',
    'project_title',
    'videoTitle',
    'video_title',
    'songTitle',
    'song_title',
    'trackTitle',
    'track_title',
    'projectName',
    'project_name',
  ]);
  const artistName = getStringField(mergedSource, [
    'artistName',
    'artist_name',
    'artist',
    'vocalist',
    'musician',
    'singer',
  ]);
  const bpmRaw = findKeyInObject(mergedSource, ['bpm', 'tempo', 'trackBpm', 'track_bpm']);
  const protagonistLock = getStringField(mergedSource, [
    'protagonistLock',
    'protagonist_lock',
    'protagonist',
    'characterLock',
    'character_lock',
    'character',
    'characterBible',
    'character_bible',
    'subjectLock',
    'subject_lock',
  ]);
  const wardrobeLock = getStringField(mergedSource, [
    'wardrobeLock',
    'wardrobe_lock',
    'wardrobe',
    'outfit',
    'costume',
    'wardrobeAndProps',
  ]);
  const lightingAndLens = getStringField(mergedSource, [
    'lightingAndLens',
    'lighting_and_lens',
    'lighting',
    'lens',
    'cinematography',
    'visualStyle',
    'visual_style',
    'cameraStyle',
    'look',
  ]);
  const colorPalette = getStringField(mergedSource, [
    'colorPalette',
    'color_palette',
    'palette',
    'colorGrade',
    'color_grade',
    'grade',
  ]);

  const patch: Partial<ContinuityBible> = {};
  if (projectTitle) patch.projectTitle = projectTitle;
  if (artistName) patch.artistName = artistName;
  if (bpmRaw !== undefined) patch.bpm = parseNumberField(bpmRaw, 92);
  if (protagonistLock) patch.protagonistLock = protagonistLock;
  if (wardrobeLock) patch.wardrobeLock = wardrobeLock;
  if (lightingAndLens) patch.lightingAndLens = lightingAndLens;
  if (colorPalette) patch.colorPalette = colorPalette;

  return Object.keys(patch).length > 0 ? patch : undefined;
}

export function normalizeSceneRecord(
  sc: Record<string, unknown>,
  index: number
): DirectorScene {
  const nestedStageContainers = [
    'stages',
    'prompts',
    'shotBridge',
    'shot_bridge',
    'bridge',
    'frames',
    'scenarios',
    'visuals',
    'content',
    'direction',
    'directions',
  ];

  // 1. Scenario A (Start)
  let startP = getStringField(
    sc,
    [
      'startPrompt',
      'start_prompt',
      'scenarioA',
      'scenario_a',
      'stageA',
      'stage_a',
      'aStart',
      'a_start',
      'frameA',
      'frame_a',
      'startFramePrompt',
      'start_frame_prompt',
      'openingPrompt',
      'opening_prompt',
      'openingFrame',
      'opening_frame',
      'openingComposition',
      'opening_composition',
      'firstFramePrompt',
      'first_frame_prompt',
      'firstFrameDescription',
      'first_frame_description',
      'startDescription',
      'start_description',
      'startMotion',
      'start_motion',
      'start',
      'opening',
      'a',
    ],
    nestedStageContainers
  );

  // 2. Stage B (Connection / Motion Bridge)
  let connP = getStringField(
    sc,
    [
      'connectionPrompt',
      'connection_prompt',
      'scenarioB',
      'scenario_b',
      'stageB',
      'stage_b',
      'bConnection',
      'b_connection',
      'motionPrompt',
      'motion_prompt',
      'bridgePrompt',
      'bridge_prompt',
      'kineticBridge',
      'kinetic_bridge',
      'motionBridge',
      'motion_bridge',
      'connection',
      'bridge',
      'inBetween',
      'in_between',
      'inBetweenPrompt',
      'in_between_prompt',
      'middleMotion',
      'middle_motion',
      'middlePrompt',
      'middle_prompt',
      'middle',
      'motion',
      'motionDescription',
      'motion_description',
      'actionPrompt',
      'action_prompt',
      'action',
      'movement',
      'videoPrompt',
      'video_prompt',
      'clipPrompt',
      'clip_prompt',
      'visualPrompt',
      'visual_prompt',
      'visualDescription',
      'visual_description',
      'sceneDescription',
      'scene_description',
      'b',
    ],
    nestedStageContainers
  );

  // 3. Scenario C (Landing)
  let landingP = getStringField(
    sc,
    [
      'landingPrompt',
      'landing_prompt',
      'scenarioC',
      'scenario_c',
      'stageC',
      'stage_c',
      'cLanding',
      'c_landing',
      'frameC',
      'frame_c',
      'landingFramePrompt',
      'landing_frame_prompt',
      'endingPrompt',
      'ending_prompt',
      'endPrompt',
      'end_prompt',
      'endingFrame',
      'ending_frame',
      'endingComposition',
      'ending_composition',
      'lastFramePrompt',
      'last_frame_prompt',
      'lastFrameDescription',
      'last_frame_description',
      'destinationPrompt',
      'destination_prompt',
      'destinationFrame',
      'destination_frame',
      'destination',
      'targetPrompt',
      'target_prompt',
      'landingDescription',
      'landing_description',
      'landingMotion',
      'landing_motion',
      'landing',
      'ending',
      'end',
      'c',
    ],
    nestedStageContainers
  );

  // Fallback: parse combined `prompt`, `compiledPrompt`, `compiledRenderPrompt`, or `description`
  const combinedPrompt = getStringField(sc, [
    'prompt',
    'compiledPrompt',
    'compiled_prompt',
    'compiledRenderPrompt',
    'compiled_render_prompt',
    'fullPrompt',
    'full_prompt',
    'description',
    'visual',
    'text',
  ]);

  if (combinedPrompt && (!startP || !connP || !landingP)) {
    const startMatch = combinedPrompt.match(
      /(?:Opening frame\s*\[?A\]?|A\s*[·•:\-]\s*START|Scenario A|Start)\s*[:\-]\s*([\s\S]*?)(?=(?:Motion bridge\s*\[?B\]?|B\s*[·•:\-]\s*CONNECTION|Connection|In-between|Middle|Motion|Destination frame\s*\[?C\]?|C\s*[·•:\-]\s*LANDING|Landing|Ending frame)\s*[:\-]|$)/i
    );
    const connMatch = combinedPrompt.match(
      /(?:Motion bridge\s*\[?B\]?|B\s*[·•:\-]\s*CONNECTION|Connection|In-between|Middle|Motion|Bridge)\s*[:\-]\s*([\s\S]*?)(?=(?:Destination frame\s*\[?C\]?|C\s*[·•:\-]\s*LANDING|Landing|Ending frame|Active vocal|Instrumental|Exit vector)\s*[:\-]|$)/i
    );
    const landingMatch = combinedPrompt.match(
      /(?:Destination frame\s*\[?C\]?|C\s*[·•:\-]\s*LANDING|Scenario C|Landing|Ending frame)\s*[:\-]\s*([\s\S]*?)(?=(?:Exit vector|Continuity lock)\s*[:\-]|$)/i
    );

    if (startMatch?.[1]?.trim()) startP = startP || startMatch[1].trim();
    if (connMatch?.[1]?.trim()) connP = connP || connMatch[1].trim();
    if (landingMatch?.[1]?.trim()) landingP = landingP || landingMatch[1].trim();
    if (!startP && !connP && !landingP) {
      connP = combinedPrompt;
    }
  }

  // Transition & Inter-Clip Handoff
  const transRaw = findKeyInObject(sc, [
    'transition',
    'handoff',
    'interClipHandoff',
    'inter_clip_handoff',
    'transitionToNext',
    'transition_to_next',
    'cut',
  ]);
  const transObj = isPlainObject(transRaw) ? transRaw : null;

  const transTypeRaw =
    (transObj
      ? getStringField(transObj, ['type', 'transitionType', 'style', 'kind', 'name'])
      : typeof transRaw === 'string'
      ? transRaw
      : '') ||
    getStringField(sc, ['transitionType', 'transition_type', 'cutType', 'cut_type']);

  const outgoingDir =
    (transObj
      ? getStringField(transObj, [
          'outgoingDirection',
          'outgoing_direction',
          'outgoing',
          'exit',
          'exitVector',
          'exit_vector',
          'exitCue',
          'exit_cue',
          'out',
        ])
      : '') ||
    getStringField(sc, [
      'outgoingDirection',
      'outgoing_direction',
      'outgoingExitCue',
      'outgoing_exit_cue',
      'outgoingVector',
      'outgoing_vector',
      'exitVector',
      'exit_vector',
      'exitDirection',
      'exit_direction',
      'outgoing',
    ]);

  const incomingDir =
    (transObj
      ? getStringField(transObj, [
          'incomingDirection',
          'incoming_direction',
          'incoming',
          'entry',
          'entryVector',
          'entry_vector',
          'entryCue',
          'entry_cue',
          'in',
        ])
      : '') ||
    getStringField(sc, [
      'incomingDirection',
      'incoming_direction',
      'incomingEntryCue',
      'incoming_entry_cue',
      'incomingVector',
      'incoming_vector',
      'entryVector',
      'entry_vector',
      'entryDirection',
      'entry_direction',
      'incoming',
    ]);

  // Audio & Vocal Lip-Sync
  const audioCue = getStringField(
    sc,
    [
      'audioCue',
      'audio_cue',
      'vocalCue',
      'vocal_cue',
      'lyrics',
      'lyric',
      'lyricLine',
      'lyric_line',
      'vocals',
      'vocal',
      'audio',
      'sound',
      'soundCue',
      'sound_cue',
      'sfx',
      'musicCue',
      'music_cue',
      'voiceover',
      'dialogue',
      'singingLine',
      'singing_line',
    ],
    ['audio', 'sound', 'vocal', 'technical', 'tech', 'config']
  );

  const lipSyncRaw =
    findKeyInObject(sc, [
      'lipSync',
      'lip_sync',
      'vocalLipSync',
      'vocal_lip_sync',
      'singing',
      'isSinging',
      'is_singing',
      'hasVocals',
      'has_vocals',
      'vocalPerformance',
      'vocal_performance',
    ]) ??
    (isPlainObject(sc.audio)
      ? findKeyInObject(sc.audio, ['lipSync', 'lip_sync', 'singing'])
      : undefined);

  let lipSync = false;
  if (typeof lipSyncRaw === 'boolean') {
    lipSync = lipSyncRaw;
  } else if (typeof lipSyncRaw === 'string') {
    lipSync = /^(true|yes|on|1|active|vocal|singing)/i.test(lipSyncRaw.trim());
  } else if (audioCue) {
    lipSync = /["“”']/.test(audioCue);
  }

  // Technical config
  const techContainers = ['technical', 'tech', 'config', 'settings', 'specs', 'camera'];
  const cameraRaw = getStringField(
    sc,
    [
      'cameraMovement',
      'camera_movement',
      'cameraMove',
      'camera_move',
      'cameraMotion',
      'camera_motion',
      'camera',
      'shotType',
      'shot_type',
    ],
    techContainers
  );

  const durationRaw =
    findKeyInObject(sc, [
      'durationSeconds',
      'duration_seconds',
      'duration',
      'lengthSeconds',
      'length_seconds',
      'length',
      'seconds',
    ]) ??
    (isPlainObject(sc.technical)
      ? findKeyInObject(sc.technical, ['durationSeconds', 'duration'])
      : undefined);

  const aspectRaw = getStringField(
    sc,
    ['aspectRatio', 'aspect_ratio', 'aspect', 'framing', 'ratio'],
    techContainers
  );

  const modelRaw = getStringField(
    sc,
    [
      'renderModel',
      'render_model',
      'renderModelDisplayName',
      'modelDisplayName',
      'model',
      'engine',
    ],
    techContainers
  );

  const sceneNumRaw = findKeyInObject(sc, [
    'sceneNumber',
    'scene_number',
    'clipNumber',
    'clip_number',
    'shotNumber',
    'shot_number',
    'clip',
    'number',
    'index',
    'order',
  ]);
  const sceneNumber = Math.max(1, Math.round(parseNumberField(sceneNumRaw, index + 1)));

  const title =
    getStringField(sc, [
      'title',
      'sceneTitle',
      'scene_title',
      'clipTitle',
      'clip_title',
      'shotTitle',
      'shot_title',
      'name',
      'heading',
      'label',
      'section',
    ]) ||
    (typeof sc.__key === 'string' ? sc.__key : '') ||
    `Scene ${sceneNumber}`;

  const startAsset = extractAsset(
    findKeyInObject(sc, ['startAsset', 'start_asset', 'firstFrame', 'first_frame', 'keyframe', 'startImage', 'start_image'])
  );
  const landingAsset = extractAsset(
    findKeyInObject(sc, ['landingAsset', 'landing_asset', 'lastFrame', 'last_frame', 'endFrame', 'end_frame', 'landingImage', 'landing_image'])
  );
  const previewVideo = extractAsset(
    findKeyInObject(sc, ['previewVideo', 'preview_video', 'renderedVideo', 'rendered_video', 'video', 'videoUrl', 'video_url'])
  );

  return {
    id:
      getStringField(sc, ['id', 'sceneId', 'scene_id', 'clipId', 'clip_id']) ||
      `scene-${Date.now()}-${index + 1}`,
    sceneNumber,
    title,
    setting: getStringField(sc, ['setting', 'intExt', 'int_ext']) || 'EXT',
    location: getStringField(sc, ['location', 'place', 'set', 'environment']) || 'Location Unspecified',
    timeOfDay: getStringField(sc, ['timeOfDay', 'time_of_day', 'time', 'lightingTime']) || 'NIGHT',
    startAsset,
    landingAsset,
    previewVideo,
    startPrompt: startP,
    connectionPrompt: connP,
    landingPrompt: landingP,
    startPromptSource: startP ? 'manifest' : undefined,
    connectionPromptSource: connP ? 'manifest' : undefined,
    landingPromptSource: landingP ? 'manifest' : undefined,
    startFrameFilename:
      getStringField(sc, [
        'startFrameFilename',
        'start_frame_filename',
        'startFrameAsset',
        'start_frame_asset',
        'firstFrameFilename',
        'startImage',
      ]) || undefined,
    landingFrameFilename:
      getStringField(sc, [
        'landingFrameFilename',
        'landing_frame_filename',
        'landingFrameAsset',
        'landing_frame_asset',
        'endFrameFilename',
        'lastFrameFilename',
        'landingImage',
      ]) || undefined,
    cameraMovement: normalizeCameraMovement(cameraRaw),
    durationSeconds: parseNumberField(durationRaw, 5),
    aspectRatio: normalizeAspectRatio(aspectRaw),
    renderModel: normalizeRenderModel(modelRaw),
    audioCue,
    lipSync,
    transition: {
      type: normalizeTransitionType(transTypeRaw),
      outgoingDirection: outgoingDir,
      incomingDirection: incomingDir,
      seam: readSeam(isPlainObject(sc.transition) ? sc.transition.seam : undefined),
    },
    approved: Boolean(findKeyInObject(sc, ['approved', 'isApproved', 'locked'])),
    status: previewVideo ? 'rendered' : startP || connP ? 'ready' : 'idle',
  };
}

export function computeParseStats(scenes: DirectorScene[]): ParsedScriptResult['stats'] {
  return {
    totalClips: scenes.length,
    withStart: scenes.filter((s) => Boolean(s.startPrompt.trim())).length,
    withConnection: scenes.filter((s) => Boolean(s.connectionPrompt.trim())).length,
    withLanding: scenes.filter((s) => Boolean(s.landingPrompt.trim())).length,
    withAudio: scenes.filter((s) => Boolean(s.audioCue.trim())).length,
    withHandoff: scenes.filter(
      (s) =>
        Boolean(s.transition.outgoingDirection.trim()) ||
        Boolean(s.transition.incomingDirection.trim())
    ).length,
  };
}

export function parseJsonScript(rawJson: string): ParsedScriptResult {
  // Strip accidental markdown ```json fences or UTF-8 BOM
  const cleaned = rawJson
    .replace(/^\uFEFF/, '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed: unknown = JSON.parse(cleaned);
  const rawRecords = findSceneArray(parsed);

  if (rawRecords.length === 0) {
    throw new Error(
      'Could not find any clip or scene objects inside this JSON file.'
    );
  }

  const scenes = rawRecords.map((rec, idx) => normalizeSceneRecord(rec, idx));
  const continuityBiblePatch = extractContinuityBiblePatch(parsed);

  return {
    scenes,
    continuityBiblePatch,
    stats: computeParseStats(scenes),
  };
}

