import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  Film,
  Mic,
  MicOff,
  Upload,
} from 'lucide-react';
import type { ContinuityBible, DirectorScene } from '../types';
import { buildRenderPrompt, downloadTextFile } from '../utils/studioEngine';

interface RenderQueueViewProps {
  scenes: DirectorScene[];
  continuityBible: ContinuityBible;
  onEditScene: (id: string) => void;
  onUploadPreviewVideo: (id: string, file: File) => void;
  onOpenSequence: () => void;
}

export const RenderQueueView: React.FC<RenderQueueViewProps> = ({
  scenes,
  continuityBible,
  onEditScene,
  onUploadPreviewVideo,
  onOpenSequence,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const uploadTargetRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const approvedCount = scenes.filter((s) => s.approved).length;
  const videoCount = scenes.filter((s) => Boolean(s.previewVideo)).length;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleExportRenderSheet = () => {
    const payload = scenes.map((sc) => ({
      clip: sc.sceneNumber,
      title: sc.title,
      approved: sc.approved,
      renderModel: sc.renderModel,
      aspectRatio: sc.aspectRatio,
      durationSeconds: sc.durationSeconds,
      lipSync: sc.lipSync,
      audioCue: sc.audioCue,
      startFrameAsset: sc.startAsset?.name || null,
      landingFrameAsset: sc.landingAsset?.name || null,
      transition: sc.transition,
      compiledPrompt: buildRenderPrompt(sc, continuityBible),
    }));
    downloadTextFile(
      JSON.stringify(
        {
          project: continuityBible.projectTitle,
          artist: continuityBible.artistName,
          bpm: continuityBible.bpm,
          continuityBible,
          renderQueue: payload,
        },
        null,
        2
      ),
      'director_cut_render_queue.json',
      'application/json'
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const targetId = uploadTargetRef.current;
          if (file && targetId) {
            onUploadPreviewVideo(targetId, file);
          }
          e.target.value = '';
        }}
      />

      {/* Queue Header */}
      <div className="dcs-carbon-card flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white m-0">
            Compiled Render Prompts & Video Intake Queue
          </h2>
          <p className="text-xs text-slate-400 mt-1 m-0">
            Copy zero-meta-text A → B → C prompts for Omni 1.2 / Veo 3.1, export the full render manifest, or attach rendered MP4 clips to assemble your sequence.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportRenderSheet}
            className="dcs-btn dcs-btn-sm"
          >
            <Download size={13} />
            <span>Export Render Manifest</span>
          </button>
          <button
            type="button"
            onClick={onOpenSequence}
            className="dcs-btn dcs-btn-sm dcs-btn-primary"
          >
            <Film size={13} />
            <span>Open Sequence Player ({videoCount}/{scenes.length} Video)</span>
          </button>
        </div>
      </div>

      {/* Summary Readout */}
      <div className="font-studio-mono text-xs text-slate-400 px-1">
        {approvedCount}/{scenes.length} Approved for Render · {videoCount} Rendered Clip(s) Attached ·{' '}
        {scenes.filter((s) => s.lipSync).length} Vocal Lip-Sync Shot(s)
      </div>

      {/* Queue Cards */}
      <div className="space-y-3">
        {scenes.map((scene) => {
          const compiled = buildRenderPrompt(scene, continuityBible);
          return (
            <div
              key={scene.id}
              className="dcs-carbon-card space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-studio-mono text-xs font-bold text-amber-400">
                    CLIP {String(scene.sceneNumber).padStart(2, '0')}
                  </span>
                  <h3 className="text-sm font-semibold text-white m-0 truncate">
                    {scene.title}
                  </h3>
                  <span className="font-studio-mono text-[11px] text-slate-400">
                    {scene.renderModel} · {scene.aspectRatio} · {scene.durationSeconds}s
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-studio-mono text-[11px] text-slate-300 flex items-center gap-1 mr-1">
                    {scene.lipSync ? (
                      <>
                        <Mic size={12} className="text-amber-400" /> Vocal Sync
                      </>
                    ) : (
                      <>
                        <MicOff size={12} className="text-slate-500" /> Instrumental
                      </>
                    )}
                  </span>

                  <button
                    type="button"
                    className="dcs-btn dcs-btn-sm"
                    onClick={() => handleCopy(scene.id, compiled)}
                  >
                    {copiedId === scene.id ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedId === scene.id ? 'Copied' : 'Copy Prompt'}</span>
                  </button>

                  <button
                    type="button"
                    className={`dcs-btn dcs-btn-sm ${
                      scene.previewVideo ? 'dcs-btn-approved' : ''
                    }`}
                    onClick={() => {
                      uploadTargetRef.current = scene.id;
                      fileInputRef.current?.click();
                    }}
                  >
                    <Upload size={12} />
                    <span>{scene.previewVideo ? 'Replace MP4' : 'Attach Rendered MP4'}</span>
                  </button>

                  <button
                    type="button"
                    className="dcs-btn dcs-btn-sm dcs-btn-icon"
                    title="Edit clip in console"
                    aria-label="Edit clip in console"
                    onClick={() => onEditScene(scene.id)}
                  >
                    <Edit3 size={13} />
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-[6px] bg-[#070a10] border border-white/10 font-studio-mono text-[11px] text-slate-300 leading-relaxed">
                {compiled || 'Empty clip prompt — complete A, B, and C stages in the Studio Console.'}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 font-studio-mono text-[11px] text-slate-400">
                <span>
                  Frames: A {scene.startAsset ? 'Loaded' : 'Empty'} · C{' '}
                  {scene.landingAsset ? 'Loaded' : 'Optional'} · Video{' '}
                  {scene.previewVideo ? scene.previewVideo.name : 'Optical Bridge Preview'}
                </span>
                <span>
                  Handoff: {scene.transition.type}
                  {scene.transition.outgoingDirection
                    ? ` · ${scene.transition.outgoingDirection}`
                    : ''}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
