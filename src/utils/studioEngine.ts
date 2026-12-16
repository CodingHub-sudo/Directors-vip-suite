import type {
  AspectRatioOption,
  BlockingSlateSpec,
  CameraMovementOption,
  ContinuityBible,
  DirectorScene,
  TransitionTypeOption,
} from '../types';

export const CAMERA_MOVEMENTS: CameraMovementOption[] = [
  'Slow Dolly Push-In',
  'Dynamic Handheld Push-In',
  'Steadicam Tracking',
  'Sweeping Orbital Move',
  'Slow Pullback',
  'Static Medium Shot',
  'Crane / Jib Up',
  'Whip Pan',
];

export const TRANSITION_TYPES: TransitionTypeOption[] = [
  'Continuous',
  'Cross Dissolve',
  'Match Cut',
  'Whip Pan',
  'Hard Cut',
  'Fade to Black',
  'Zoom Blur',
];

export const ASPECT_RATIOS: AspectRatioOption[] = ['16:9', '9:16', '2.39:1'];

export const RENDER_MODELS = ['Omni 1.2 Flash', 'Omni 1.2 Pro', 'Veo 3.1'] as const;

export const DURATION_OPTIONS = [3, 5, 6, 8, 10] as const;

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const whole = Math.floor(safe);
  const frames = Math.floor((safe - whole) * 24);
  const mins = String(Math.floor(whole / 60)).padStart(2, '0');
  const secs = String(whole % 60).padStart(2, '0');
  const ff = String(frames).padStart(2, '0');
  return `${mins}:${secs}:${ff}`;
}

