import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileVideo,
  Images,
  Upload,
  X,
} from 'lucide-react';
import type { DirectorScene, SceneAsset } from '../types';
import { fileToDataUrl } from '../utils/studioEngine';

interface BulkMediaMatcherModalProps {
  isOpen: boolean;
  scenes: DirectorScene[];
  onApplyMatches: (updatedScenes: DirectorScene[]) => void;
  onJsonFileDetected?: (file: { name: string; content: string }) => void;
  onClose: () => void;
}

type MatchSlot = 'start' | 'landing' | 'previewVideo';

interface MatchCandidate {
  asset: SceneAsset;
  matchedSceneId: string;
  matchedSlot: MatchSlot;
}

export const BulkMediaMatcherModal: React.FC<BulkMediaMatcherModalProps> = ({
  isOpen,
  scenes,
  onApplyMatches,
  onJsonFileDetected,
  onClose,
}) => {
  const [candidates, setCandidates] = useState<MatchCandidate[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const processFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const allFiles = Array.from(fileList);

    const jsonFile = allFiles.find(
      (f) => f.name.toLowerCase().endsWith('.json') || f.type === 'application/json'
    );
    if (jsonFile && onJsonFileDetected) {
      const content = await jsonFile.text();
      onJsonFileDetected({ name: jsonFile.name, content });
      return;
    }

    const files = allFiles.filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
    );

    const matched: MatchCandidate[] = [];

    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      const isVideo = file.type.startsWith('video/');
      const url = isVideo ? URL.createObjectURL(file) : await fileToDataUrl(file);
      const nameLower = file.name.toLowerCase();

      const cleanName = nameLower
        .replace(
          /\b(1080p|720p|360p|4k|2k|1920x1080|3840x2160|h264|v\d+|copy|final|draft)\b/g,
          ''
        )
        .replace(/\.[^/.]+$/, '');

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
          if (anyNum) sceneNum = parseInt(anyNum[1], 10);
        }
      }

      const manifestMatch = scenes.find((s) => {
        const sStart = (s.startFrameFilename || '').toLowerCase();
        const sLand = (s.landingFrameFilename || '').toLowerCase();
        return (
          (sStart && cleanName.includes(sStart.replace(/\.[^/.]+$/, ''))) ||
          (sLand && cleanName.includes(sLand.replace(/\.[^/.]+$/, '')))
        );
      });

      const resolvedNum =
        sceneNum && sceneNum > 0 && sceneNum <= scenes.length ? sceneNum : index + 1;
      const targetScene =
        manifestMatch ||
        scenes.find((s) => s.sceneNumber === resolvedNum) ||
        scenes[Math.min(index, scenes.length - 1)];

      let slot: MatchSlot = isVideo ? 'previewVideo' : 'start';
      if (
        /(landing|end|last|exit|target|stop|_c\b|frame_2|frame2)/i.test(cleanName)
      ) {
        slot = 'landing';
      } else if (
        /(start|first|entry|opening|begin|_a\b|frame_1|frame1)/i.test(cleanName)
      ) {
        slot = 'start';
      } else if (/(preview|render|clip|video|output)/i.test(cleanName) && isVideo) {
        slot = 'previewVideo';
      }

      matched.push({
        asset: {
          url,
          mimeType: file.type || (isVideo ? 'video/mp4' : 'image/png'),
          kind: isVideo ? 'video' : 'image',
          name: file.name,
        },
        matchedSceneId: targetScene?.id || scenes[0]?.id || '',
        matchedSlot: slot,
      });
    }

    setCandidates(matched);
  };

  const handleCommit = () => {
    const nextScenes = scenes.map((scene) => {
      const sceneMatches = candidates.filter((c) => c.matchedSceneId === scene.id);
      if (sceneMatches.length === 0) return scene;
      const updated = { ...scene };
      sceneMatches.forEach((m) => {
        if (m.matchedSlot === 'start') {
          updated.startAsset = m.asset;
        } else if (m.matchedSlot === 'landing') {
          updated.landingAsset = m.asset;
        } else {
          updated.previewVideo = m.asset;
          updated.status = 'rendered';
        }
      });
      return updated;
    });
    onApplyMatches(nextScenes);
    setCandidates([]);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Bulk Media Auto-Matcher"
    >
      <div className="w-full max-w-3xl rounded-[10px] overflow-hidden border border-white/15 bg-[#0e121b] shadow-2xl flex flex-col max-h-[88vh]">
        <div className="titanium-grain px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Images size={18} className="text-blue-400" />
            <div>
              <h3 className="text-sm font-semibold text-white m-0">
                Bulk Media Auto-Matcher
              </h3>
              <p className="text-xs text-slate-300 m-0">
                Drop frames or rendered clips to auto-map into A · Start, C · Landing, and Preview slots
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="dcs-btn dcs-btn-sm dcs-btn-icon"
            aria-label="Close bulk media matcher"
          >
            <X size={15} />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {candidates.length === 0 ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                processFiles(e.dataTransfer.files);
              }}
              className={`p-10 rounded-[8px] border border-dashed text-center space-y-3 transition-colors ${
                isDragging
                  ? 'border-blue-400 bg-blue-950/25'
                  : 'border-white/15 bg-[#080b12]'
              }`}
            >
              <Upload size={26} className="mx-auto text-slate-400" />
              <div className="max-w-md mx-auto space-y-1">
                <h4 className="text-sm font-semibold text-white m-0">
                  Drop or Select Labeled Stills and Video Clips
                </h4>
                <p className="text-xs text-slate-400 m-0">
                  Filenames like <span className="font-studio-mono text-amber-300">scene_01_start.png</span>,{' '}
                  <span className="font-studio-mono text-emerald-300">clip_02_landing.jpg</span>, or{' '}
                  <span className="font-studio-mono text-blue-300">shot_03_preview.mp4</span> map automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="dcs-btn dcs-btn-primary"
              >
                <Images size={14} />
                <span>Select Media Files</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-studio-mono">
                  Matched {candidates.length} file(s)
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-blue-400 hover:underline bg-transparent border-0 cursor-pointer text-xs"
                >
                  Choose different files
                </button>
              </div>

              <div className="space-y-2">
                {candidates.map((cand, idx) => (
                  <div
                    key={`${cand.asset.name}-${idx}`}
                    className="p-2.5 rounded-[6px] bg-[#080b12] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-14 h-9 rounded overflow-hidden bg-black border border-white/10 flex items-center justify-center shrink-0">
                        {cand.asset.kind === 'video' ? (
                          <FileVideo size={16} className="text-blue-400" />
                        ) : (
                          <img
                            src={cand.asset.url}
                            alt={cand.asset.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate max-w-[220px] m-0">
                          {cand.asset.name}
                        </p>
                        <span className="font-studio-mono text-[10px] text-slate-400 uppercase">
                          {cand.asset.kind}
                        </span>
                      </div>
                    </div>

                    <ArrowRight size={14} className="text-slate-500 shrink-0 hidden sm:block" />

                    <div className="flex items-center gap-2 flex-wrap">
                      <select
                        value={cand.matchedSceneId}
                        onChange={(e) =>
                          setCandidates((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, matchedSceneId: e.target.value } : c
                            )
                          )
                        }
                        className="dcs-select font-studio-mono w-auto max-w-[200px]"
                      >
                        {scenes.map((s) => (
                          <option key={s.id} value={s.id}>
                            CLIP {String(s.sceneNumber).padStart(2, '0')} · {s.title}
                          </option>
                        ))}
                      </select>

                      <select
                        value={cand.matchedSlot}
                        onChange={(e) =>
                          setCandidates((prev) =>
                            prev.map((c, i) =>
                              i === idx
                                ? { ...c, matchedSlot: e.target.value as MatchSlot }
                                : c
                            )
                          )
                        }
                        className="dcs-select w-auto"
                      >
                        <option value="start">A · Start Frame</option>
                        <option value="landing">C · Landing Frame</option>
                        <option value="previewVideo">Preview Video</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#121621] border-t border-white/10 flex items-center justify-between">
          <button type="button" onClick={onClose} className="dcs-btn dcs-btn-sm">
            Cancel
          </button>
          {candidates.length > 0 && (
            <button
              type="button"
              onClick={handleCommit}
              className="dcs-btn dcs-btn-sm dcs-btn-primary"
            >
              <CheckCircle2 size={14} />
              <span>Apply {candidates.length} Matched File(s)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
