import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AspectRatioOption,
  CameraMovementOption,
  ContinuityBible,
  DirectorScene,
  MonitorMode,
  PromptSource,
  RenderModelOption,
  TransitionTypeOption,
} from '../types';
import {
  ASPECT_RATIOS,
  CAMERA_MOVEMENTS,
  DURATION_OPTIONS,
  RENDER_MODELS,
  TRANSITION_TYPES,
  buildRenderPrompt,
  detectLocalClipWarnings,
} from '../utils/studioEngine';
import { OpticalMonitor } from './OpticalMonitor';

interface DirectorConsoleProps {
  scenes: DirectorScene[];
  activeSceneId: string;
  continuityBible: ContinuityBible;
  busySlot: string | null;
  onSelectScene: (id: string) => void;
  onOpenContinuity: () => void;
  onUpdateScene: (id: string, patch: Partial<DirectorScene>) => void;
  onUpdateTransition: (id: string, patch: Partial<DirectorScene['transition']>) => void;
  onSwapAC: (id: string) => void;
  onDeleteScene: (id: string) => void;
  onUploadFrameAsset: (id: string, slot: 'start' | 'landing', file: File) => void;
  onClearFrameAsset: (id: string, slot: 'start' | 'landing') => void;
  onUploadPreviewVideo: (id: string, file: File) => void;
  onClearPreviewVideo: (id: string) => void;
  onGenerateBlockingSlate: (id: string, slot: 'start' | 'landing') => void;
}

function formatSourceLabel(source?: PromptSource): string {
  switch (source) {
    case 'manifest':
      return 'Manifest';
    case 'visual_analysis':
      return 'Visual Analysis';
    case 'ai_suggested':
      return 'AI Directed';
    case 'user':
      return 'Director Edit';
    default:
      return '';
  }
}

