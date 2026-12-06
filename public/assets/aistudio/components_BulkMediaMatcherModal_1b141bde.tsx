import React, { useState } from 'react';
import { Flow } from 'flow-sdk';
import { ScriptScene, MediaAsset } from '../types';
import {
  Images,
  CheckCircle2,
  FileVideo,
  FileImage,
  Sparkles,
  ArrowRight,
  X,
  AlertCircle,
  Upload
} from 'lucide-react';
interface BulkMediaMatcherModalProps {
  isOpen: boolean;
  scenes: ScriptScene[];
  onApplyMatches: (updatedScenes: ScriptScene[]) => void;
  onClose: () => void;
}
interface MatchCandidate {
  file: MediaAsset;
  matchedSceneId: string;
  matchedSceneNumber: number;
  matchedSlot: 'start' | 'landing' | 'sourceVideo';
}
export const BulkMediaMatcherModal: React.FC<BulkMediaMatcherModalProps> = ({
  isOpen,
  scenes,
  onApplyMatches,
  onClose,
}) => {
  const [candidates, setCandidates] = useState<MatchCandidate[]>([]);
  const [selectedCount, setSelectedCount] = useState(0);
  if (!isOpen) return null;
  // Trigger Flow SDK multi media picker
  const handleSelectBulkMedia = async () => {
    try {
      const items = await Flow.media.selectMultiple({ filter: 'all', maxCount: 50 });
      if (!items || items.length === 0) return;
      setSelectedCount(items.length);
      // Auto match each item based on smart filename parsing or index
      const matches: MatchCandidate[] = items.map((item, index) => {
        const name = (item.name || '').toLowerCase();
        // 1. Sanitize string: remove technical metadata like 1080p, 720p, 4k, 1920x1080, v1, v2, copy, etc.
        const cleanName = name
          .replace(/\b(1080p|720p|360p|4k|2k|1920x1080|3840x2160|h264|v\d+|copy|final|draft)\b/g, '')
          .replace(/\.[^/.]+$/, ''); // Remove file extension
        // 2. Extract scene number specifically using clip/scene/shot prefixes or leading digits
        let sceneNum: number | null = null;
        
        const prefixMatch = cleanName.match(/(?:scene|clip|shot|sc|c)[_\-\s]*0*(\d{1,2})/i);
        if (prefixMatch) {
          sceneNum = parseInt(prefixMatch[1], 10);
        } else {
          const leadingNum = cleanName.match(/^0*(\d{1,2})\b/);
          if (leadingNum) {
            sceneNum = parseInt(leadingNum[1], 10);
          } else {
            const anyNum = cleanName.match(/\b0*(\d{1,2})\b/);
            if (anyNum) {
              sceneNum = parseInt(anyNum[1], 10);
            }
          }
        }
        const resolvedSceneNum = sceneNum && sceneNum > 0 && sceneNum <= scenes.length ? sceneNum : index + 1;
        // Check if any scene specifically named this file in its startFrameFilename / landingFrameFilename manifest
        let manifestMatchedScene = scenes.find((s) => {
          const sStart = (s.startFrameFilename || '').toLowerCase();
          const sLanding = (s.landingFrameFilename || '').toLowerCase();
          return (sStart && (sStart.includes(cleanName) || cleanName.includes(sStart.replace(/\.[^/.]+$/, '')))) ||
                 (sLanding && (sLanding.includes(cleanName) || cleanName.includes(sLanding.replace(/\.[^/.]+$/, ''))));
        });
        const targetScene = manifestMatchedScene ||
          scenes.find((s) => s.sceneNumber === resolvedSceneNum) ||
          scenes[Math.min(index, scenes.length - 1)];
        // 3. Determine slot: landing vs start
        let slot: 'start' | 'landing' | 'sourceVideo' = 'start';
        if (
          cleanName.includes('landing') ||
          cleanName.includes('end') ||
          cleanName.includes('last') ||
          cleanName.includes('exit') ||
          cleanName.includes('target') ||
          cleanName.includes('stop') ||
          cleanName.includes('_b') ||
          cleanName.includes('frame_2') ||
          cleanName.includes('frame2')
        ) {
          slot = 'landing';
        } else if (
          cleanName.includes('start') ||
          cleanName.includes('first') ||
          cleanName.includes('entry') ||
          cleanName.includes('opening') ||
          cleanName.includes('begin') ||
          cleanName.includes('_a') ||
          cleanName.includes('frame_1') ||
          cleanName.includes('frame1')
        ) {
          slot = 'start';
        }
        return {
          file: {
            mediaId: item.mediaId,
            base64: item.base64,
            mimeType: item.mimeType,
            type: item.type as 'image' | 'video' | 'audio',
            name: item.name,
          },
          matchedSceneId: targetScene ? targetScene.id : scenes[0]?.id || 'scene-1',
          matchedSceneNumber: targetScene ? targetScene.sceneNumber : 1,
          matchedSlot: slot,
        };
      });
      setCandidates(matches);
    } catch (err) {
      console.error('Bulk selection error:', err);
    }
  };
  // Commit matches to scenes state
  const handleCommit = () => {
    const newScenes = scenes.map((scene) => {
      const sceneMatches = candidates.filter((c) => c.matchedSceneId === scene.id);
      if (sceneMatches.length === 0) return scene;
      let updated = { ...scene };
      sceneMatches.forEach((m) => {
        if (m.matchedSlot === 'landing') {
          updated.lastFrame = m.file;
        } else if (m.matchedSlot === 'start') {
          updated.firstFrame = m.file;
          updated.keyframe = m.file;
        } else if (m.matchedSlot === 'sourceVideo') {
          updated.sourceVideo = m.file;
          updated.firstFrame = m.file;
          updated.keyframe = m.file;
        }
      });
      return updated;
    });
    onApplyMatches(newScenes);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
      <div className="relative w-full max-w-3xl overflow-hidden rounded-2xl bg-[#141419] border border-[#272732] shadow-2xl text-slate-100 flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#181822] border-b border-[#272732]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
              <Images size={22} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Bulk Media Auto-Matcher</h3>
              <p className="text-xs text-slate-400">
                Upload images or video clips in bulk to auto-populate matching scenes by filename
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>
        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {candidates.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[#0d0d12] border border-dashed border-[#28283a] text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Upload size={28} />
              </div>
              <div className="max-w-md mx-auto space-y-1">
                <h4 className="text-base font-bold text-white">Select Labeled Images or Video Clips</h4>
                <p className="text-xs text-slate-400">
                  Select multiple files from your Media Gallery. Files with names like <span className="text-amber-300 font-mono">scene_01_start.png</span>, <span className="text-cyan-300 font-mono">clip_02_landing.mp4</span> will auto-assign to the right scene slots!
                </p>
              </div>
              <button
                onClick={handleSelectBulkMedia}
                className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-2 shadow-lg active:scale-95 transition-all"
              >
                <Images size={16} /> Choose Media Files in Bulk
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 px-1">
                <span>Selected {candidates.length} Files</span>
                <button
                  onClick={handleSelectBulkMedia}
                  className="text-amber-400 hover:underline"
                >
                  Reselect Files
                </button>
              </div>
              {/* Match Table */}
              <div className="space-y-2">
                {candidates.map((cand, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[#0d0d12] border border-[#232332] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-9 rounded-lg overflow-hidden bg-black border border-[#222230] flex items-center justify-center shrink-0">
                        {cand.file.type === 'video' ? (
                          <FileVideo size={18} className="text-cyan-400" />
                        ) : (
                          <img
                            src={`data:${cand.file.mimeType};base64,${cand.file.base64}`}
                            alt={cand.file.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-white truncate max-w-xs">
                          {cand.file.name || `File #${idx + 1}`}
                        </p>
                        <span className="text-[10px] font-mono text-slate-400 uppercase">
                          {cand.file.type}
                        </span>
                      </div>
                    </div>
                    <ArrowRight size={14} className="text-slate-600 shrink-0" />
                    {/* Scene Target & Slot Selector */}
                    <div className="flex items-center gap-2">
                      <select
                        value={cand.matchedSceneId}
                        onChange={(e) => {
                          const target = scenes.find((s) => s.id === e.target.value);
                          setCandidates((prev) =>
                            prev.map((c, i) =>
                              i === idx
                                ? {
                                    ...c,
                                    matchedSceneId: e.target.value,
                                    matchedSceneNumber: target ? target.sceneNumber : 1,
                                  }
                                : c
                            )
                          );
                        }}
                        className="p-1.5 rounded-lg bg-[#181822] border border-[#272732] text-amber-300 font-bold text-xs"
                      >
                        {scenes.map((s) => (
                          <option key={s.id} value={s.id}>
                            CLIP {String(s.sceneNumber).padStart(2, '0')}: {s.title}
                          </option>
                        ))}
                      </select>
                      <select
                        value={cand.matchedSlot}
                        onChange={(e) => {
                          setCandidates((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, matchedSlot: e.target.value as any } : c
                            )
                          );
                        }}
                        className="p-1.5 rounded-lg bg-[#181822] border border-[#272732] text-white font-semibold text-xs"
                      >
                        <option value="start">01 · Start Frame</option>
                        <option value="landing">03 · Landing Frame</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#181822] border-t border-[#272732]">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold"
          >
            Cancel
          </button>
          {candidates.length > 0 && (
            <button
              onClick={handleCommit}
              className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 shadow-lg active:scale-95 transition-all"
            >
              <CheckCircle2 size={15} /> Auto-Apply {candidates.length} Matched Files
            </button>
          )}
        </div>
      </div>
    </div>
  );
};