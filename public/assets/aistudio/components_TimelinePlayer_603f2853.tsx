import React, { useState, useRef, useEffect } from 'react';
import { Flow } from 'flow-sdk';
import { ScriptScene } from '../types';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCw,
  Download,
  Film,
  Lock,
  Volume2,
  Maximize2,
  Sparkles,
  CheckCircle2,
  Clock,
  Layers
} from 'lucide-react';
interface TimelinePlayerProps {
  scenes: ScriptScene[];
  onSelectSceneForEdit: (sceneId: string) => void;
}
export const TimelinePlayer: React.FC<TimelinePlayerProps> = ({
  scenes,
  onSelectSceneForEdit,
}) => {
  const renderedScenes = scenes.filter((s) => s.renderedVideo);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopSequence, setLoopSequence] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const activeScene = scenes[currentIdx] || scenes[0];
  const totalDuration = scenes.reduce((acc, s) => acc + s.durationSeconds, 0);
  const renderedCount = renderedScenes.length;
  // Auto play next video when video ends
  const handleVideoEnded = () => {
    if (currentIdx < scenes.length - 1) {
      setCurrentIdx((prev) => prev + 1);
    } else if (loopSequence) {
      setCurrentIdx(0);
    } else {
      setIsPlaying(false);
    }
  };
  // Toggle play/pause
  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };
  // Select clip
  const handleSelectClip = (index: number) => {
    setCurrentIdx(index);
    setIsPlaying(true);
  };
  useEffect(() => {
    if (videoRef.current && activeScene?.renderedVideo) {
      if (isPlaying) {
        videoRef.current.play().catch(() => setIsPlaying(false));
      }
    }
  }, [currentIdx]);
  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!playerContainerRef.current) return;
    if (!document.fullscreenElement) {
      playerContainerRef.current.requestFullscreen().catch(console.error);
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(console.error);
      setIsFullscreen(false);
    }
  };
  // Download individual clip
  const handleDownloadSingleClip = async (scene: ScriptScene) => {
    if (!scene.renderedVideo) return;
    try {
      await Flow.download({
        base64: scene.renderedVideo.base64,
        mimeType: scene.renderedVideo.mimeType as any,
        filename: `scene_${String(scene.sceneNumber).padStart(2, '0')}_${scene.title.replace(/\s+/g, '_')}.mp4`,
      });
    } catch (err: any) {
      console.error('Download error:', err);
    }
  };
  // Download all rendered clips
  const handleDownloadAllClips = async () => {
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i];
      if (sc.renderedVideo) {
        await Flow.download({
          base64: sc.renderedVideo.base64,
          mimeType: sc.renderedVideo.mimeType as any,
          filename: `director_cut_shot_${String(sc.sceneNumber).padStart(2, '0')}.mp4`,
        });
      }
    }
  };
  return (
    <div className="flex flex-col h-full bg-[#0d0d12] text-slate-100 overflow-hidden">
      {/* Upper Section: Main Video Viewport */}
      <div
        ref={playerContainerRef}
        className="relative flex-1 bg-black flex items-center justify-center overflow-hidden min-h-[300px] group"
      >
        {activeScene && activeScene.renderedVideo ? (
          <video
            ref={videoRef}
            src={`data:${activeScene.renderedVideo.mimeType};base64,${activeScene.renderedVideo.base64}`}
            onEnded={handleVideoEnded}
            controls={false}
            autoPlay={isPlaying}
            className="w-full h-full object-contain max-h-[65vh]"
          />
        ) : activeScene && activeScene.keyframe ? (
          <div className="relative w-full h-full flex items-center justify-center">
            <img
              src={`data:${activeScene.keyframe.mimeType};base64,${activeScene.keyframe.base64}`}
              alt={activeScene.title}
              className="w-full h-full object-contain opacity-70 blur-[1px]"
            />
            <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center p-6 text-center space-y-3">
              <div className="p-3 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/40">
                <Film size={32} />
              </div>
              <h4 className="text-lg font-bold text-white">Scene #{activeScene.sceneNumber} Not Yet Rendered</h4>
              <p className="text-xs text-slate-300 max-w-md">
                This scene is locked with keyframe artwork ready for AI video generation.
              </p>
              <button
                onClick={() => onSelectSceneForEdit(activeScene.id)}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-all"
              >
                Go to Render Queue
              </button>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center space-y-2">
            <Film size={40} className="mx-auto text-slate-700" />
            <p className="text-slate-400 text-sm">Select or approve scenes to start sequence preview</p>
          </div>
        )}
        {/* Video Overlay HUD */}
        {activeScene && (
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/70 backdrop-blur-md border border-white/10 text-xs font-mono">
              <span className="text-amber-400 font-bold">
                SHOT {String(activeScene.sceneNumber).padStart(2, '0')}/{scenes.length}
              </span>
              <span className="text-slate-400">|</span>
              <span className="text-white font-medium">{activeScene.title}</span>
              <span className="text-slate-400">|</span>
              <span className="text-cyan-400">{activeScene.cameraMovement}</span>
              {activeScene.transition && (
                <>
                  <span className="text-slate-400">|</span>
                  <span className="text-amber-300">⚡ {activeScene.transition}</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2 pointer-events-auto">
              {activeScene.renderedVideo && (
                <button
                  onClick={() => handleDownloadSingleClip(activeScene)}
                  className="p-2 rounded-xl bg-black/70 hover:bg-slate-800 text-white border border-white/10 transition-colors"
                  title="Download Current Clip"
                >
                  <Download size={15} />
                </button>
              )}
              <button
                onClick={toggleFullscreen}
                className="p-2 rounded-xl bg-black/70 hover:bg-slate-800 text-white border border-white/10 transition-colors"
                title="Toggle Fullscreen"
              >
                <Maximize2 size={15} />
              </button>
            </div>
          </div>
        )}
        {/* Audio Cue overlay at bottom of viewport */}
        {activeScene && activeScene.audioCue && (
          <div className="absolute bottom-4 left-4 max-w-lg px-3 py-1.5 rounded-xl bg-black/75 backdrop-blur-md border border-indigo-500/30 text-xs text-indigo-300 flex items-center gap-2 pointer-events-none">
            <Volume2 size={14} className="shrink-0 text-indigo-400" />
            <span className="truncate">{activeScene.audioCue}</span>
          </div>
        )}
      </div>
      {/* Middle Section: Sequence Playback Controls */}
      <div className="px-6 py-3 bg-[#13131a] border-t border-b border-[#232332] flex flex-wrap items-center justify-between gap-4">
        {/* Left Stats */}
        <div className="flex items-center gap-4 text-xs font-mono">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <CheckCircle2 size={15} />
            <span>
              {renderedCount}/{scenes.length} Rendered
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-400">
            <Clock size={15} />
            <span>Total: {totalDuration}s</span>
          </div>
        </div>
        {/* Center Transport Controls */}
        <div className="flex items-center gap-3">
          <button
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((prev) => Math.max(0, prev - 1))}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white"
            title="Previous Scene"
          >
            <SkipBack size={18} />
          </button>
          <button
            onClick={togglePlay}
            disabled={!activeScene?.renderedVideo}
            className="w-11 h-11 rounded-2xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 flex items-center justify-center font-bold shadow-lg shadow-amber-500/20 active:scale-95 transition-all"
            title={isPlaying ? 'Pause' : 'Play Continuous Sequence'}
          >
            {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
          </button>
          <button
            disabled={currentIdx === scenes.length - 1}
            onClick={() => setCurrentIdx((prev) => Math.min(scenes.length - 1, prev + 1))}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white"
            title="Next Scene"
          >
            <SkipForward size={18} />
          </button>
          <button
            onClick={() => setLoopSequence(!loopSequence)}
            className={`p-2 rounded-xl border transition-colors ${
              loopSequence
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
            title="Toggle Loop Cut"
          >
            <RotateCw size={16} />
          </button>
        </div>
        {/* Right Batch Download */}
        <button
          onClick={handleDownloadAllClips}
          disabled={renderedCount === 0}
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md"
        >
          <Download size={14} /> Export All Clips ({renderedCount})
        </button>
      </div>
      {/* Bottom Section: Multi-Track Timeline Strip */}
      <div className="p-4 bg-[#0a0a0e] overflow-x-auto space-y-2">
        <div className="flex items-center justify-between text-xs font-mono text-slate-400 px-1">
          <span className="flex items-center gap-1.5 text-slate-300 font-semibold">
            <Layers size={14} className="text-amber-400" /> Director Sequence Track ({scenes.length} Scenes)
          </span>
          <span>Click any scene block to jump</span>
        </div>
        {/* Timeline Grid Strip */}
        <div className="grid grid-flow-col auto-cols-[minmax(100px,1fr)] gap-1.5 min-w-full pb-2">
          {scenes.map((scene, idx) => {
            const isActive = idx === currentIdx;
            const isRendered = Boolean(scene.renderedVideo);
            const isApproved = scene.approved;
            return (
              <button
                key={scene.id}
                onClick={() => handleSelectClip(idx)}
                className={`group relative p-2.5 rounded-xl border text-left transition-all overflow-hidden ${
                  isActive
                    ? 'bg-amber-500/20 border-amber-500 ring-2 ring-amber-500/30'
                    : isRendered
                    ? 'bg-[#141d18] border-emerald-500/40 hover:border-emerald-400'
                    : isApproved
                    ? 'bg-[#181822] border-indigo-500/40 hover:border-indigo-400'
                    : 'bg-[#111116] border-[#222230] opacity-75 hover:opacity-100'
                }`}
              >
                {/* Number & Approval tag */}
                <div className="flex items-center justify-between mb-1">
                  <span className="font-mono text-[10px] font-bold text-slate-300">
                    #{String(scene.sceneNumber).padStart(2, '0')}
                  </span>
                  {isRendered ? (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400" />
                  ) : isApproved ? (
                    <span className="w-2 h-2 rounded-full bg-indigo-400" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-slate-600" />
                  )}
                </div>
                {/* Title */}
                <p className="text-[11px] font-semibold text-white truncate">{scene.title}</p>
                <p className="text-[9px] text-slate-400 font-mono mt-0.5">
                  {scene.durationSeconds}s • {scene.cameraMovement.split(' ')[0]}
                </p>
                {/* Active Highlight Marker */}
                {isActive && (
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-amber-400 animate-pulse" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};