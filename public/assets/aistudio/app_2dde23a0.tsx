import React, { useState, useEffect } from 'react';
import { Flow } from 'flow-sdk';
import { ScriptScene, ActiveTab, CameraMovement, PersistedAppStateV1 } from './types';
import { INITIAL_EMPTY_SCENES, SAMPLE_22_SCENES } from './constants';
import { useFlowState } from './hooks/useFlowState';
import { SceneCard } from './components/SceneCard';
import { IntroModal } from './components/IntroModal';
import { BatchScriptImporter } from './components/BatchScriptImporter';
import { TimelinePlayer } from './components/TimelinePlayer';
import { BulkMediaMatcherModal } from './components/BulkMediaMatcherModal';
import { ShotDirectionReconciliationModal } from './components/ShotDirectionReconciliationModal';
import {
  Clapperboard,
  CheckCircle2,
  Lock,
  Play,
  Film,
  Sparkles,
  Plus,
  FileText,
  Video,
  Layers,
  RotateCcw,
  ShieldCheck,
  Download,
  HelpCircle,
  Loader2,
  X,
  AlertCircle,
  Images,
  Eye
} from 'lucide-react';
const STORAGE_KEY = 'director_cut_studio_state.v1';
function isPersistedAppState(raw: unknown): raw is PersistedAppStateV1 {
  if (typeof raw !== 'object' || raw === null) return false;
  const candidate = raw as Record<string, unknown>;
  return (
    typeof candidate.activeTab === 'string' &&
    Array.isArray(candidate.scenes)
  );
}
const DEFAULT_PERSISTED_STATE: PersistedAppStateV1 = {
  activeTab: 'editor',
  scenes: INITIAL_EMPTY_SCENES.map((s) => ({
    id: s.id,
    sceneNumber: s.sceneNumber,
    title: s.title,
    location: s.location,
    setting: s.setting,
    timeOfDay: s.timeOfDay,
    cameraMovement: s.cameraMovement,
    prompt: s.prompt,
    startPrompt: s.startPrompt,
    motionPrompt: s.motionPrompt,
    landingPrompt: s.landingPrompt,
    startPromptSource: s.startPromptSource,
    motionPromptSource: s.motionPromptSource,
    landingPromptSource: s.landingPromptSource,
    startFrameFilename: s.startFrameFilename,
    landingFrameFilename: s.landingFrameFilename,
    audioCue: s.audioCue,
    transition: s.transition,
    outgoingDirection: s.outgoingDirection,
    incomingDirection: s.incomingDirection,
    modelDisplayName: s.modelDisplayName,
    keyframeMediaId: s.keyframe?.mediaId,
    firstFrameMediaRef: s.firstFrame ? { mediaId: s.firstFrame.mediaId, mimeType: s.firstFrame.mimeType, name: s.firstFrame.name, type: s.firstFrame.type } : undefined,
    lastFrameMediaRef: s.lastFrame ? { mediaId: s.lastFrame.mediaId, mimeType: s.lastFrame.mimeType, name: s.lastFrame.name, type: s.lastFrame.type } : undefined,
    sourceVideoMediaRef: s.sourceVideo ? { mediaId: s.sourceVideo.mediaId, mimeType: s.sourceVideo.mimeType, name: s.sourceVideo.name, type: s.sourceVideo.type } : undefined,
    approved: s.approved,
    status: s.status,
    errorMessage: s.errorMessage,
    renderedVideoMediaRef: s.renderedVideo ? { mediaId: s.renderedVideo.mediaId, mimeType: s.renderedVideo.mimeType, durationSeconds: s.renderedVideo.durationSeconds } : undefined,
    durationSeconds: s.durationSeconds,
    aspectRatio: s.aspectRatio,
    resolution: s.resolution,
  })),
};
export default function App() {
  const [persistedState, setPersistedState, isHydrated] = useFlowState<PersistedAppStateV1>(
    STORAGE_KEY,
    DEFAULT_PERSISTED_STATE,
    isPersistedAppState
  );
  const [scenes, setScenesState] = useState<ScriptScene[]>(INITIAL_EMPTY_SCENES);
  const activeTab = persistedState.activeTab;
  const setActiveTab = (tab: ActiveTab) => {
    setPersistedState((prev) => ({ ...prev, activeTab: tab }));
  };
  const updatePersistedScenes = (newScenes: ScriptScene[]) => {
    setScenesState(newScenes);
    setPersistedState((prev) => ({
      ...prev,
      scenes: newScenes.map((s) => ({
        id: s.id,
        sceneNumber: s.sceneNumber,
        title: s.title,
        location: s.location,
        setting: s.setting,
        timeOfDay: s.timeOfDay,
        cameraMovement: s.cameraMovement,
        prompt: s.prompt,
        startPrompt: s.startPrompt,
        motionPrompt: s.motionPrompt,
        landingPrompt: s.landingPrompt,
        startPromptSource: s.startPromptSource,
        motionPromptSource: s.motionPromptSource,
        landingPromptSource: s.landingPromptSource,
        startFrameFilename: s.startFrameFilename,
        landingFrameFilename: s.landingFrameFilename,
        audioCue: s.audioCue,
        transition: s.transition,
        outgoingDirection: s.outgoingDirection,
        incomingDirection: s.incomingDirection,
        modelDisplayName: s.modelDisplayName,
        keyframeMediaId: s.keyframe?.mediaId,
        firstFrameMediaRef: s.firstFrame ? { mediaId: s.firstFrame.mediaId, mimeType: s.firstFrame.mimeType, name: s.firstFrame.name, type: s.firstFrame.type } : undefined,
        lastFrameMediaRef: s.lastFrame ? { mediaId: s.lastFrame.mediaId, mimeType: s.lastFrame.mimeType, name: s.lastFrame.name, type: s.lastFrame.type } : undefined,
        sourceVideoMediaRef: s.sourceVideo ? { mediaId: s.sourceVideo.mediaId, mimeType: s.sourceVideo.mimeType, name: s.sourceVideo.name, type: s.sourceVideo.type } : undefined,
        approved: s.approved,
        status: s.status,
        errorMessage: s.errorMessage,
        renderedVideoMediaRef: s.renderedVideo ? { mediaId: s.renderedVideo.mediaId, mimeType: s.renderedVideo.mimeType, durationSeconds: s.renderedVideo.durationSeconds } : undefined,
        durationSeconds: s.durationSeconds,
        aspectRatio: s.aspectRatio,
        resolution: s.resolution,
      })),
    }));
  };
  const setScenes = (action: React.SetStateAction<ScriptScene[]>) => {
    if (typeof action === 'function') {
      setScenesState((prev) => {
        const next = action(prev);
        updatePersistedScenes(next);
        return next;
      });
    } else {
      updatePersistedScenes(action);
    }
  };
  // Hydrate base64 data for mediaIds on initial load or reload
  useEffect(() => {
    if (!isHydrated) return;
    let isCancelled = false;
    async function hydrateScenesMedia() {
      const pScenes = persistedState.scenes;
      const hydrated: ScriptScene[] = await Promise.all(
        pScenes.map(async (ps) => {
          let firstFrame = ps.firstFrameMediaRef
            ? {
                mediaId: ps.firstFrameMediaRef.mediaId,
                mimeType: ps.firstFrameMediaRef.mimeType,
                type: ps.firstFrameMediaRef.type,
                name: ps.firstFrameMediaRef.name,
                base64: '',
              }
            : undefined;
          let lastFrame = ps.lastFrameMediaRef
            ? {
                mediaId: ps.lastFrameMediaRef.mediaId,
                mimeType: ps.lastFrameMediaRef.mimeType,
                type: ps.lastFrameMediaRef.type,
                name: ps.lastFrameMediaRef.name,
                base64: '',
              }
            : undefined;
          let sourceVideo = ps.sourceVideoMediaRef
            ? {
                mediaId: ps.sourceVideoMediaRef.mediaId,
                mimeType: ps.sourceVideoMediaRef.mimeType,
                type: ps.sourceVideoMediaRef.type,
                name: ps.sourceVideoMediaRef.name,
                base64: '',
              }
            : undefined;
          let keyframe = ps.keyframeMediaId
            ? { mediaId: ps.keyframeMediaId, mimeType: 'image/png', base64: '' }
            : firstFrame || undefined;
          let renderedVideo = ps.renderedVideoMediaRef
            ? {
                mediaId: ps.renderedVideoMediaRef.mediaId,
                mimeType: ps.renderedVideoMediaRef.mimeType,
                durationSeconds: ps.renderedVideoMediaRef.durationSeconds || ps.durationSeconds,
                base64: '',
              }
            : undefined;
          // Fetch base64 on-demand for existing mediaIds to populate previews
          try {
            if (firstFrame?.mediaId) {
              const res = await Flow.media.getBase64({ mediaId: firstFrame.mediaId }).catch(() => null);
              if (res) firstFrame.base64 = res.base64;
            }
            if (lastFrame?.mediaId) {
              const res = await Flow.media.getBase64({ mediaId: lastFrame.mediaId }).catch(() => null);
              if (res) lastFrame.base64 = res.base64;
            }
            if (renderedVideo?.mediaId) {
              const res = await Flow.media.getBase64({ mediaId: renderedVideo.mediaId }).catch(() => null);
              if (res) renderedVideo.base64 = res.base64;
            }
          } catch {
            // Hydration fallback
          }
          return {
            id: ps.id,
            sceneNumber: ps.sceneNumber,
            title: ps.title,
            location: ps.location,
            setting: ps.setting,
            timeOfDay: ps.timeOfDay,
            cameraMovement: ps.cameraMovement,
            prompt: ps.prompt,
            startPrompt: ps.startPrompt,
            motionPrompt: ps.motionPrompt,
            landingPrompt: ps.landingPrompt,
            startPromptSource: ps.startPromptSource,
            motionPromptSource: ps.motionPromptSource,
            landingPromptSource: ps.landingPromptSource,
            startFrameFilename: ps.startFrameFilename,
            landingFrameFilename: ps.landingFrameFilename,
            audioCue: ps.audioCue,
            transition: ps.transition,
            outgoingDirection: ps.outgoingDirection,
            incomingDirection: ps.incomingDirection,
            modelDisplayName: ps.modelDisplayName,
            keyframe,
            firstFrame,
            lastFrame,
            sourceVideo,
            approved: ps.approved,
            status: ps.status,
            errorMessage: ps.errorMessage,
            renderedVideo,
            durationSeconds: ps.durationSeconds,
            aspectRatio: ps.aspectRatio,
            resolution: ps.resolution,
          };
        })
      );
      if (!isCancelled) {
        setScenesState(hydrated);
      }
    }
    hydrateScenesMedia();
    return () => {
      isCancelled = true;
    };
  }, [isHydrated]);
  const [isIntroOpen, setIsIntroOpen] = useState(true);
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [isBulkMediaOpen, setIsBulkMediaOpen] = useState(false);
  const [isReconciliationOpen, setIsReconciliationOpen] = useState(false);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<{ url: string; title: string } | null>(null);
  // Batch rendering states
  const [isBatchRendering, setIsBatchRendering] = useState(false);
  const [renderingIndex, setRenderingIndex] = useState<number | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  // Stats
  const approvedCount = scenes.filter((s) => s.approved).length;
  const renderedCount = scenes.filter((s) => s.renderedVideo).length;
  const keyframesCount = scenes.filter((s) => s.keyframe).length;
  const isAllApproved = scenes.length > 0 && approvedCount === scenes.length;
  const totalDuration = scenes.reduce((acc, s) => acc + s.durationSeconds, 0);
  // Scene CRUD
  const handleUpdateScene = (updated: ScriptScene) => {
    setScenes((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };
  const handleDeleteScene = (id: string) => {
    setScenes((prev) =>
      prev
        .filter((s) => s.id !== id)
        .map((s, idx) => ({ ...s, sceneNumber: idx + 1 }))
    );
  };
  const handleMoveScene = (id: string, direction: 'up' | 'down') => {
    const idx = scenes.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= scenes.length) return;
    const newScenes = [...scenes];
    const [moved] = newScenes.splice(idx, 1);
    newScenes.splice(targetIdx, 0, moved);
    setScenes(newScenes.map((s, i) => ({ ...s, sceneNumber: i + 1 })));
  };
  const handleAddScene = () => {
    const newNumber = scenes.length + 1;
    const newScene: ScriptScene = {
      id: `scene-${Date.now()}`,
      sceneNumber: newNumber,
      title: `New Scene ${newNumber}`,
      location: 'Exterior Location',
      setting: 'EXT',
      timeOfDay: 'GOLDEN HOUR',
      cameraMovement: 'Dolly Push In',
      prompt: 'Cinematic wide angle shot, dramatic morning light, hyper-detailed atmosphere.',
      audioCue: 'Ambient natural wind sound.',
      approved: false,
      status: 'idle',
      durationSeconds: 5,
      aspectRatio: '16:9',
      resolution: '720p',
    };
    setScenes([...scenes, newScene]);
  };
  // Bulk Approve / Unapprove
  const handleApproveAll = (approved: boolean) => {
    setScenes((prev) => prev.map((s) => ({ ...s, approved })));
  };
  // Auto Generate keyframe images for scenes missing keyframes using 🍌 Nano Banana 2.1
  const handleBatchGenerateKeyframes = async () => {
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      if (!scene.keyframe) {
        setScenes((prev) =>
          prev.map((s) => (s.id === scene.id ? { ...s, isKeyframeGenerating: true } : s))
        );
        try {
          const res = await Flow.generate.image({
            modelDisplayName: '🍌 Nano Banana 2.1',
            prompt: `Cinematic movie still, ${scene.prompt}. Camera movement: ${scene.cameraMovement}. ${scene.setting} ${scene.timeOfDay}, volumetric lighting, photorealistic`,
            aspectRatio: scene.aspectRatio,
          });
          setScenes((prev) =>
            prev.map((s) =>
              s.id === scene.id
                ? {
                    ...s,
                    isKeyframeGenerating: false,
                    keyframe: {
                      mediaId: res.mediaId,
                      base64: res.base64,
                      mimeType: res.mimeType,
                    },
                  }
                : s
            )
          );
        } catch (err: any) {
          setScenes((prev) =>
            prev.map((s) =>
              s.id === scene.id
                ? { ...s, isKeyframeGenerating: false, errorMessage: err?.message || 'Failed' }
                : s
            )
          );
        }
      }
    }
  };
  // Render a single scene using selected model
  const handleRenderSingleScene = async (sceneToRender: ScriptScene) => {
    if (!sceneToRender.approved) {
      alert('This scene must be approved before rendering can begin.');
      return;
    }
    setScenes((prev) =>
      prev.map((s) =>
        s.id === sceneToRender.id ? { ...s, status: 'rendering', errorMessage: undefined } : s
      )
    );
    try {
      const fullPrompt = [
        sceneToRender.startPrompt || sceneToRender.prompt,
        sceneToRender.motionPrompt ? `Motion: ${sceneToRender.motionPrompt}` : '',
        sceneToRender.landingPrompt ? `Landing: ${sceneToRender.landingPrompt}` : '',
        `Camera: ${sceneToRender.cameraMovement}`,
        sceneToRender.outgoingDirection ? `Exit: ${sceneToRender.outgoingDirection}` : '',
        sceneToRender.incomingDirection ? `Entry: ${sceneToRender.incomingDirection}` : '',
      ].filter(Boolean).join('. ');
      const options: any = {
        modelDisplayName: sceneToRender.modelDisplayName || 'Omni 1.2 Flash',
        prompt: fullPrompt,
        durationSeconds: sceneToRender.durationSeconds,
        aspectRatio: sceneToRender.aspectRatio,
        resolution: sceneToRender.resolution,
      };
      // Keyframe intakes: Start Frame & Landing Frame (Interpolation)
      const startMediaId = sceneToRender.firstFrame?.mediaId || sceneToRender.keyframe?.mediaId;
      const landingMediaId = sceneToRender.lastFrame?.mediaId;
      if (startMediaId) {
        options.firstFrameImageMediaId = startMediaId;
        if (landingMediaId) {
          options.lastFrameImageMediaId = landingMediaId;
        }
      }
      const result = await Flow.generate.video(options);
      setScenes((prev) =>
        prev.map((s) =>
          s.id === sceneToRender.id
            ? {
                ...s,
                status: 'completed',
                renderedVideo: {
                  mediaId: result.mediaId,
                  base64: result.base64,
                  mimeType: result.mimeType,
                  durationSeconds: sceneToRender.durationSeconds,
                },
              }
            : s
        )
      );
    } catch (err: any) {
      setScenes((prev) =>
        prev.map((s) =>
          s.id === sceneToRender.id
            ? {
                ...s,
                status: 'error',
                errorMessage: err?.message || 'Video generation failed',
              }
            : s
        )
      );
    }
  };
  // Start rendering all approved scenes in order
  const handleStartBatchRender = async () => {
    if (!isAllApproved) {
      const unapprovedCount = scenes.length - approvedCount;
      if (
        !confirm(
          `Only approved scenes will be rendered. ${unapprovedCount} scenes are currently unapproved. Continue rendering approved scenes?`
        )
      ) {
        return;
      }
    }
    setIsBatchRendering(true);
    setBatchError(null);
    const scenesToRender = scenes.filter((s) => s.approved && !s.renderedVideo);
    if (scenesToRender.length === 0) {
      setBatchError('No approved pending scenes to render.');
      setIsBatchRendering(false);
      return;
    }
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      if (scene.approved && !scene.renderedVideo) {
        setRenderingIndex(i);
        setScenes((prev) =>
          prev.map((s) => (s.id === scene.id ? { ...s, status: 'rendering' } : s))
        );
        try {
          const fullPrompt = [
            scene.startPrompt || scene.prompt,
            scene.motionPrompt ? `Motion: ${scene.motionPrompt}` : '',
            scene.landingPrompt ? `Landing: ${scene.landingPrompt}` : '',
            `Camera: ${scene.cameraMovement}`,
            scene.outgoingDirection ? `Exit: ${scene.outgoingDirection}` : '',
            scene.incomingDirection ? `Entry: ${scene.incomingDirection}` : '',
          ].filter(Boolean).join('. ');
          const options: any = {
            modelDisplayName: scene.modelDisplayName || 'Omni 1.2 Flash',
            prompt: fullPrompt,
            durationSeconds: scene.durationSeconds,
            aspectRatio: scene.aspectRatio,
            resolution: scene.resolution,
          };
          const startMediaId = scene.firstFrame?.mediaId || scene.keyframe?.mediaId;
          const landingMediaId = scene.lastFrame?.mediaId;
          if (startMediaId) {
            options.firstFrameImageMediaId = startMediaId;
            if (landingMediaId) {
              options.lastFrameImageMediaId = landingMediaId;
            }
          }
          const res = await Flow.generate.video(options);
          setScenes((prev) =>
            prev.map((s) =>
              s.id === scene.id
                ? {
                    ...s,
                    status: 'completed',
                    renderedVideo: {
                      mediaId: res.mediaId,
                      base64: res.base64,
                      mimeType: res.mimeType,
                      durationSeconds: scene.durationSeconds,
                    },
                  }
                : s
            )
          );
        } catch (err: any) {
          setScenes((prev) =>
            prev.map((s) =>
              s.id === scene.id
                ? { ...s, status: 'error', errorMessage: err?.message || 'Render failed' }
                : s
            )
          );
        }
      }
    }
    setIsBatchRendering(false);
    setRenderingIndex(null);
    setActiveTab('timeline'); // Switch to sequence timeline on finish!
  };
  return (
    <div className="flex flex-col h-full bg-[#0b0b0f] text-slate-100 font-sans overflow-hidden">
      {/* Top Studio Control Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 bg-[#14141c] border-b border-[#232332] shrink-0">
        {/* Left Title & Status Pills */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
              <Clapperboard size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black uppercase tracking-wider text-white font-['Bebas_Neue',sans-serif]">
                  Director Cut Studio
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {scenes.length} Scenes
                </span>
              </div>
            </div>
          </div>
          <div className="hidden lg:flex items-center gap-2 pl-4 border-l border-slate-800 text-xs font-mono">
            <span className="text-slate-400">Approved:</span>
            <span
              className={`font-bold ${
                isAllApproved ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {approvedCount}/{scenes.length}
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400">Rendered:</span>
            <span className="text-cyan-400 font-bold">{renderedCount}</span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400">Cut Duration:</span>
            <span className="text-slate-200">{totalDuration}s</span>
          </div>
        </div>
        {/* Right Quick Action Triggers */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-slate-700 transition-colors"
          >
            <FileText size={14} className="text-amber-400" /> Bulk Importer / JSON
          </button>
          <button
            onClick={() => setIsBulkMediaOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-slate-700 transition-colors"
          >
            <Images size={14} className="text-cyan-400" /> Auto-Match Media
          </button>
          <button
            onClick={() => setIsIntroOpen(true)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
            title="About Production Pipeline"
          >
            <HelpCircle size={16} />
          </button>
          {isAllApproved ? (
            <button
              onClick={handleStartBatchRender}
              disabled={isBatchRendering}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-400 hover:to-rose-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-amber-500/20 active:scale-95 transition-all"
            >
              {isBatchRendering ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Rendering Cut...
                </>
              ) : (
                <>
                  <Video size={15} /> Render Director's Cut
                </>
              )}
            </button>
          ) : (
            <button
              onClick={() => handleApproveAll(true)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md active:scale-95 transition-all"
            >
              <ShieldCheck size={15} /> Approve All {scenes.length} Scenes
            </button>
          )}
        </div>
      </header>
      {/* Primary Pipeline Stage Tabs */}
      <nav className="flex items-center px-6 bg-[#101017] border-b border-[#232332] overflow-x-auto shrink-0">
        <button
          onClick={() => setActiveTab('editor')}
          className={`flex items-center gap-2 px-4 py-3 font-medium text-xs border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'editor'
              ? 'border-amber-500 text-amber-400 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Film size={15} /> 1. Script & Keyframes ({keyframesCount}/{scenes.length})
        </button>
        <button
          onClick={() => setActiveTab('approval')}
          className={`flex items-center gap-2 px-4 py-3 font-medium text-xs border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'approval'
              ? 'border-emerald-500 text-emerald-400 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <ShieldCheck size={15} /> 2. Approval Checklist ({approvedCount}/{scenes.length})
        </button>
        <button
          onClick={() => setActiveTab('render')}
          className={`flex items-center gap-2 px-4 py-3 font-medium text-xs border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'render'
              ? 'border-amber-500 text-amber-400 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Video size={15} /> 3. AI Render Queue ({renderedCount}/{scenes.length})
        </button>
        <button
          onClick={() => setActiveTab('timeline')}
          className={`flex items-center gap-2 px-4 py-3 font-medium text-xs border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'timeline'
              ? 'border-cyan-500 text-cyan-400 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Layers size={15} /> 4. Assembled Sequence & Export
        </button>
      </nav>
      {/* Main Workspace Area */}
      <main className="flex-1 overflow-y-auto min-h-0 bg-[#0c0c10]">
        {/* TAB 1: SCRIPT & KEYFRAMES EDITOR */}
        {activeTab === 'editor' && (
          <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-[#14141c] border border-[#232332]">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Film size={16} className="text-amber-400" /> Director's Scene List ({scenes.length} Clips)
                </h3>
                <p className="text-xs text-slate-400">
                  Configure prompts, camera movement, audio cues, and generate AI keyframes using <span className="text-amber-300">🍌 Nano Banana 2.1</span>.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsReconciliationOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/30 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm"
                  title="Autofill and reconcile chronological shot directions across all clips"
                >
                  <Sparkles size={14} className="text-purple-400" /> Complete Shot Directions
                </button>
                <button
                  onClick={handleBatchGenerateKeyframes}
                  className="px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center gap-1.5 transition-all"
                >
                  <Eye size={14} /> Auto-Frame Missing ({scenes.filter((s) => !s.firstFrame && !s.keyframe).length})
                </button>
                <button
                  onClick={handleAddScene}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Plus size={14} /> Add Scene
                </button>
              </div>
            </div>
            {/* Scene Cards List or Empty Slate Banner */}
            {scenes.length === 0 ? (
              <div className="p-10 rounded-2xl bg-[#14141c] border border-dashed border-[#2d2d3f] text-center space-y-5">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <Film size={32} />
                </div>
                <div className="max-w-md mx-auto space-y-2">
                  <h3 className="text-xl font-bold text-white">Your Script Panel is Clean & Ready</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Paste your entire custom script using the Bulk Importer below, add single shots manually, or load the sample 22-clip director's script.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => setIsImporterOpen(true)}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-2 shadow-lg active:scale-95 transition-all"
                  >
                    <FileText size={15} /> Open Bulk Importer
                  </button>
                  <button
                    onClick={handleAddScene}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs flex items-center gap-2 border border-slate-700"
                  >
                    <Plus size={15} /> Add Scene #1
                  </button>
                  <button
                    onClick={() => setScenes(SAMPLE_22_SCENES)}
                    className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 font-mono text-xs flex items-center gap-2 border border-amber-500/30"
                  >
                    <RotateCcw size={14} /> Load 22-Clip Demo Script
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {scenes.map((scene, idx) => (
                  <SceneCard
                    key={scene.id}
                    scene={scene}
                    isFirst={idx === 0}
                    isLast={idx === scenes.length - 1}
                    onUpdate={handleUpdateScene}
                    onDelete={handleDeleteScene}
                    onMove={handleMoveScene}
                    onRenderSingle={handleRenderSingleScene}
                    onPreviewVideo={(url, title) => setPreviewVideoUrl({ url, title })}
                  />
                ))}
              </div>
            )}
          </div>
        )}
        {/* TAB 2: APPROVAL CHECKLIST */}
        {activeTab === 'approval' && (
          <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-6">
            <div className="p-6 rounded-2xl bg-[#14141c] border border-[#232332] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    <ShieldCheck size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">Director Approval Gate</h3>
                    <p className="text-xs text-slate-400">
                      Rendering begins strictly after all target scenes are reviewed and approved.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => handleApproveAll(!isAllApproved)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                    isAllApproved
                      ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 shadow-md'
                  }`}
                >
                  {isAllApproved ? 'Unapprove All' : 'Approve All Shots'}
                </button>
              </div>
              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-300">Approval Progress:</span>
                  <span className="text-emerald-400 font-bold">
                    {Math.round((approvedCount / (scenes.length || 1)) * 100)}% ({approvedCount}/{scenes.length} Scenes)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
                    style={{ width: `${(approvedCount / (scenes.length || 1)) * 100}%` }}
                  />
                </div>
              </div>
            </div>
            {/* List of Approval Items */}
            <div className="space-y-2">
              {scenes.map((scene) => (
                <div
                  key={scene.id}
                  className={`p-4 rounded-xl border flex items-center justify-between gap-4 transition-all ${
                    scene.approved
                      ? 'bg-[#141916] border-emerald-500/40'
                      : 'bg-[#14141c] border-[#232332]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-amber-400 min-w-8">
                      #{String(scene.sceneNumber).padStart(2, '0')}
                    </span>
                    <div>
                      <h4 className="text-sm font-semibold text-white">{scene.title}</h4>
                      <p className="text-xs text-slate-400 font-mono">
                        {scene.cameraMovement} • {scene.durationSeconds}s • {scene.setting} {scene.timeOfDay}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleUpdateScene({ ...scene, approved: !scene.approved })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      scene.approved
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {scene.approved ? (
                      <>
                        <CheckCircle2 size={14} /> Approved & Locked
                      </>
                    ) : (
                      <>
                        <Lock size={14} /> Approve Scene
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
            {/* Launch Render button */}
            <div className="pt-2 text-center">
              <button
                onClick={handleStartBatchRender}
                disabled={approvedCount === 0 || isBatchRendering}
                className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-rose-500 to-cyan-500 text-white font-extrabold text-sm uppercase tracking-wider shadow-xl shadow-amber-500/20 hover:opacity-95 disabled:opacity-30 transition-all"
              >
                Proceed to AI Batch Render ({approvedCount} Scenes)
              </button>
            </div>
          </div>
        )}
        {/* TAB 3: AI RENDER QUEUE */}
        {activeTab === 'render' && (
          <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-6">
            <div className="p-6 rounded-2xl bg-[#14141c] border border-[#232332] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30 mb-1">
                    AI Video Engine: Omni 1.2 Flash
                  </div>
                  <h3 className="text-xl font-extrabold text-white">Production Batch Render Queue</h3>
                </div>
                <button
                  onClick={handleStartBatchRender}
                  disabled={isBatchRendering}
                  className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-2 shadow-lg active:scale-95 transition-all"
                >
                  {isBatchRendering ? (
                    <>
                      <Loader2 size={15} className="animate-spin" /> Rendering...
                    </>
                  ) : (
                    <>
                      <Play size={15} fill="currentColor" /> Start AI Render Sequence
                    </>
                  )}
                </button>
              </div>
              {batchError && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="text-rose-400 shrink-0" />
                  <span>{batchError}</span>
                </div>
              )}
            </div>
            {/* Queue Table */}
            <div className="space-y-3">
              {scenes.map((scene, idx) => (
                <div
                  key={scene.id}
                  className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4 ${
                    scene.status === 'completed'
                      ? 'bg-[#121915] border-emerald-500/30'
                      : scene.status === 'rendering'
                      ? 'bg-[#1f1b13] border-amber-500/50 shadow-md shadow-amber-500/10'
                      : scene.status === 'error'
                      ? 'bg-[#1d1214] border-rose-500/40'
                      : 'bg-[#14141c] border-[#232332]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-slate-300 min-w-8">
                      #{String(scene.sceneNumber).padStart(2, '0')}
                    </span>
                    <div>
                      <h4 className="text-sm font-semibold text-white">{scene.title}</h4>
                      <p className="text-xs text-slate-400 font-mono">
                        {scene.cameraMovement} • {scene.durationSeconds}s •{' '}
                        <span className={scene.approved ? 'text-emerald-400' : 'text-amber-400'}>
                          {scene.approved ? 'Approved' : 'Unapproved'}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-mono font-bold uppercase ${
                        scene.status === 'completed'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : scene.status === 'rendering'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse'
                          : scene.status === 'error'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}
                    >
                      {scene.status}
                    </span>
                    <button
                      onClick={() => handleRenderSingleScene(scene)}
                      disabled={scene.status === 'rendering' || !scene.approved}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white font-medium text-xs border border-slate-700"
                    >
                      {scene.renderedVideo ? 'Re-render' : 'Render Shot'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* TAB 4: ASSEMBLED TIMELINE PLAYER */}
        {activeTab === 'timeline' && (
          <TimelinePlayer
            scenes={scenes}
            onSelectSceneForEdit={(id) => {
              setActiveTab('render');
            }}
          />
        )}
      </main>
      {/* Intro Modal */}
      <IntroModal
        isOpen={isIntroOpen}
        onClose={() => setIsIntroOpen(false)}
        totalScenes={scenes.length}
      />
      {/* Batch Script Importer Modal */}
      {isImporterOpen && (
        <BatchScriptImporter
          scenes={scenes}
          onSetScenes={(newScenes) => {
            setScenes(newScenes);
          }}
          onResetDefault={() => setScenes(SAMPLE_22_SCENES)}
          onClose={() => setIsImporterOpen(false)}
        />
      )}
      {/* Bulk Media Auto-Matcher Modal */}
      <BulkMediaMatcherModal
        isOpen={isBulkMediaOpen}
        scenes={scenes}
        onApplyMatches={(matchedScenes) => setScenes(matchedScenes)}
        onClose={() => setIsBulkMediaOpen(false)}
      />
      {/* Shot Direction Autofill & Reconciliation Modal */}
      <ShotDirectionReconciliationModal
        isOpen={isReconciliationOpen}
        scenes={scenes}
        onApplyReconciliation={(reconciledScenes) => setScenes(reconciledScenes)}
        onClose={() => setIsReconciliationOpen(false)}
      />
      {/* Video Preview Modal */}
      {previewVideoUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="relative w-full max-w-3xl overflow-hidden rounded-2xl bg-[#141419] border border-[#272732]">
            <div className="flex items-center justify-between px-4 py-3 bg-[#181822] border-b border-[#272732]">
              <h4 className="font-semibold text-sm text-white">{previewVideoUrl.title}</h4>
              <button
                onClick={() => setPreviewVideoUrl(null)}
                className="p-1 text-slate-400 hover:text-white rounded"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-2 bg-black flex items-center justify-center">
              <video
                src={previewVideoUrl.url}
                controls
                autoPlay
                className="max-h-[75vh] w-full object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}