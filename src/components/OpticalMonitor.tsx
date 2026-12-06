import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Grid3X3,
  Mic,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Upload,
  VolumeX,
  X,
} from 'lucide-react';
import type { DirectorScene, MonitorMode } from '../types';
import { formatTimecode } from '../utils/studioEngine';

const PREVIEW_TABS: MonitorMode[] = ['A', 'Preview', 'C'];

interface OpticalMonitorProps {
  scene: DirectorScene;
  mode: MonitorMode;
  onModeChange: (mode: MonitorMode) => void;
  onUploadPreviewVideo: (file: File) => void;
  onClearPreviewVideo: () => void;
}

function getCameraMotionTransform(movement: string, progress: number): string {
  const p = Math.max(0, Math.min(1, progress));
  const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;

  switch (movement) {
    case 'Slow Dolly Push-In':
      return `scale(${(1 + ease * 0.14).toFixed(4)})`;
    case 'Dynamic Handheld Push-In': {
      const jitterX = Math.sin(p * Math.PI * 10) * 1.4;
      const jitterY = Math.cos(p * Math.PI * 8) * 1.1;
      return `translate3d(${jitterX.toFixed(2)}px, ${jitterY.toFixed(2)}px, 0) scale(${(1.03 + ease * 0.15).toFixed(4)})`;
    }
    case 'Steadicam Tracking':
      return `translate3d(${(-2.5 + ease * 5).toFixed(2)}%, 0, 0) scale(${(1.06 + ease * 0.05).toFixed(4)})`;
    case 'Sweeping Orbital Move':
      return `translate3d(${(3 - ease * 6).toFixed(2)}%, ${(Math.sin(p * Math.PI) * -1.5).toFixed(2)}%, 0) scale(1.09)`;
    case 'Slow Pullback':
      return `scale(${(1.15 - ease * 0.14).toFixed(4)})`;
    case 'Crane / Jib Up':
      return `translate3d(0, ${(3 - ease * 6).toFixed(2)}%, 0) scale(1.08)`;
    case 'Whip Pan': {
      const pan = ease < 0.7 ? ease * 1.5 : 1.05 + (ease - 0.7) * 18;
      return `translate3d(${(-pan).toFixed(2)}%, 0, 0) scale(1.12)`;
    }
    default:
      return `scale(${(1 + ease * 0.025).toFixed(4)})`;
  }
}

