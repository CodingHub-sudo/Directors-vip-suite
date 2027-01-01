import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  Film,
  Maximize2,
  Mic,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Volume2,
} from 'lucide-react';
import type { ContinuityBible, DirectorScene } from '../types';
import { buildRenderPrompt, downloadTextFile, formatShortTime } from '../utils/studioEngine';
import { playbackDurationSeconds } from '../utils/playbackTiming';

interface SequencePlayerProps {
  scenes: DirectorScene[];
  continuityBible: ContinuityBible;
  onEditScene: (sceneId: string) => void;
}

export const SequencePlayer: React.FC<SequencePlayerProps> = ({
  scenes,
  continuityBible,
  onEditScene,
}) => {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopSequence, setLoopSequence] = useState(true);
  const [simElapsed, setSimElapsed] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);

  const safeIdx = Math.min(currentIdx, Math.max(0, scenes.length - 1));
  const activeScene = scenes[safeIdx];
  const totalDuration = scenes.reduce((acc, s) => acc + s.durationSeconds, 0);
  const renderedCount = scenes.filter((s) => Boolean(s.previewVideo)).length;

  const advanceClip = () => {
    if (safeIdx < scenes.length - 1) {
      setCurrentIdx(safeIdx + 1);
      setSimElapsed(0);
    } else if (loopSequence) {
      setCurrentIdx(0);
      setSimElapsed(0);
    } else {
      setIsPlaying(false);
    }
  };

  useEffect(() => {
    setSimElapsed(0);
    if (videoRef.current && activeScene?.previewVideo) {
      if (isPlaying) {
        videoRef.current.play().catch(() => setIsPlaying(false));
      } else {
        videoRef.current.pause();
      }
    }
  }, [safeIdx, activeScene?.previewVideo, isPlaying]);

  // Optical motion-bridge playback timer when active clip has no rendered video
  useEffect(() => {
    if (!isPlaying || !activeScene || activeScene.previewVideo) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
      return;
    }

    const duration = playbackDurationSeconds(activeScene.durationSeconds);
    const tick = (now: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = now;
      const dt = (now - lastFrameRef.current) / 1000;
      lastFrameRef.current = now;

      setSimElapsed((prev) => {
        const next = prev + dt;
        if (next >= duration) {
          advanceClip();
          return 0;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, safeIdx, activeScene?.id, activeScene?.previewVideo, loopSequence]);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleExportAssemblyManifest = () => {
    const manifest = {
      project: continuityBible,
      totalDurationSeconds: totalDuration,
      sequence: scenes.map((s) => ({
        clip: s.sceneNumber,
        title: s.title,
        durationSeconds: s.durationSeconds,
        aspectRatio: s.aspectRatio,
        lipSync: s.lipSync,
        audioCue: s.audioCue,
        transition: s.transition,
        renderModel: s.renderModel,
        compiledPrompt: buildRenderPrompt(s, continuityBible),
      })),
    };
    downloadTextFile(
      JSON.stringify(manifest, null, 2),
      `${continuityBible.projectTitle.toLowerCase().replace(/\s+/g, '_')}_assembly.json`,
      'application/json'
    );
  };

  if (!activeScene) {
    return (
      <div className="dcs-carbon-card py-16 text-center space-y-2">
        <Film size={28} className="mx-auto text-slate-500" />
        <p className="text-sm text-slate-300 m-0">No clips in sequence yet.</p>
      </div>
    );
  }

  const progress = activeScene.durationSeconds
    ? Math.min(1, simElapsed / activeScene.durationSeconds)
    : 0;
  const blend =
    activeScene.startAsset && activeScene.landingAsset
      ? Math.max(0, Math.min(1, (progress - 0.25) / 0.5))
      : activeScene.landingAsset && !activeScene.startAsset
      ? 1
      : 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Main Sequence Viewport */}
      <div className="titanium-grain rounded-[10px] p-3 flex flex-col gap-3">
        <div
          ref={containerRef}
          className="relative w-full aspect-video max-h-[60vh] bg-[#04060a] rounded-[6px] border border-white/10 overflow-hidden flex items-center justify-center"
        >
          <div
            className="dcs-composition-frame"
            data-aspect={activeScene.aspectRatio || '16:9'}
          >
            {activeScene.previewVideo ? (
              <video
                ref={videoRef}
                src={activeScene.previewVideo.url}
                onEnded={advanceClip}
                playsInline
                className="w-full h-full object-contain"
              />
            ) : activeScene.startAsset || activeScene.landingAsset ? (
              <div className="relative w-full h-full overflow-hidden bg-black">
                {activeScene.startAsset && (
                  <img
                    src={activeScene.startAsset.url}
                    alt={activeScene.title}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover will-change-transform"
                    style={{
                      opacity: 1 - blend,
                      transform: `scale(${(1 + progress * 0.1).toFixed(4)})`,
                    }}
                  />
                )}
                {activeScene.landingAsset && (
                  <img
                    src={activeScene.landingAsset.url}
                    alt={activeScene.title}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover will-change-transform"
                    style={{
                      opacity: blend,
                      transform: `scale(${(1 + progress * 0.1).toFixed(4)})`,
                    }}
                  />
                )}
              </div>
            ) : (
              <div className="p-8 text-center space-y-2 max-w-md">
                <Film size={28} className="mx-auto text-slate-600" />
                <p className="text-sm font-semibold text-white m-0">
                  Clip {String(activeScene.sceneNumber).padStart(2, '0')} · {activeScene.title}
                </p>
                <p className="text-xs text-slate-400 m-0">
                  {activeScene.connectionPrompt || 'No frame or video clip loaded yet.'}
                </p>
              </div>
            )}
          </div>

          {/* Top Scrim HUD */}
          <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 via-black/35 to-transparent px-4 pt-3 pb-6 flex items-center justify-between gap-3 pointer-events-none">
            <div className="font-studio-mono text-xs text-slate-200 truncate">
              SHOT {String(activeScene.sceneNumber).padStart(2, '0')}/{scenes.length} ·{' '}
              {activeScene.title} · {activeScene.cameraMovement} ·{' '}
              {activeScene.transition.type}
            </div>
            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                type="button"
                className="dcs-btn dcs-btn-sm"
                onClick={() => onEditScene(activeScene.id)}
              >
                <Edit3 size={13} />
                <span>Edit Shot</span>
              </button>
              <button
                type="button"
                className="dcs-btn dcs-btn-sm dcs-btn-icon"
                onClick={toggleFullscreen}
                title="Fullscreen"
                aria-label="Toggle fullscreen"
              >
                <Maximize2 size={13} />
              </button>
            </div>
          </div>

          {/* Bottom Scrim Audio & Handoff HUD */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pt-6 pb-3 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
            <div className="flex items-center gap-2 text-xs text-slate-100 min-w-0">
              {activeScene.lipSync ? (
                <Mic size={14} className="text-amber-400 shrink-0" />
              ) : (
                <Volume2 size={14} className="text-slate-400 shrink-0" />
              )}
              <span className="truncate">
                {activeScene.audioCue || 'No audio cue assigned'}
              </span>
            </div>
            <span className="font-studio-mono text-[11px] text-slate-300 shrink-0">
              {activeScene.lipSync ? 'VOCAL LIP-SYNC' : 'INSTRUMENTAL'} ·{' '}
              {activeScene.aspectRatio}
            </span>
          </div>
        </div>

        {/* Transport Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="font-studio-mono text-xs text-slate-400">
            {renderedCount}/{scenes.length} Rendered Video · Total {formatShortTime(totalDuration)}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => setCurrentIdx(Math.max(0, safeIdx - 1))}
              className="dcs-btn dcs-btn-sm dcs-btn-icon"
              aria-label="Previous shot"
            >
              <SkipBack size={14} />
            </button>

            <button
              type="button"
              onClick={() => setIsPlaying((prev) => !prev)}
              className="dcs-btn dcs-btn-primary px-5"
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              <span>{isPlaying ? 'Pause Sequence' : 'Play Sequence'}</span>
            </button>

            <button
              type="button"
              disabled={safeIdx === scenes.length - 1}
              onClick={() => setCurrentIdx(Math.min(scenes.length - 1, safeIdx + 1))}
              className="dcs-btn dcs-btn-sm dcs-btn-icon"
              aria-label="Next shot"
            >
              <SkipForward size={14} />
            </button>

            <button
              type="button"
              aria-pressed={loopSequence}
              onClick={() => setLoopSequence((prev) => !prev)}
              className={`dcs-btn dcs-btn-sm ${loopSequence ? 'dcs-btn-primary' : ''}`}
            >
              <Repeat size={13} />
              <span>Loop</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportAssemblyManifest}
            className="dcs-btn dcs-btn-sm"
          >
            <Download size={13} />
            <span>Export Assembly JSON</span>
          </button>
        </div>
      </div>

      {/* Multi-Track Sequence Strip */}
      <div className="dcs-carbon-card space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-200 m-0">
            Director Sequence Track ({scenes.length} Clips)
          </h3>
          <span className="font-studio-mono text-[11px] text-slate-400">
            Click any block to jump playhead
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {scenes.map((scene, idx) => {
            const isActive = idx === safeIdx;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => {
                  setCurrentIdx(idx);
                  setIsPlaying(true);
                }}
                className={`p-3 rounded-[6px] border text-left transition-colors ${
                  isActive
                    ? 'bg-blue-500/15 border-blue-400/70'
                    : 'bg-[#080b12] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between font-studio-mono text-[11px] text-slate-400 mb-1">
                  <span>CLIP {String(scene.sceneNumber).padStart(2, '0')}</span>
                  <span>
                    {scene.durationSeconds}s · {scene.previewVideo ? 'Video' : 'Bridge'}
                  </span>
                </div>
                <p className="text-xs font-semibold text-white truncate m-0">
                  {scene.title}
                </p>
                <p className="text-[11px] text-slate-400 truncate mt-1 m-0">
                  {scene.transition.type} → {scene.transition.outgoingDirection || 'Standard exit'}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