export function formatShortTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? Math.floor(seconds) : 0);
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function buildRenderPrompt(scene: DirectorScene, bible?: ContinuityBible): string {
  const trimmedAudio = (scene.audioCue || '').trim();
  const audioDirective = scene.lipSync
    ? trimmedAudio
      ? `Active vocal lip-sync performance synced to beat (${trimmedAudio}).`
      : 'Active vocal lip-sync performance synced directly to lead vocal track.'
    : trimmedAudio
    ? `Instrumental performance (mouth closed/natural, no singing). Audio cue: ${trimmedAudio}.`
    : 'Instrumental shot (natural expression, no vocal lip movement).';

  const bridgeLine = [scene.cameraMovement, scene.connectionPrompt.trim()]
    .filter(Boolean)
    .join(': ');

  const continuityLock = bible
    ? [
        bible.protagonistLock && `Identity: ${bible.protagonistLock}`,
        bible.wardrobeLock && `Wardrobe: ${bible.wardrobeLock}`,
        bible.lightingAndLens && `Lighting/lens: ${bible.lightingAndLens}`,
        bible.colorPalette && `Palette: ${bible.colorPalette}`,
      ].filter(Boolean).join('; ')
    : '';

  return [
    scene.startPrompt.trim() && `Opening frame [A]: ${scene.startPrompt.trim()}`,
    bridgeLine && `Motion bridge [B]: ${bridgeLine}`,
    audioDirective,
    scene.landingPrompt.trim() && `Destination frame [C]: ${scene.landingPrompt.trim()}`,
    scene.transition.outgoingDirection.trim() &&
      `Exit vector: ${scene.transition.outgoingDirection.trim()}.`,
    continuityLock && `Continuity lock (preserve unless explicitly directed otherwise): ${continuityLock}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

export function detectLocalClipWarnings(scene: DirectorScene): string[] {
  const warnings: string[] = [];
  const conn = scene.connectionPrompt.toLowerCase();
  if (/\b(cut to|hard cut|transition to|fade to|scene changes|next shot)\b/i.test(conn)) {
    warnings.push('B · CONNECTION contains editorial meta-text ("cut to" / "transition to"). Replace with pure physical motion.');
  }
  const hasQuotedLyrics = /["“”']/.test(scene.audioCue);
  if (hasQuotedLyrics && !scene.lipSync) {
    warnings.push('Audio cue contains quoted lyrics while Vocal Lip-Sync is turned off.');
  }
  if (scene.lipSync && !scene.audioCue.trim()) {
    warnings.push('Vocal Lip-Sync is active without a lyric or vocal audio cue.');
  }
  if (!scene.transition.outgoingDirection.trim()) {
    warnings.push('Missing outgoing exit vector for inter-clip handoff.');
  }
  return warnings;
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

/**
 * Renders a crisp, aspect-accurate optical cinematographer's blocking slate PNG
 * using Gemini-synthesized lighting colors, framing specs, and subject vectors.
 */
export function renderBlockingSlatePng(
  scene: DirectorScene,
  slot: 'start' | 'landing',
  spec: BlockingSlateSpec
): string {
  const aspect = scene.aspectRatio || '16:9';
  const width = aspect === '9:16' ? 720 : aspect === '2.39:1' ? 1280 : 1280;
  const height = aspect === '9:16' ? 1280 : aspect === '2.39:1' ? 536 : 720;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const keyHex = /^#[0-9a-fA-F]{6}$/.test(spec.keyColorHex)
    ? spec.keyColorHex
    : slot === 'start'
    ? '#f59e0b'
    : '#10b981';
  const ambHex = /^#[0-9a-fA-F]{6}$/.test(spec.ambientColorHex)
    ? spec.ambientColorHex
    : '#1e3a5f';

  // Deep cinema matte background
  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, width, height);

  // Ambient key light gradient based on lightingDirection
  const lightX =
    spec.lightingDirection.includes('left')
      ? width * 0.2
      : spec.lightingDirection.includes('right')
      ? width * 0.82
      : width * 0.5;
  const lightY = spec.lightingDirection.includes('overhead') ? height * 0.14 : height * 0.34;

  const keyGrad = ctx.createRadialGradient(lightX, lightY, 20, lightX, lightY, width * 0.65);
  keyGrad.addColorStop(0, `${keyHex}55`);
  keyGrad.addColorStop(0.48, `${ambHex}44`);
  keyGrad.addColorStop(1, 'rgba(5, 8, 14, 0.96)');
  ctx.fillStyle = keyGrad;
  ctx.fillRect(0, 0, width, height);

  // Rule of thirds optical viewfinder grid
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.12)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo((width / 3) * i, 0);
    ctx.lineTo((width / 3) * i, height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, (height / 3) * i);
    ctx.lineTo(width, (height / 3) * i);
    ctx.stroke();
  }

  // Safe frame border
  const pad = Math.round(Math.min(width, height) * 0.055);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.24)';
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
  ctx.setLineDash([]);

  // Subject focal reticle
  const subjX =
    spec.subjectPosition.includes('left')
      ? width * 0.33
      : spec.subjectPosition.includes('right')
      ? width * 0.67
      : width * 0.5;
  const subjY = height * 0.48;
  const radius = Math.min(width, height) * 0.14;

  ctx.strokeStyle = slot === 'start' ? '#f59e0b' : '#10b981';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(subjX, subjY, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshair ticks inside subject zone
  ctx.beginPath();
  ctx.moveTo(subjX - 16, subjY);
  ctx.lineTo(subjX + 16, subjY);
  ctx.moveTo(subjX, subjY - 16);
  ctx.lineTo(subjX, subjY + 16);
  ctx.stroke();

  // Stage label top-left
  ctx.fillStyle = slot === 'start' ? '#f59e0b' : '#10b981';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  const stageTag = slot === 'start' ? 'A · START BLOCKING SLATE' : 'C · LANDING BLOCKING SLATE';
  ctx.fillText(stageTag, pad + 18, pad + 38);

  // Clip number & title
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `CLIP ${String(scene.sceneNumber).padStart(2, '0')} — ${scene.title}`,
    pad + 18,
    pad + 78
  );

  // Lens & technical readout top-right
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  const techText = `${aspect} · ${spec.lensFraming}`;
  const techMetrics = ctx.measureText(techText);
  ctx.fillText(techText, width - pad - 18 - techMetrics.width, pad + 38);

  // Blocking notes bottom-left
  const notes = (spec.blockingNotes || []).slice(0, 3);
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  let noteY = height - pad - 24 - (notes.length - 1) * 28;
  for (const note of notes) {
    ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
    ctx.fillText(`• ${note}`, pad + 18, noteY);
    noteY += 28;
  }

  // Lighting vector bottom-right
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  const lightLabel = `KEY: ${spec.lightingDirection.toUpperCase()} · ${scene.cameraMovement.toUpperCase()}`;
  const lightW = ctx.measureText(lightLabel).width;
  ctx.fillText(lightLabel, width - pad - 18 - lightW, height - pad - 24);

  return canvas.toDataURL('image/png');
}