export const OpticalMonitor: React.FC<OpticalMonitorProps> = ({
  scene,
  mode,
  onModeChange,
  onUploadPreviewVideo,
  onClearPreviewVideo,
}) => {
  const monitorId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isLooping, setIsLooping] = useState(true);
  const [showReticle, setShowReticle] = useState(false);

  // Real video playback state
  const [videoReady, setVideoReady] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoElapsed, setVideoElapsed] = useState(0);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [videoError, setVideoError] = useState('');

  // Simulated A -> B -> C optical motion-bridge playback state
  const [simPlaying, setSimPlaying] = useState(false);
  const [simElapsed, setSimElapsed] = useState(0);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);

  const hasVideo = mode === 'Preview' && Boolean(scene.previewVideo?.url);
  const hasOpticalBridge =
    mode === 'Preview' && !hasVideo && Boolean(scene.startAsset || scene.landingAsset);

  // Reset playback clocks when switching clips or preview modes
  useEffect(() => {
    setSimPlaying(false);
    setSimElapsed(0);
    setVideoReady(false);
    setVideoPlaying(false);
    setVideoElapsed(0);
    setVideoDuration(null);
    setVideoError('');
  }, [scene.id, scene.previewVideo?.url, mode]);

  // Optical bridge animation loop
  useEffect(() => {
    if (!simPlaying || !hasOpticalBridge) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
      return;
    }

    const total = Math.max(1, scene.durationSeconds || 5);

    const step = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const delta = (now - lastFrameRef.current) / 1000;
      lastFrameRef.current = now;

      setSimElapsed((prev) => {
        const next = prev + delta;
        if (next >= total) {
          if (isLooping) {
            return next % total;
          }
          setSimPlaying(false);
          return total;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
    };
  }, [simPlaying, hasOpticalBridge, scene.durationSeconds, isLooping]);

  const totalDuration = hasVideo
    ? Number.isFinite(videoDuration) && videoDuration !== null
      ? videoDuration
      : scene.durationSeconds
    : scene.durationSeconds;

  const currentElapsed = hasVideo ? videoElapsed : simElapsed;
  const progress = totalDuration > 0 ? Math.min(1, currentElapsed / totalDuration) : 0;

  const isPlaying = hasVideo ? videoPlaying : simPlaying;
  const canPlay = (hasVideo && videoReady && !videoError) || hasOpticalBridge;

  async function handleTogglePlay() {
    if (hasVideo) {
      const video = videoRef.current;
      if (!video || !videoReady) return;
      if (!video.paused) {
        video.pause();
        return;
      }
      try {
        await video.play();
      } catch {
        setVideoPlaying(false);
        setVideoError('Unable to start playback for this media file.');
      }
      return;
    }

    if (hasOpticalBridge) {
      if (simElapsed >= totalDuration) {
        setSimElapsed(0);
      }
      setSimPlaying((prev) => !prev);
    }
  }

  function handleScrub(value: number) {
    if (hasVideo && videoRef.current) {
      videoRef.current.currentTime = value;
      setVideoElapsed(value);
    } else if (hasOpticalBridge) {
      setSimElapsed(value);
    }
  }

  function handleTabKeyDown(e: React.KeyboardEvent, idx: number) {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % PREVIEW_TABS.length;
    if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + PREVIEW_TABS.length) % PREVIEW_TABS.length;
    if (e.key === 'Home') nextIdx = 0;
    if (e.key === 'End') nextIdx = PREVIEW_TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      onModeChange(PREVIEW_TABS[nextIdx]);
      tabRefs.current[nextIdx]?.focus();
    }
  }

  // Blend opacity between A and C during Optical Motion-Bridge Preview
  const blendFactor =
    scene.startAsset && scene.landingAsset
      ? Math.max(0, Math.min(1, (progress - 0.28) / 0.44))
      : scene.landingAsset && !scene.startAsset
      ? 1
      : 0;

  const motionTransform = getCameraMotionTransform(scene.cameraMovement, progress);

  const stageLabel =
    mode === 'A'
      ? 'A · START'
      : mode === 'C'
      ? 'C · LANDING'
      : hasVideo
      ? 'RENDERED CLIP'
      : progress < 0.3
      ? 'A · START'
      : progress > 0.72
      ? 'C · LANDING'
      : 'B · CONNECTION';

  return (
    <div className="titanium-grain rounded-[10px] p-3 flex flex-col gap-2.5">
      {/* Top Optical Switcher Row */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-studio-mono text-[11px] text-slate-300 tracking-wide whitespace-nowrap">
          {scene.aspectRatio} · {stageLabel}
        </span>

        <div
          className="dcs-preview-tabs"
          role="tablist"
          aria-label="Monitor preview mode"
        >
          {PREVIEW_TABS.map((tab, idx) => {
            const isSelected = mode === tab;
            return (
              <button
                key={tab}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`${monitorId}-${tab}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={monitorId}
                tabIndex={isSelected ? 0 : -1}
                className={`dcs-preview-tab ${isSelected ? 'active' : ''}`}
                onClick={() => onModeChange(tab)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
              >
                {tab}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className={`dcs-btn dcs-btn-sm dcs-btn-icon ${showReticle ? 'dcs-btn-primary' : ''}`}
          title="Toggle optical safe-area reticle"
          aria-pressed={showReticle}
          onClick={() => setShowReticle((prev) => !prev)}
        >
          <Grid3X3 size={14} />
        </button>
      </div>

      {/* 16:9 Letterboxed Optical Viewport with Aspect-Locked Inner Frame */}
      <div
        className="dcs-viewport-16x9"
        role="tabpanel"
        id={monitorId}
        aria-labelledby={`${monitorId}-${mode}`}
      >
        <div
          className="dcs-composition-frame"
          data-aspect={scene.aspectRatio || '16:9'}
        >
          {videoError ? (
            <div className="p-4 text-center space-y-2">
              <p className="text-xs text-rose-400" role="alert">
                {videoError}
              </p>
              <button
                type="button"
                className="dcs-btn dcs-btn-sm"
                onClick={() => {
                  setVideoError('');
                  setVideoReady(false);
                }}
              >
                <RotateCcw size={13} /> Retry Preview
              </button>
            </div>
          ) : hasVideo && scene.previewVideo ? (
            <video
              ref={videoRef}
              src={scene.previewVideo.url}
              className="w-full h-full object-contain block"
              loop={isLooping}
              playsInline
              preload="auto"
              onLoadedMetadata={(e) => setVideoDuration(e.currentTarget.duration)}
              onCanPlay={() => setVideoReady(true)}
              onPlaying={() => setVideoPlaying(true)}
              onPause={() => setVideoPlaying(false)}
              onEnded={() => setVideoPlaying(false)}
              onTimeUpdate={(e) => setVideoElapsed(e.currentTarget.currentTime)}
              onError={() => {
                setVideoPlaying(false);
                setVideoReady(false);
                setVideoError('Preview clip failed to load.');
              }}
            />
          ) : mode === 'A' ? (
            scene.startAsset ? (
              scene.startAsset.kind === 'video' ? (
                <video
                  src={scene.startAsset.url}
                  className="w-full h-full object-cover"
                  autoPlay
                  loop
                  muted
                  playsInline
                />
              ) : (
                <img
                  src={scene.startAsset.url}
                  alt={`Clip ${scene.sceneNumber} Start Frame`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover block"
                />
              )
            ) : (
              <div className="p-4 text-center space-y-1">
                <p className="text-xs text-slate-400">No A · Start frame loaded</p>
                <p className="font-studio-mono text-[11px] text-slate-500">
                  {scene.aspectRatio} framing locked
                </p>
              </div>
            )
          ) : mode === 'C' ? (
            scene.landingAsset ? (
              scene.landingAsset.kind === 'video' ? (
                <video
                  src={scene.landingAsset.url}
                  className="w-full h-full object-cover"
                  autoPlay
                  loop
                  muted
                  playsInline
                />
              ) : (
                <img
                  src={scene.landingAsset.url}
                  alt={`Clip ${scene.sceneNumber} Landing Frame`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover block"
                />
              )
            ) : (
              <div className="p-4 text-center space-y-1">
                <p className="text-xs text-slate-400">No C · Landing frame loaded</p>
                <p className="font-studio-mono text-[11px] text-slate-500">
                  {scene.aspectRatio} framing locked
                </p>
              </div>
            )
          ) : hasOpticalBridge ? (
            <div className="relative w-full h-full overflow-hidden bg-black">
              {scene.startAsset && (
                <img
                  src={scene.startAsset.url}
                  alt={`Clip ${scene.sceneNumber} Start composition`}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover will-change-transform"
                  style={{
                    transform: motionTransform,
                    opacity: 1 - blendFactor,
                  }}
                />
              )}
              {scene.landingAsset && (
                <img
                  src={scene.landingAsset.url}
                  alt={`Clip ${scene.sceneNumber} Landing composition`}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover will-change-transform"
                  style={{
                    transform: motionTransform,
                    opacity: blendFactor,
                  }}
                />
              )}
              {/* Measured contrast scrim for audio/lip-sync monitor overlay */}
              {scene.audioCue.trim() && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pt-6 pb-2.5 flex items-center justify-between gap-2 pointer-events-none">
                  <div className="flex items-center gap-2 min-w-0">
                    {scene.lipSync ? (
                      <Mic size={13} className="text-amber-400 shrink-0" />
                    ) : (
                      <VolumeX size={13} className="text-slate-400 shrink-0" />
                    )}
                    <span className="text-[11px] text-slate-100 truncate">
                      {scene.audioCue}
                    </span>
                  </div>
                  <span className="font-studio-mono text-[10px] text-slate-300 shrink-0">
                    {scene.lipSync ? 'LIP-SYNC ON' : 'INSTRUMENTAL'}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 text-center space-y-1">
              <p className="text-xs text-slate-400">
                Load Start (A), Landing (C), or rendered clip to preview
              </p>
              <p className="font-studio-mono text-[11px] text-slate-500">
                {scene.aspectRatio} optical gate · {scene.durationSeconds}s
              </p>
            </div>
          )}

          {/* Optional Rule-of-Thirds & Action Safe Optical Reticle */}
          {showReticle && (
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute inset-[6%] border border-dashed border-white/25" />
              <div className="absolute inset-y-0 left-1/3 w-px bg-white/15" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-white/15" />
              <div className="absolute inset-x-0 top-1/3 h-px bg-white/15" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-white/15" />
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 border border-white/35 rounded-full" />
            </div>
          )}
        </div>
      </div>

      {/* Scrub Timeline Track */}
      <div className="flex items-center gap-2.5 px-0.5">
        <span className="font-studio-mono text-[10px] text-amber-400">A</span>
        <input
          type="range"
          min={0}
          max={Math.max(0.1, totalDuration)}
          step={0.05}
          value={Math.min(currentElapsed, totalDuration)}
          disabled={!canPlay}
          onChange={(e) => handleScrub(Number(e.target.value))}
          aria-label="Scrub clip preview timeline"
          className="flex-1 h-1.5 accent-blue-500 bg-slate-900 rounded cursor-pointer disabled:opacity-35"
        />
        <span className="font-studio-mono text-[10px] text-emerald-400">C</span>
      </div>

      {/* Transport Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="dcs-btn dcs-btn-sm"
            disabled={!canPlay}
            onClick={handleTogglePlay}
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            <span>{isPlaying ? 'Pause' : hasVideo ? 'Play Clip' : 'Preview Bridge'}</span>
          </button>

          <button
            type="button"
            className={`dcs-btn dcs-btn-sm ${isLooping ? 'dcs-btn-primary' : ''}`}
            disabled={!canPlay}
            aria-pressed={isLooping}
            onClick={() => setIsLooping((prev) => !prev)}
          >
            <Repeat size={13} />
            <span>Loop</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadPreviewVideo(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="dcs-btn dcs-btn-sm"
            onClick={() => fileInputRef.current?.click()}
            title="Attach rendered video clip for playback"
          >
            <Upload size={13} />
            <span>{scene.previewVideo ? 'Replace Video' : 'Load Video'}</span>
          </button>
          {scene.previewVideo && (
            <button
              type="button"
              className="dcs-btn dcs-btn-sm dcs-btn-icon"
              onClick={onClearPreviewVideo}
              title="Remove loaded preview video"
              aria-label="Remove loaded preview video"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <span className="font-studio-mono text-xs text-slate-300 tracking-wide">
          {formatTimecode(currentElapsed)} / {formatTimecode(totalDuration)}
        </span>
      </div>
    </div>
  );
};