export const DirectorConsole: React.FC<DirectorConsoleProps> = ({
  scenes,
  activeSceneId,
  continuityBible,
  busySlot,
  onSelectScene,
  onOpenContinuity,
  onUpdateScene,
  onUpdateTransition,
  onSwapAC,
  onDeleteScene,
  onUploadFrameAsset,
  onClearFrameAsset,
  onUploadPreviewVideo,
  onClearPreviewVideo,
  onGenerateBlockingSlate,
}) => {
  const [monitorMode, setMonitorMode] = useState<MonitorMode>('Preview');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [dragSlot, setDragSlot] = useState<'start' | 'landing' | null>(null);

  const startInputRef = useRef<HTMLInputElement | null>(null);
  const landingInputRef = useRef<HTMLInputElement | null>(null);

  const activeIdx = Math.max(
    0,
    scenes.findIndex((s) => s.id === activeSceneId)
  );
  const scene = scenes[activeIdx];
  const nextScene = scenes[activeIdx + 1];

  if (!scene) {
    return null;
  }

  const compiledPrompt = buildRenderPrompt(scene, continuityBible);
  const localWarnings = detectLocalClipWarnings(scene);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(compiledPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDropFile = (
    e: React.DragEvent,
    slot: 'start' | 'landing'
  ) => {
    e.preventDefault();
    setDragSlot(null);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type.startsWith('image/') || file.type.startsWith('video/'))) {
      onUploadFrameAsset(scene.id, slot, file);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Main 45% / 55% Hardware Console Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN (5 of 12 cols ~42-45%): MONITOR + TECH CONFIG + HANDOFF */}
        <section className="lg:col-span-5 flex flex-col gap-3.5 min-w-0">
          <OpticalMonitor
            scene={scene}
            mode={monitorMode}
            onModeChange={setMonitorMode}
            onUploadPreviewVideo={(file) => onUploadPreviewVideo(scene.id, file)}
            onClearPreviewVideo={() => onClearPreviewVideo(scene.id)}
          />

          {/* Shot Technical Configuration — Forged Carbon Tray */}
          <div className="dcs-carbon-card flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-slate-100">
                Shot Technical Configuration
              </h2>
              <span className="font-studio-mono text-[11px] text-slate-400">
                {scene.setting} · {scene.timeOfDay}
              </span>
            </div>

            <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">
              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-slate-400">Camera Movement</span>
                <select
                  className="dcs-select"
                  value={scene.cameraMovement}
                  onChange={(e) =>
                    onUpdateScene(scene.id, {
                      cameraMovement: e.target.value as CameraMovementOption,
                    })
                  }
                >
                  {!CAMERA_MOVEMENTS.includes(scene.cameraMovement) && (
                    <option value={scene.cameraMovement}>{scene.cameraMovement}</option>
                  )}
                  {CAMERA_MOVEMENTS.map((move) => (
                    <option key={move} value={move}>
                      {move}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-slate-400">Duration</span>
                <select
                  className="dcs-select font-studio-mono"
                  value={scene.durationSeconds}
                  onChange={(e) =>
                    onUpdateScene(scene.id, {
                      durationSeconds: Number(e.target.value),
                    })
                  }
                >
                  {!(DURATION_OPTIONS as readonly number[]).includes(scene.durationSeconds) && (
                    <option value={scene.durationSeconds}>{scene.durationSeconds}s</option>
                  )}
                  {DURATION_OPTIONS.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}s
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-slate-400">Aspect Ratio</span>
                <select
                  className="dcs-select font-studio-mono"
                  value={scene.aspectRatio}
                  onChange={(e) =>
                    onUpdateScene(scene.id, {
                      aspectRatio: e.target.value as AspectRatioOption,
                    })
                  }
                >
                  {ASPECT_RATIOS.map((ratio) => (
                    <option key={ratio} value={ratio}>
                      {ratio}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-slate-400">Render Model</span>
                <select
                  className="dcs-select"
                  value={scene.renderModel}
                  onChange={(e) =>
                    onUpdateScene(scene.id, {
                      renderModel: e.target.value as RenderModelOption,
                    })
                  }
                >
                  {!(RENDER_MODELS as readonly string[]).includes(scene.renderModel) && (
                    <option value={scene.renderModel}>{scene.renderModel}</option>
                  )}
                  {RENDER_MODELS.map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Audio Cue & Explicit Vocal Lip-Sync Hardware Switch */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end pt-1 border-t border-white/5">
              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-slate-400">Audio / Vocal Cue</span>
                <input
                  type="text"
                  className="dcs-input"
                  placeholder='e.g., Rising strings OR "Her heart still calls his name..."'
                  value={scene.audioCue}
                  onChange={(e) =>
                    onUpdateScene(scene.id, { audioCue: e.target.value })
                  }
                />
              </label>

              <button
                type="button"
                role="switch"
                aria-checked={scene.lipSync}
                onClick={() => onUpdateScene(scene.id, { lipSync: !scene.lipSync })}
                className={`dcs-btn h-[32px] px-3 ${
                  scene.lipSync ? 'dcs-btn-amber' : ''
                }`}
              >
                {scene.lipSync ? <Mic size={14} /> : <MicOff size={14} />}
                <span>{scene.lipSync ? 'Vocal Lip-Sync On' : 'Instrumental Only'}</span>
              </button>
            </div>
          </div>

          {/* Inter-Clip Handoff Engine — Forged Carbon Tray */}
          <div className="dcs-carbon-card flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-slate-100">
                {nextScene
                  ? `Transition to Clip #${String(nextScene.sceneNumber).padStart(2, '0')} · ${nextScene.title}`
                  : 'Outgoing Final Resolution'}
              </h2>
              {nextScene && <button type="button" onClick={onOpenContinuity} className="dcs-btn dcs-btn-sm">Edit A | C seam</button>}
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-slate-400">Type</span>
                <select
                  className="dcs-select"
                  value={scene.transition.type}
                  onChange={(e) =>
                    onUpdateTransition(scene.id, {
                      type: e.target.value as TransitionTypeOption,
                    })
                  }
                >
                  {!TRANSITION_TYPES.includes(scene.transition.type) && (
                    <option value={scene.transition.type}>{scene.transition.type}</option>
                  )}
                  {TRANSITION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-slate-400">Outgoing Direction</span>
                <input
                  type="text"
                  className="dcs-input"
                  placeholder="Describe the outgoing direction"
                  value={scene.transition.outgoingDirection}
                  onChange={(e) =>
                    onUpdateTransition(scene.id, {
                      outgoingDirection: e.target.value,
                    })
                  }
                />
              </label>

              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-slate-400">Incoming Direction</span>
                <input
                  type="text"
                  className="dcs-input"
                  placeholder="Entry vector for next clip"
                  value={scene.transition.incomingDirection}
                  onChange={(e) =>
                    onUpdateTransition(scene.id, {
                      incomingDirection: e.target.value,
                    })
                  }
                />
              </label>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN (7 of 12 cols ~55-58%): CLIP NAV + A • B • C SHOT-BRIDGE STACK */}
        <section className="lg:col-span-7 flex flex-col gap-3.5 min-w-0">
          {/* Titanium Clip Navigator Bar */}
          <div className="titanium-grain rounded-[8px] px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 flex-1 min-w-[260px]">
              <button
                type="button"
                className="dcs-btn dcs-btn-sm dcs-btn-icon"
                aria-label="Previous clip"
                disabled={activeIdx <= 0}
                onClick={() => onSelectScene(scenes[activeIdx - 1].id)}
              >
                <ChevronLeft size={15} />
              </button>

              <select
                aria-label="Select clip"
                className="dcs-select font-studio-mono max-w-[195px]"
                value={scene.id}
                onChange={(e) => onSelectScene(e.target.value)}
              >
                {scenes.map((item) => (
                  <option key={item.id} value={item.id}>
                    CLIP {String(item.sceneNumber).padStart(2, '0')} · {item.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="dcs-btn dcs-btn-sm dcs-btn-icon"
                aria-label="Next clip"
                disabled={activeIdx >= scenes.length - 1}
                onClick={() => onSelectScene(scenes[activeIdx + 1].id)}
              >
                <ChevronRight size={15} />
              </button>

              <input
                type="text"
                aria-label="Clip title"
                className="dcs-input flex-1 min-w-[120px] font-medium"
                value={scene.title}
                onChange={(e) =>
                  onUpdateScene(scene.id, { title: e.target.value })
                }
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                className="dcs-btn dcs-btn-sm"
                onClick={() => onSwapAC(scene.id)}
                title="Swap Scenario A and Scenario C frames and prompts"
              >
                <ArrowLeftRight size={13} />
                <span>Swap A ⇄ C</span>
              </button>

              <button
                type="button"
                className={`dcs-btn dcs-btn-sm ${
                  scene.approved ? 'dcs-btn-approved' : ''
                }`}
                onClick={() =>
                  onUpdateScene(scene.id, { approved: !scene.approved })
                }
              >
                <Check size={13} />
                <span>{scene.approved ? 'Shot Plan Approved' : 'Approve Shot Plan'}</span>
              </button>

              {scenes.length > 1 && (
                <button
                  type="button"
                  className="dcs-btn dcs-btn-sm dcs-btn-icon text-rose-300"
                  aria-label="Delete clip"
                  title="Delete clip"
                  onClick={() => onDeleteScene(scene.id)}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </div>

          {/* Live Director Warning Strip (Only if local rule violation detected) */}
          {localWarnings.length > 0 && (
            <div className="rounded-[6px] border border-amber-500/35 bg-amber-950/25 px-3 py-2 flex items-start gap-2.5 text-xs text-amber-200">
              <AlertTriangle size={14} className="text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                {localWarnings.map((w, i) => (
                  <p key={i} className="m-0 leading-snug">
                    {w}
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* A • START */}
          <article className="dcs-bridge-card dcs-stage-start">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 text-[13px] font-bold tracking-wider uppercase text-slate-100">
                <span className="dcs-led-dot dcs-led-amber" />
                <span>A • START</span>
              </div>
              <span className="font-studio-mono text-[11px] text-slate-400">
                Opening Composition Only
                {scene.startPromptSource ? ` · ${formatSourceLabel(scene.startPromptSource)}` : ''}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] gap-3.5 items-stretch">
              {/* Start Frame Dropzone / Thumbnail Slot */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragSlot('start');
                }}
                onDragLeave={() => setDragSlot(null)}
                onDrop={(e) => handleDropFile(e, 'start')}
                className={`flex flex-col justify-between gap-2 p-2 rounded-[6px] bg-[#070a10] border ${
                  dragSlot === 'start'
                    ? 'border-amber-400 bg-amber-950/20'
                    : 'border-dashed border-white/15'
                }`}
              >
                <div className="relative aspect-video rounded overflow-hidden bg-black/70 flex items-center justify-center">
                  {scene.startAsset ? (
                    <>
                      {scene.startAsset.kind === 'video' ? (
                        <video
                          src={scene.startAsset.url}
                          className="w-full h-full object-cover"
                          muted
                          loop
                          autoPlay
                          playsInline
                        />
                      ) : (
                        <img
                          src={scene.startAsset.url}
                          alt={`Clip ${scene.sceneNumber} start thumbnail`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => onClearFrameAsset(scene.id, 'start')}
                        className="absolute top-1 right-1 p-1 rounded bg-black/75 text-slate-200 hover:text-white"
                        title="Remove Start frame"
                        aria-label="Remove Start frame"
                      >
                        <X size={12} />
                      </button>
                    </>
                  ) : (
                    <div className="text-center px-2 py-3">
                      <ImageIcon size={18} className="mx-auto text-slate-600 mb-1" />
                      <span className="text-[11px] font-medium text-amber-400/90 block">
                        Missing Start Frame
                      </span>
                    </div>
                  )}
                </div>

                <input
                  ref={startInputRef}
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadFrameAsset(scene.id, 'start', file);
                    e.target.value = '';
                  }}
                />

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    className="dcs-btn dcs-btn-sm px-2"
                    onClick={() => startInputRef.current?.click()}
                  >
                    <Upload size={12} />
                    <span>Upload</span>
                  </button>
                  <button
                    type="button"
                    className="dcs-btn dcs-btn-sm px-2"
                    disabled={Boolean(busySlot)}
                    onClick={() => onGenerateBlockingSlate(scene.id, 'start')}
                    title="Generate an optical director's blocking slate via Gemini"
                  >
                    {busySlot === `${scene.id}-start` ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Sparkles size={12} />
                    )}
                    <span>AI Slate</span>
                  </button>
                </div>
              </div>

              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-slate-400">Scenario A Prompt</span>
                <textarea
                  className="dcs-prompt-well flex-1"
                  placeholder="Scenario A: opening frame description only. Lock wardrobe, lens, and light. No future action."
                  value={scene.startPrompt}
                  onChange={(e) =>
                    onUpdateScene(scene.id, {
                      startPrompt: e.target.value,
                      startPromptSource: 'user',
                    })
                  }
                />
              </label>
            </div>
          </article>

          {/* B • CONNECTION */}
          <article className="dcs-bridge-card dcs-stage-connection">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 text-[13px] font-bold tracking-wider uppercase text-slate-100">
                <span className="dcs-led-dot dcs-led-sapphire" />
                <span>B • CONNECTION</span>
              </div>
              <span className="font-studio-mono text-[11px] text-blue-300/90">
                {scene.cameraMovement}
                {scene.lipSync ? ' · Vocal Lip-Sync Active' : ' · Instrumental'}
              </span>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-slate-400">
                Kinetic Motion Bridge & Performance Direction
              </span>
              <textarea
                className="dcs-prompt-well"
                placeholder='Pure physical bridge: A into C. One camera move, subject action, lighting shift, or vocal beat. Zero meta-text like "cut to".'
                value={scene.connectionPrompt}
                onChange={(e) =>
                  onUpdateScene(scene.id, {
                    connectionPrompt: e.target.value,
                    connectionPromptSource: 'user',
                  })
                }
              />
            </label>
          </article>

          {/* C • LANDING */}
          <article className="dcs-bridge-card dcs-stage-landing">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 text-[13px] font-bold tracking-wider uppercase text-slate-100">
                <span className="dcs-led-dot dcs-led-emerald" />
                <span>C • LANDING</span>
              </div>
              <span className="font-studio-mono text-[11px] text-slate-400">
                Destination Composition
                {scene.landingPromptSource ? ` · ${formatSourceLabel(scene.landingPromptSource)}` : ''}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] gap-3.5 items-stretch">
              {/* Landing Frame Dropzone / Thumbnail Slot */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragSlot('landing');
                }}
                onDragLeave={() => setDragSlot(null)}
                onDrop={(e) => handleDropFile(e, 'landing')}
                className={`flex flex-col justify-between gap-2 p-2 rounded-[6px] bg-[#070a10] border ${
                  dragSlot === 'landing'
                    ? 'border-emerald-400 bg-emerald-950/20'
                    : 'border-dashed border-white/15'
                }`}
              >
                <div className="relative aspect-video rounded overflow-hidden bg-black/70 flex items-center justify-center">
                  {scene.landingAsset ? (
                    <>
                      {scene.landingAsset.kind === 'video' ? (
                        <video
                          src={scene.landingAsset.url}
                          className="w-full h-full object-cover"
                          muted
                          loop
                          autoPlay
                          playsInline
                        />
                      ) : (
                        <img
                          src={scene.landingAsset.url}
                          alt={`Clip ${scene.sceneNumber} landing thumbnail`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => onClearFrameAsset(scene.id, 'landing')}
                        className="absolute top-1 right-1 p-1 rounded bg-black/75 text-slate-200 hover:text-white"
                        title="Remove Landing frame"
                        aria-label="Remove Landing frame"
                      >
                        <X size={12} />
                      </button>
                    </>
                  ) : (
                    <div className="text-center px-2 py-3">
                      <ImageIcon size={18} className="mx-auto text-slate-600 mb-1" />
                      <span className="text-[11px] text-slate-400 block">
                        Optional Target Frame
                      </span>
                    </div>
                  )}
                </div>

                <input
                  ref={landingInputRef}
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadFrameAsset(scene.id, 'landing', file);
                    e.target.value = '';
                  }}
                />

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    className="dcs-btn dcs-btn-sm px-2"
                    onClick={() => landingInputRef.current?.click()}
                  >
                    <Upload size={12} />
                    <span>Upload</span>
                  </button>
                  <button
                    type="button"
                    className="dcs-btn dcs-btn-sm px-2"
                    disabled={Boolean(busySlot)}
                    onClick={() => onGenerateBlockingSlate(scene.id, 'landing')}
                    title="Generate an optical director's blocking slate via Gemini"
                  >
                    {busySlot === `${scene.id}-landing` ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Sparkles size={12} />
                    )}
                    <span>AI Slate</span>
                  </button>
                </div>
              </div>

              <label className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] text-slate-400">Scenario C Prompt</span>
                <textarea
                  className="dcs-prompt-well flex-1"
                  placeholder="Scenario C: destination frame description only. Visual contrast from A while holding continuity."
                  value={scene.landingPrompt}
                  onChange={(e) =>
                    onUpdateScene(scene.id, {
                      landingPrompt: e.target.value,
                      landingPromptSource: 'user',
                    })
                  }
                />
              </label>
            </div>
          </article>

          {/* Compiled A->B->C Render Prompt Bar */}
          <div className="dcs-carbon-card py-2.5 px-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-300">
                Compiled Motion-Bridge Prompt · {scene.renderModel}
              </span>
              <button
                type="button"
                className="dcs-btn dcs-btn-sm"
                onClick={handleCopyPrompt}
              >
                {copiedPrompt ? <Check size={12} /> : <Copy size={12} />}
                <span>{copiedPrompt ? 'Copied' : 'Copy Prompt'}</span>
              </button>
            </div>
            <p className="font-studio-mono text-[11px] leading-relaxed text-slate-400 m-0 line-clamp-2">
              {compiledPrompt || 'Write Scenario A, Connection B, and Landing C to compile your shot prompt.'}
            </p>
          </div>
        </section>
      </div>

      {/* Bottom Multi-Clip Filmstrip Strip */}
      <div className="dcs-carbon-card py-2.5 px-3.5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-slate-300">
            Timeline Sequence Strip
          </span>
          <span className="font-studio-mono text-[11px] text-slate-400">
            {scenes.length} {scenes.length === 1 ? 'Clip' : 'Clips'} ·{' '}
            {scenes.reduce((acc, s) => acc + s.durationSeconds, 0)}s Total ·{' '}
            {scenes.filter((s) => s.approved).length} Approved
          </span>
        </div>

        <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
          {scenes.map((item) => {
            const isSelected = item.id === scene.id;
            const thumb = item.startAsset || item.landingAsset;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectScene(item.id)}
                className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-[6px] border text-left transition-colors shrink-0 min-w-[210px] max-w-[240px] ${
                  isSelected
                    ? 'bg-blue-500/15 border-blue-400/60'
                    : 'bg-[#090d14] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="w-14 h-9 rounded overflow-hidden bg-black shrink-0 border border-white/10 flex items-center justify-center">
                  {thumb && thumb.kind === 'image' ? (
                    <img
                      src={thumb.url}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-studio-mono text-[10px] text-slate-500">
                      {String(item.sceneNumber).padStart(2, '0')}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-studio-mono text-[10px] text-slate-400">
                      CLIP {String(item.sceneNumber).padStart(2, '0')}
                    </span>
                    <span className="font-studio-mono text-[10px] text-slate-400">
                      {item.durationSeconds}s
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-100 truncate m-0">
                    {item.title}
                  </p>
                  <div className="font-studio-mono text-[10px] text-slate-400 truncate mt-0.5">
                    {item.lipSync ? 'Vocal' : 'Instr'} ·{' '}
                    {item.approved ? 'Approved' : 'Draft'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

