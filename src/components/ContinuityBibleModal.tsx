import React, { useState } from 'react';
import { Check, Lock, X } from 'lucide-react';
import type { ContinuityBible } from '../types';

interface ContinuityBibleModalProps {
  isOpen: boolean;
  bible: ContinuityBible;
  onSave: (bible: ContinuityBible) => void;
  onClose: () => void;
}

export const ContinuityBibleModal: React.FC<ContinuityBibleModalProps> = ({
  isOpen,
  bible,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<ContinuityBible>(bible);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Character and Wardrobe Continuity Bible"
    >
      <div className="w-full max-w-2xl rounded-[10px] overflow-hidden border border-white/15 bg-[#0e121b] shadow-2xl flex flex-col max-h-[90vh]">
        <div className="titanium-grain px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Lock size={17} className="text-amber-400" />
            <div>
              <h3 className="text-sm font-semibold text-white m-0">
                Continuity Lock Bible
              </h3>
              <p className="text-xs text-slate-300 m-0">
                Global character, wardrobe, and optical lens constraints injected across every clip
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="dcs-btn dcs-btn-sm dcs-btn-icon"
            aria-label="Close continuity bible"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-slate-400">Music Video Title</span>
              <input
                type="text"
                className="dcs-input"
                value={draft.projectTitle}
                onChange={(e) => setDraft({ ...draft, projectTitle: e.target.value })}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-slate-400">Artist / Vocalist</span>
              <input
                type="text"
                className="dcs-input"
                value={draft.artistName}
                onChange={(e) => setDraft({ ...draft, artistName: e.target.value })}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-slate-400">Track Tempo (BPM)</span>
              <input
                type="number"
                min={40}
                max={220}
                className="dcs-input font-studio-mono"
                value={draft.bpm}
                onChange={(e) =>
                  setDraft({ ...draft, bpm: Number(e.target.value) || 92 })
                }
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-slate-400">
              Lead Protagonist / Vocalist Lock
            </span>
            <textarea
              rows={2}
              className="dcs-prompt-well min-h-[68px]"
              value={draft.protagonistLock}
              onChange={(e) =>
                setDraft({ ...draft, protagonistLock: e.target.value })
              }
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-slate-400">
              Wardrobe & Hero Props Lock
            </span>
            <textarea
              rows={2}
              className="dcs-prompt-well min-h-[68px]"
              value={draft.wardrobeLock}
              onChange={(e) => setDraft({ ...draft, wardrobeLock: e.target.value })}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-slate-400">
              Optical Lens & Lighting Signature
            </span>
            <textarea
              rows={2}
              className="dcs-prompt-well min-h-[68px]"
              value={draft.lightingAndLens}
              onChange={(e) =>
                setDraft({ ...draft, lightingAndLens: e.target.value })
              }
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-slate-400">Master Color Grade</span>
            <input
              type="text"
              className="dcs-input"
              value={draft.colorPalette}
              onChange={(e) => setDraft({ ...draft, colorPalette: e.target.value })}
            />
          </label>
        </div>

        <div className="px-5 py-3.5 bg-[#121621] border-t border-white/10 flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="dcs-btn dcs-btn-sm">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="dcs-btn dcs-btn-sm dcs-btn-primary"
          >
            <Check size={14} />
            <span>Lock Continuity Bible</span>
          </button>
        </div>
      </div>
    </div>
  );
};
