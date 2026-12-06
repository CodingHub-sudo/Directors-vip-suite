import React from 'react';
import { Flow } from 'flow-sdk';
import { ScriptScene, CameraMovement, SceneTransition } from '../types';
import {
  ImagePlus,
  Sparkles,
  Camera,
  CheckCircle2,
  Lock,
  Play,
  RotateCcw,
  Trash2,
  ChevronUp,
  ChevronDown,
  Volume2,
  Film,
  Loader2,
  AlertCircle,
  Sliders,
  ArrowRight,
  MoveRight,
  Layers,
  Cpu,
  ArrowUpDown
} from 'lucide-react';
interface SceneCardProps {
  scene: ScriptScene;
  isFirst: boolean;
  isLast: boolean;
  onUpdate: (updated: ScriptScene) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onRenderSingle: (scene: ScriptScene) => void;
  onPreviewVideo?: (videoUrl: string, title: string) => void;
}
const CAMERA_MOVEMENTS: CameraMovement[] = [
  'Static Shot',
  'Dolly Push In',
  'Optical Zoom In',
  'Dolly Pull Back',
  'Optical Zoom Out',
  'Slow Pan Left',
  'Slow Pan Right',
  'Tracking Shot',
  'Crane / Jib Up',
  'Drone Orbit',
  'Handheld / Shaky',
  'Tilt Up',
  'Tilt Down',
  'Whip Pan',
];
const TRANSITIONS: SceneTransition[] = [
  'Hard Cut',
  'Cross Dissolve',
  'Fade to Black',
  'Whip Pan',
  'Zoom Blur',
  'Morph Transition',
  'Match Cut',
];
const AVAILABLE_MODELS = [
  { id: 'Omni 1.2 Flash', name: 'Omni 1.2 Flash (Recommended)' },
  { id: 'Omni 1.1 Flash', name: 'Omni 1.1 Flash' },
  { id: 'Veo 3.1 - Fast', name: 'Veo 3.1 - Fast' },
  { id: 'Veo 3.1 - Quality', name: 'Veo 3.1 - Quality' },
];
const renderProvenanceBadge = (source?: string) => {
  switch (source) {
    case 'manifest':
      return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono bg-blue-500/20 text-blue-300 border border-blue-500/30">📋 Manifest</span>;
    case 'visual_analysis':
      return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono bg-purple-500/20 text-purple-300 border border-purple-500/30">👁️ Visual Analysis</span>;
    case 'ai_suggested':
      return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/30">✨ AI Suggested</span>;
    case 'user':
      return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">✏️ User Authored</span>;
    default:
      return null;
  }
};
export const SceneCard: React.FC<SceneCardProps> = ({
  scene,
  isFirst,
  isLast,
  onUpdate,
  onDelete,
  onMove,
  onRenderSingle,
  onPreviewVideo,
}) => {
  const startFrameDropRef = React.useRef<HTMLDivElement>(null);
  const landingFrameDropRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const unregisterStart = Flow.media.registerDropTarget({
      element: startFrameDropRef,
      filter: 'all',
      onDrop: (media) => {
        const frameData = {
          mediaId: media.mediaId,
          base64: media.base64,
          mimeType: media.mimeType,
          type: media.type,
          name: media.name,
        };
        onUpdate({
          ...scene,
          firstFrame: frameData,
          keyframe: frameData,
        });
      },
    });
    const unregisterLanding = Flow.media.registerDropTarget({
      element: landingFrameDropRef,
      filter: 'all',
      onDrop: (media) => {
        onUpdate({
          ...scene,
          lastFrame: {
            mediaId: media.mediaId,
            base64: media.base64,
            mimeType: media.mimeType,
            type: media.type,
            name: media.name,
          },
        });
      },
    });
    return () => {
      unregisterStart();
      unregisterLanding();
    };
  }, [scene, onUpdate]);
  // Generate Start Keyframe Image using 🍌 Nano Banana 2.1
  const handleGenerateStartFrame = async () => {
    onUpdate({ ...scene, isFirstFrameGenerating: true, errorMessage: undefined });
    try {
      const promptText = scene.startPrompt || scene.prompt;
      const res = await Flow.generate.image({
        modelDisplayName: '🍌 Nano Banana 2.1',
        prompt: `Opening start frame, ${promptText}. Camera: ${scene.cameraMovement}. ${scene.setting} ${scene.timeOfDay}, cinematic movie lighting, photorealistic`,
        aspectRatio: scene.aspectRatio,
      });
      const frameData = { mediaId: res.mediaId, base64: res.base64 || '', mimeType: res.mimeType || 'image/png' };
      onUpdate({
        ...scene,
        isFirstFrameGenerating: false,
        firstFrame: frameData,
        keyframe: frameData,
      });
    } catch (err: any) {
      onUpdate({
        ...scene,
        isFirstFrameGenerating: false,
        errorMessage: err?.message || 'Failed to generate start keyframe image',
      });
    }
  };
  // Generate Landing Keyframe Image using 🍌 Nano Banana 2.1
  const handleGenerateLandingFrame = async () => {
    onUpdate({ ...scene, isLastFrameGenerating: true, errorMessage: undefined });
    try {
      const promptText = scene.landingPrompt || scene.prompt;
      const res = await Flow.generate.image({
        modelDisplayName: '🍌 Nano Banana 2.1',
        prompt: `Ending landing frame before transition, ${promptText}. ${scene.setting} ${scene.timeOfDay}, dramatic arrival composition`,
        aspectRatio: scene.aspectRatio,
      });
      onUpdate({
        ...scene,
        isLastFrameGenerating: false,
        lastFrame: { mediaId: res.mediaId, base64: res.base64 || '', mimeType: res.mimeType || 'image/png' },
      });
    } catch (err: any) {
      onUpdate({
        ...scene,
        isLastFrameGenerating: false,
        errorMessage: err?.message || 'Failed to generate landing keyframe image',
      });
    }
  };
  // Select Start frame (image or video clip) from gallery
  const handleSelectStartFrame = async () => {
    try {
      const media = await Flow.media.select({ filter: 'all' });
      if (media) {
        const frameData = {
          mediaId: media.mediaId,
          base64: media.base64,
          mimeType: media.mimeType,
          type: media.type,
          name: media.name,
        };
        onUpdate({
          ...scene,
          firstFrame: frameData,
          keyframe: frameData,
        });
      }
    } catch (err: any) {
      onUpdate({
        ...scene,
        errorMessage: err?.message || 'Failed to select media from gallery',
      });
    }
  };
  // Select Landing frame (image or video clip) from gallery
  const handleSelectLandingFrame = async () => {
    try {
      const media = await Flow.media.select({ filter: 'all' });
      if (media) {
        onUpdate({
          ...scene,
          lastFrame: {
            mediaId: media.mediaId,
            base64: media.base64,
            mimeType: media.mimeType,
            type: media.type,
            name: media.name,
          },
        });
      }
    } catch (err: any) {
      onUpdate({
        ...scene,
        errorMessage: err?.message || 'Failed to select media from gallery',
      });
    }
  };
  const handleSwapKeyframes = () => {
    const tempStart = scene.firstFrame || scene.keyframe;
    const tempLanding = scene.lastFrame;
    onUpdate({
      ...scene,
      firstFrame: tempLanding,
      keyframe: tempLanding,
      lastFrame: tempStart,
    });
  };
  const toggleApproval = () => {
    onUpdate({ ...scene, approved: !scene.approved });
  };
  const startImage = scene.firstFrame || scene.keyframe;
  const landingImage = scene.lastFrame;
  const selectedModel = scene.modelDisplayName || 'Omni 1.2 Flash';
  return (
    <div
      className={`relative rounded-2xl border transition-all overflow-hidden ${
        scene.approved
          ? 'bg-[#151821] border-emerald-500/40 shadow-xl shadow-emerald-950/20'
          : 'bg-[#121218] border-[#252533] hover:border-[#3a3a4e]'
      }`}
    >
      {/* Scene Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-[#181822] border-b border-[#252533]">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center min-w-16 h-8 px-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 font-mono font-bold text-xs uppercase tracking-wider">
            CLIP {String(scene.sceneNumber).padStart(2, '0')}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={scene.title}
                onChange={(e) => onUpdate({ ...scene, title: e.target.value })}
                className="bg-transparent font-bold text-white text-base focus:outline-none focus:ring-1 focus:ring-amber-500/50 rounded px-1"
                placeholder="Scene Title..."
              />
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
              <span className="text-amber-300 font-semibold">{scene.setting}</span> •{' '}
              <input
                type="text"
                value={scene.location}
                onChange={(e) => onUpdate({ ...scene, location: e.target.value })}
                className="bg-transparent text-slate-300 focus:outline-none border-b border-dashed border-slate-700"
                placeholder="Location..."
              />{' '}
              • <span className="text-slate-300">{scene.timeOfDay}</span>
            </div>
          </div>
        </div>
        {/* Scene Execution Actions */}
        <div className="flex items-center gap-2">
          {/* Swap Keyframes Button */}
          <button
            onClick={handleSwapKeyframes}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-xs font-semibold flex items-center gap-1 transition-colors"
            title="Swap Start & Landing Frame Assets"
          >
            <ArrowUpDown size={14} /> Swap Frames
          </button>
          {/* Approval Toggle */}
          <button
            onClick={toggleApproval}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-medium text-xs transition-all ${
              scene.approved
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700'
            }`}
          >
            {scene.approved ? (
              <>
                <CheckCircle2 size={14} className="fill-slate-950 text-emerald-500" /> Shot Execution Locked
              </>
            ) : (
              <>
                <Lock size={14} /> Approve Shot Plan
              </>
            )}
          </button>
          {/* Reorder Buttons */}
          <div className="flex items-center bg-[#101016] rounded-lg border border-slate-800 p-0.5">
            <button
              disabled={isFirst}
              onClick={() => onMove(scene.id, 'up')}
              className="p-1 text-slate-400 hover:text-white disabled:opacity-30 rounded hover:bg-slate-800"
              title="Move Shot Up"
            >
              <ChevronUp size={15} />
            </button>
            <button
              disabled={isLast}
              onClick={() => onMove(scene.id, 'down')}
              className="p-1 text-slate-400 hover:text-white disabled:opacity-30 rounded hover:bg-slate-800"
              title="Move Shot Down"
            >
              <ChevronDown size={15} />
            </button>
          </div>
          <button
            onClick={() => onDelete(scene.id)}
            className="p-1.5 text-rose-400/80 hover:text-rose-300 hover:bg-rose-950/40 rounded-lg transition-colors"
            title="Delete Shot"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
      {/* Main Body: Chronological Shot Execution Pipeline */}
      <div className="p-5 space-y-6">
        {/* CHRONOLOGICAL FLOW: 01 START -> 02 MOTION -> 03 LANDING */}
        
        {/* 01 · START */}
        <div className="dcs-bridge-card dcs-stage-start space-y-2 p-4 rounded-xl bg-[#0f0f15] border border-[#1f1f2c]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="dcs-stage-header text-xs font-mono font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <span className="dcs-led-dot dcs-led-amber" /> 01 · START
              </span>
              {renderProvenanceBadge(scene.startPromptSource)}
            </div>
            <span className="text-[10px] font-mono text-slate-400">Opening Composition</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Start Frame Visual Anchor (Generous Breathing Room) */}
            <div className="md:col-span-5 flex flex-col gap-2">
              <div ref={startFrameDropRef} className="relative aspect-video rounded-xl overflow-hidden bg-[#07070a] border border-[#232332] group flex items-center justify-center shadow-lg transition-colors hover:border-amber-500/50">
                {startImage ? (
                  <>
                    {startImage.mimeType?.startsWith('video/') || startImage.type === 'video' ? (
                      <video
                        src={`data:${startImage.mimeType};base64,${startImage.base64}`}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={`data:${startImage.mimeType};base64,${startImage.base64}`}
                        alt="Start Frame"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                      <button
                        onClick={handleGenerateStartFrame}
                        disabled={scene.isFirstFrameGenerating}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-1 shadow-md hover:bg-amber-400"
                      >
                        <RotateCcw size={13} /> AI Redo
                      </button>
                      <button
                        onClick={handleSelectStartFrame}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-medium text-xs flex items-center gap-1 hover:bg-slate-700 border border-slate-700"
                      >
                        <ImagePlus size={13} /> Replace
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="p-4 text-center space-y-2">
                    <Camera size={26} className="mx-auto text-slate-600" />
                    <p className="text-xs text-slate-400">Start Frame / Video Clip</p>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        onClick={handleGenerateStartFrame}
                        disabled={scene.isFirstFrameGenerating}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                      >
                        {scene.isFirstFrameGenerating ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Sparkles size={13} />
                        )}
                        AI Start Frame
                      </button>
                      <button
                        onClick={handleSelectStartFrame}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-xs flex items-center gap-1 border border-slate-700"
                      >
                        <ImagePlus size={13} /> Upload Image / Video
                      </button>
                    </div>
                  </div>
                )}
                <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[10px] font-mono text-amber-300 border border-amber-500/30">
                  {startImage
                    ? startImage.mimeType?.startsWith('video/') || startImage.type === 'video'
                      ? 'Video Clip Attached'
                      : 'Start Image Loaded'
                    : 'Missing Start Asset'}
                </span>
              </div>
            </div>
            {/* Start Frame Description */}
            <div className="md:col-span-7 flex flex-col justify-between h-full">
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Opening Composition & Initial Prompt
              </label>
              <textarea
                rows={3}
                value={scene.startPrompt ?? scene.prompt}
                onChange={(e) =>
                  onUpdate({
                    ...scene,
                    startPrompt: e.target.value,
                    prompt: e.target.value,
                  })
                }
                className="dcs-prompt-well w-full p-3 text-slate-200 text-xs md:text-sm resize-none leading-relaxed"
                placeholder="Start frame description... (Describe subject, lighting, opening framing)"
              />
            </div>
          </div>
        </div>
        {/* 02 · MOTION */}
        <div className="dcs-bridge-card dcs-stage-connection space-y-2 p-4 rounded-xl bg-[#0f0f15] border border-[#1f1f2c]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="dcs-stage-header text-xs font-mono font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                <span className="dcs-led-dot dcs-led-sapphire" /> 02 · MOTION
              </span>
              {renderProvenanceBadge(scene.motionPromptSource)}
            </div>
            <span className="text-[10px] font-mono text-slate-400">Camera & Performance Dynamics</span>
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-mono text-slate-400 block">
              What Happens Between Frames
            </label>
            <textarea
              rows={2}
              value={scene.motionPrompt ?? ''}
              onChange={(e) =>
                onUpdate({
                  ...scene,
                  motionPrompt: e.target.value,
                  motionPromptSource: 'user',
                })
              }
              className="dcs-prompt-well w-full p-3 text-slate-200 text-xs md:text-sm resize-none leading-relaxed"
              placeholder="What happens between frames... (Describe camera velocity, subject movement, lighting changes, action execution)"
            />
          </div>
        </div>
        {/* 03 · LANDING */}
        <div className="dcs-bridge-card dcs-stage-landing space-y-2 p-4 rounded-xl bg-[#0f0f15] border border-[#1f1f2c]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="dcs-stage-header text-xs font-mono font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <span className="dcs-led-dot dcs-led-emerald" /> 03 · LANDING
              </span>
              {renderProvenanceBadge(scene.landingPromptSource)}
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              Ending Composition (Explicitly Optional Target)
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Landing Frame Visual Anchor (Generous Breathing Room) */}
            <div className="md:col-span-5 flex flex-col gap-2">
              <div ref={landingFrameDropRef} className="relative aspect-video rounded-xl overflow-hidden bg-[#07070a] border border-[#232332] group flex items-center justify-center shadow-lg transition-colors hover:border-emerald-500/50">
                {landingImage ? (
                  <>
                    {landingImage.mimeType?.startsWith('video/') || landingImage.type === 'video' ? (
                      <video
                        src={`data:${landingImage.mimeType};base64,${landingImage.base64}`}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={`data:${landingImage.mimeType};base64,${landingImage.base64}`}
                        alt="Landing Frame"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                      <button
                        onClick={handleGenerateLandingFrame}
                        disabled={scene.isLastFrameGenerating}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs flex items-center gap-1 shadow-md hover:bg-emerald-400"
                      >
                        <RotateCcw size={13} /> AI Redo
                      </button>
                      <button
                        onClick={handleSelectLandingFrame}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-medium text-xs flex items-center gap-1 hover:bg-slate-700 border border-slate-700"
                      >
                        <ImagePlus size={13} /> Replace
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="p-4 text-center space-y-2">
                    <Camera size={26} className="mx-auto text-slate-600" />
                    <p className="text-xs text-slate-400">Landing Frame / Video Clip (Optional)</p>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        onClick={handleGenerateLandingFrame}
                        disabled={scene.isLastFrameGenerating}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                      >
                        {scene.isLastFrameGenerating ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Sparkles size={13} />
                        )}
                        AI Landing Frame
                      </button>
                      <button
                        onClick={handleSelectLandingFrame}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-xs flex items-center gap-1 border border-slate-700"
                      >
                        <ImagePlus size={13} /> Upload Image / Video
                      </button>
                    </div>
                  </div>
                )}
                <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[10px] font-mono text-emerald-300 border border-emerald-500/30">
                  {landingImage
                    ? landingImage.mimeType?.startsWith('video/') || landingImage.type === 'video'
                      ? 'Target Video Clip Attached'
                      : 'Interpolation Target Loaded'
                    : 'Single Frame Mode (Optional Target)'}
                </span>
              </div>
            </div>
            {/* Landing Frame Description */}
            <div className="md:col-span-7 flex flex-col justify-between h-full">
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Ending Composition & Target Arrival Prompt
              </label>
              <textarea
                rows={3}
                value={scene.landingPrompt ?? ''}
                onChange={(e) =>
                  onUpdate({
                    ...scene,
                    landingPrompt: e.target.value,
                    landingPromptSource: 'user',
                  })
                }
                className="dcs-prompt-well w-full p-3 text-slate-200 text-xs md:text-sm resize-none leading-relaxed"
                placeholder="Landing frame description... (Describe ending framing, target pose, final composition)"
              />
            </div>
          </div>
        </div>
        {/* SHOT TECHNICAL CONFIGURATION GRID */}
        <div className="p-4 rounded-xl bg-[#0d0d12] border border-[#1f1f2c] space-y-3">
          <div className="flex items-center justify-between border-b border-[#1f1f2c] pb-2">
            <span className="text-xs font-mono font-bold text-slate-300 flex items-center gap-1.5">
              <Sliders size={14} className="text-amber-400" /> Shot Technical Configuration
            </span>
            <div className="flex items-center gap-1.5 text-xs font-mono text-amber-300">
              <Cpu size={13} />
              <span>Engine: {selectedModel}</span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Camera Movement */}
            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Camera Movement
              </label>
              <select
                value={scene.cameraMovement}
                onChange={(e) =>
                  onUpdate({ ...scene, cameraMovement: e.target.value as CameraMovement })
                }
                className="w-full p-2 rounded-lg bg-[#08080c] border border-[#232332] text-amber-300 text-xs font-mono focus:outline-none"
              >
                {CAMERA_MOVEMENTS.map((cam) => (
                  <option key={cam} value={cam}>
                    🎥 {cam}
                  </option>
                ))}
              </select>
            </div>
            {/* Shot Duration */}
            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Duration
              </label>
              <select
                value={scene.durationSeconds}
                onChange={(e) =>
                  onUpdate({ ...scene, durationSeconds: Number(e.target.value) })
                }
                className="w-full p-2 rounded-lg bg-[#08080c] border border-[#232332] text-slate-200 text-xs font-mono focus:outline-none"
              >
                {[3, 4, 5, 6, 7, 8, 9, 10, 12, 15].map((d) => (
                  <option key={d} value={d}>
                    {d} Seconds
                  </option>
                ))}
              </select>
            </div>
            {/* Aspect Ratio */}
            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Aspect Ratio
              </label>
              <select
                value={scene.aspectRatio}
                onChange={(e) =>
                  onUpdate({
                    ...scene,
                    aspectRatio: e.target.value as '16:9' | '9:16',
                  })
                }
                className="w-full p-2 rounded-lg bg-[#08080c] border border-[#232332] text-slate-200 text-xs font-mono focus:outline-none"
              >
                <option value="16:9">16:9 Landscape</option>
                <option value="9:16">9:16 Portrait</option>
              </select>
            </div>
            {/* AI Model Selector */}
            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Render Model
              </label>
              <select
                value={selectedModel}
                onChange={(e) =>
                  onUpdate({ ...scene, modelDisplayName: e.target.value })
                }
                className="w-full p-2 rounded-lg bg-[#08080c] border border-[#232332] text-amber-300 text-xs font-mono focus:outline-none"
              >
                {AVAILABLE_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            {/* Audio / Vocal Cue */}
            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Vocal / Audio Cue
              </label>
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-[#08080c] border border-[#232332]">
                <Volume2 size={13} className="text-indigo-400 shrink-0" />
                <input
                  type="text"
                  value={scene.audioCue || ''}
                  onChange={(e) => onUpdate({ ...scene, audioCue: e.target.value })}
                  className="w-full bg-transparent text-xs text-slate-200 focus:outline-none"
                  placeholder="Speech / SFX / Audio cue..."
                />
              </div>
            </div>
          </div>
        </div>
        {/* CONSOLIDATED TRANSITION SECTION TO CLIP N+1 */}
        <div className="p-4 rounded-xl bg-[#0f0f15] border border-[#1f1f2c] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f1f2c] pb-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-cyan-400 flex items-center gap-1.5">
                <MoveRight size={15} /> Transition to Clip {String(scene.sceneNumber + 1).padStart(2, '0')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-slate-400">Type:</span>
              <select
                value={scene.transition || 'Hard Cut'}
                onChange={(e) => onUpdate({ ...scene, transition: e.target.value as any })}
                className="p-1.5 rounded-lg bg-[#08080c] border border-[#232332] text-amber-300 font-bold text-xs focus:outline-none cursor-pointer"
              >
                {TRANSITIONS.map((t) => (
                  <option key={t} value={t}>
                    ⚡ {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Outgoing Direction (How this shot exits...)
              </label>
              <input
                type="text"
                value={scene.outgoingDirection || ''}
                onChange={(e) => onUpdate({ ...scene, outgoingDirection: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-[#08080c] border border-[#232332] text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 font-sans"
                placeholder="How this shot exits... (e.g., Camera swivels left into darkness)"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Incoming Direction (How next shot enters...)
              </label>
              <input
                type="text"
                value={scene.incomingDirection || ''}
                onChange={(e) => onUpdate({ ...scene, incomingDirection: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-[#08080c] border border-[#232332] text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 font-sans"
                placeholder="How the next shot enters... (e.g., Reveals character turning right in light)"
              />
            </div>
          </div>
        </div>
        {/* Render Status & Play Clip Bar */}
        {scene.renderedVideo ? (
          <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Film size={16} className="text-emerald-400" />
              <span className="text-xs font-bold text-emerald-300">
                Shot Rendered & Verified ({scene.renderedVideo.durationSeconds}s)
              </span>
            </div>
            {onPreviewVideo && (
              <button
                onClick={() =>
                  onPreviewVideo(
                    `data:${scene.renderedVideo!.mimeType};base64,${scene.renderedVideo!.base64}`,
                    scene.title
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 hover:bg-emerald-400"
              >
                <Play size={13} fill="currentColor" /> Play Clip Preview
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between text-xs text-slate-400 px-1 pt-1">
            <span>Execution Status:</span>
            <span
              className={`font-mono text-[11px] uppercase ${
                scene.status === 'completed'
                  ? 'text-emerald-400 font-bold'
                  : scene.status === 'rendering'
                  ? 'text-amber-400 font-bold animate-pulse'
                  : scene.status === 'error'
                  ? 'text-rose-400 font-bold'
                  : 'text-slate-400'
              }`}
            >
              {scene.status}
            </span>
          </div>
        )}
        {/* Error Message if any */}
        {scene.errorMessage && (
          <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0 text-rose-400" />
            <span>{scene.errorMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
};