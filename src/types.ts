export type AspectRatioOption = '16:9' | '9:16' | '2.39:1';

export type CameraMovementOption =
  | 'Slow Dolly Push-In'
  | 'Dynamic Handheld Push-In'
  | 'Steadicam Tracking'
  | 'Sweeping Orbital Move'
  | 'Slow Pullback'
  | 'Static Medium Shot'
  | 'Crane / Jib Up'
  | 'Whip Pan';

export type TransitionTypeOption =
  | 'Continuous'
  | 'Cross Dissolve'
  | 'Match Cut'
  | 'Whip Pan'
  | 'Hard Cut'
  | 'Fade to Black'
  | 'Zoom Blur';

export type RenderModelOption = 'Omni 1.2 Flash' | 'Omni 1.2 Pro' | 'Veo 3.1';

export type PromptSource = 'manifest' | 'visual_analysis' | 'ai_suggested' | 'user';

export type StudioTab = 'console' | 'continuity' | 'approval' | 'render' | 'timeline';

export type MonitorMode = 'A' | 'Preview' | 'C';

export interface SceneAsset {
  url: string;
  mimeType: string;
  kind: 'image' | 'video';
  name: string;
  isBlockingSlate?: boolean;
}

export interface SeamPlan {
  toSceneId: string;
  sourceFingerprint: string;
  mode: 'continuous' | 'editorial';
  promptA: string;
  promptB: string;
  promptC: string;
  durationSeconds: number;
  source: 'local_draft' | 'ai_suggested' | 'user';
}

export interface SceneTransition {
  type: TransitionTypeOption;
  outgoingDirection: string;
  incomingDirection: string;
  seam?: SeamPlan;
}

export interface DirectorScene {
  id: string;
  sceneNumber: number;
  title: string;
  setting: string;
  location: string;
  timeOfDay: string;
  startAsset: SceneAsset | null;
  landingAsset: SceneAsset | null;
  previewVideo: SceneAsset | null;
  startPrompt: string;
  connectionPrompt: string;
  landingPrompt: string;
  startPromptSource?: PromptSource;
  connectionPromptSource?: PromptSource;
  landingPromptSource?: PromptSource;
  startFrameFilename?: string;
  landingFrameFilename?: string;
  cameraMovement: CameraMovementOption;
  durationSeconds: number;
  aspectRatio: AspectRatioOption;
  renderModel: RenderModelOption;
  audioCue: string;
  lipSync: boolean;
  transition: SceneTransition;
  approved: boolean;
  status: 'idle' | 'ready' | 'rendered';
}

export interface ContinuityBible {
  projectTitle: string;
  artistName: string;
  bpm: number;
  protagonistLock: string;
  wardrobeLock: string;
  lightingAndLens: string;
  colorPalette: string;
}

export interface ContinuityAuditIssue {
  sceneId: string;
  sceneNumber: number;
  category: string;
  severity: 'high' | 'medium' | 'low' | string;
  message: string;
  recommendation: string;
}

export interface ContinuityAuditReport {
  summary: string;
  issues: ContinuityAuditIssue[];
  auditedAt: string;
}

export interface BlockingSlateSpec {
  lensFraming: string;
  subjectPosition: string;
  lightingDirection: string;
  keyColorHex: string;
  ambientColorHex: string;
  blockingNotes: string[];
  refinedPrompt?: string;
}

