import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { ContinuityBible, DirectorScene, PromptSource } from '../types';

interface ShotDirectionReconciliationModalProps {
  isOpen: boolean;
  scenes: DirectorScene[];
  continuityBible: ContinuityBible;
  onApplyReconciliation: (updatedScenes: DirectorScene[]) => void;
  onClose: () => void;
}

interface ReconciledScenePatch {
  id: string;
  startPrompt: string;
  startPromptSource?: PromptSource;
  connectionPrompt: string;
  connectionPromptSource?: PromptSource;
  landingPrompt: string;
  landingPromptSource?: PromptSource;
  cameraMovement?: string;
  audioCue?: string;
  lipSync?: boolean;
  outgoingDirection: string;
  incomingDirection: string;
}

function sourceLabel(source?: PromptSource): string {
  switch (source) {
    case 'manifest':
      return 'Manifest';
    case 'visual_analysis':
      return 'Visual Analysis';
    case 'ai_suggested':
      return 'AI Suggested';
    case 'user':
      return 'User Authored';
    default:
      return 'AI Suggested';
  }
}

export const ShotDirectionReconciliationModal: React.FC<
  ShotDirectionReconciliationModalProps
> = ({ isOpen, scenes, continuityBible, onApplyReconciliation, onClose }) => {
  const [mode, setMode] = useState<'fill-missing' | 'reconcile-all'>('fill-missing');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposedScenes, setProposedScenes] = useState<DirectorScene[]>([]);
  const [invalidatedCount, setInvalidatedCount] = useState(0);

  const runReconciliation = async (targetMode: 'fill-missing' | 'reconcile-all') => {
    setAnalyzing(true);
    setError(null);
    try {
      const response = await fetch('/api/ai/reconcile-directions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: targetMode,
          continuityBible,
          scenes: scenes.map((s) => ({
            id: s.id,
            sceneNumber: s.sceneNumber,
            title: s.title,
            setting: s.setting,
            location: s.location,
            timeOfDay: s.timeOfDay,
            cameraMovement: s.cameraMovement,
            durationSeconds: s.durationSeconds,
            aspectRatio: s.aspectRatio,
            startPrompt: s.startPrompt,
            connectionPrompt: s.connectionPrompt,
            landingPrompt: s.landingPrompt,
            audioCue: s.audioCue,
            lipSync: s.lipSync,
            startAsset:
              s.startAsset?.url?.startsWith('data:image/') ? s.startAsset.url : null,
            landingAsset:
              s.landingAsset?.url?.startsWith('data:image/')
                ? s.landingAsset.url
                : null,
            transition: s.transition,
          })),
        }),
      });

      const data = (await response.json()) as {
        scenes?: ReconciledScenePatch[];
        error?: string;
      };

      if (!response.ok || !Array.isArray(data.scenes)) {
        throw new Error(data.error || 'Unable to reconcile shot directions.');
      }

      const patchMap = new Map(data.scenes.map((p) => [p.id, p]));
      let invalidated = 0;

      const merged = scenes.map((sc) => {
        const patch = patchMap.get(sc.id);
        if (!patch) return sc;

        const nextStart =
          targetMode === 'fill-missing' && sc.startPrompt.trim()
            ? sc.startPrompt
            : patch.startPrompt || sc.startPrompt;
        const nextConn =
          targetMode === 'fill-missing' && sc.connectionPrompt.trim()
            ? sc.connectionPrompt
            : patch.connectionPrompt || sc.connectionPrompt;
        const nextLand =
          targetMode === 'fill-missing' && sc.landingPrompt.trim()
            ? sc.landingPrompt
            : patch.landingPrompt || sc.landingPrompt;
        const nextOut =
          targetMode === 'fill-missing' && sc.transition.outgoingDirection.trim()
            ? sc.transition.outgoingDirection
            : patch.outgoingDirection || sc.transition.outgoingDirection;
        const nextIn =
          targetMode === 'fill-missing' && sc.transition.incomingDirection.trim()
            ? sc.transition.incomingDirection
            : patch.incomingDirection || sc.transition.incomingDirection;

        const changed =
          nextStart !== sc.startPrompt ||
          nextConn !== sc.connectionPrompt ||
          nextLand !== sc.landingPrompt ||
          nextOut !== sc.transition.outgoingDirection ||
          nextIn !== sc.transition.incomingDirection;

        const approved = changed && sc.approved ? false : sc.approved;
        if (changed && sc.approved) invalidated += 1;

        return {
          ...sc,
          startPrompt: nextStart,
          startPromptSource:
            nextStart !== sc.startPrompt
              ? patch.startPromptSource || 'ai_suggested'
              : sc.startPromptSource,
          connectionPrompt: nextConn,
          connectionPromptSource:
            nextConn !== sc.connectionPrompt
              ? patch.connectionPromptSource || 'ai_suggested'
              : sc.connectionPromptSource,
          landingPrompt: nextLand,
          landingPromptSource:
            nextLand !== sc.landingPrompt
              ? patch.landingPromptSource || 'ai_suggested'
              : sc.landingPromptSource,
          transition: {
            ...sc.transition,
            outgoingDirection: nextOut,
            incomingDirection: nextIn,
          },
          approved,
        };
      });

      setProposedScenes(merged);
      setInvalidatedCount(invalidated);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Shot direction reconciliation failed.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      runReconciliation(mode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Shot Direction Reconciliation"
    >
      <div className="w-full max-w-4xl rounded-[10px] overflow-hidden border border-white/15 bg-[#0e121b] shadow-2xl flex flex-col max-h-[90vh]">
        <div className="titanium-grain px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sparkles size={18} className="text-blue-400" />
            <div>
              <h3 className="text-sm font-semibold text-white m-0">
                Shot Direction Autofill & Reconciliation
              </h3>
              <p className="text-xs text-slate-300 m-0">
                Gemini analyzes your Continuity Bible and frames to align A · B · C bridges and handoff vectors
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="dcs-btn dcs-btn-sm dcs-btn-icon"
            aria-label="Close reconciliation modal"
          >
            <X size={15} />
          </button>
        </div>

        {/* Mode Switcher Bar */}
        <div className="px-5 py-3 bg-[#121621] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="dcs-preview-tabs">
            <button
              type="button"
              onClick={() => {
                setMode('fill-missing');
                runReconciliation('fill-missing');
              }}
              className={`dcs-preview-tab ${mode === 'fill-missing' ? 'active' : ''}`}
            >
              Fill Missing Fields Only
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reconcile-all');
                runReconciliation('reconcile-all');
              }}
              className={`dcs-preview-tab ${mode === 'reconcile-all' ? 'active' : ''}`}
            >
              Polish & Reconcile All Clips
            </button>
          </div>

          <button
            type="button"
            disabled={analyzing}
            onClick={() => runReconciliation(mode)}
            className="dcs-btn dcs-btn-sm"
          >
            <RefreshCw size={13} className={analyzing ? 'animate-spin' : ''} />
            <span>Re-run Analysis</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {analyzing ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 size={30} className="mx-auto text-blue-400 animate-spin" />
              <h4 className="text-sm font-semibold text-white m-0">
                Synthesizing A · START → B · CONNECTION → C · LANDING Directions
              </h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto m-0">
                Enforcing vocal lip-sync alignment, wardrobe continuity, and inter-clip exit/entry vectors across {scenes.length} clips.
              </p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-[6px] bg-rose-950/35 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5">
              <AlertCircle size={16} className="text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold m-0">Reconciliation Request Failed</p>
                <p className="m-0 text-rose-200/90">{error}</p>
              </div>
            </div>
          ) : (
            <>
              {invalidatedCount > 0 && (
                <div className="p-3 rounded-[6px] bg-amber-950/30 border border-amber-500/35 text-amber-200 text-xs flex items-center gap-2.5">
                  <ShieldAlert size={16} className="text-amber-400 shrink-0" />
                  <span>
                    Approval will reset to draft on {invalidatedCount} modified clip(s) so you can verify changes before sign-off.
                  </span>
                </div>
              )}

              <div className="space-y-3">
                {proposedScenes.map((sc) => (
                  <div
                    key={sc.id}
                    className="p-3.5 rounded-[8px] bg-[#080b12] border border-white/10 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-studio-mono font-bold text-amber-400">
                          CLIP {String(sc.sceneNumber).padStart(2, '0')}
                        </span>
                        <span className="font-semibold text-white">{sc.title}</span>
                      </div>
                      <span className="font-studio-mono text-[11px] text-slate-400">
                        {sc.cameraMovement} · {sc.transition.type} ·{' '}
                        {sc.lipSync ? 'Vocal Lip-Sync' : 'Instrumental'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-2.5 rounded bg-[#111622] border border-white/5 space-y-1">
                        <div className="flex items-center justify-between font-studio-mono text-[10px]">
                          <span className="text-amber-400 font-semibold">A · START</span>
                          <span className="text-slate-400">
                            {sourceLabel(sc.startPromptSource)}
                          </span>
                        </div>
                        <p className="text-slate-200 leading-relaxed m-0">
                          {sc.startPrompt || '—'}
                        </p>
                      </div>

                      <div className="p-2.5 rounded bg-[#111622] border border-white/5 space-y-1">
                        <div className="flex items-center justify-between font-studio-mono text-[10px]">
                          <span className="text-blue-400 font-semibold">B · CONNECTION</span>
                          <span className="text-slate-400">
                            {sourceLabel(sc.connectionPromptSource)}
                          </span>
                        </div>
                        <p className="text-slate-200 leading-relaxed m-0">
                          {sc.connectionPrompt || '—'}
                        </p>
                      </div>

                      <div className="p-2.5 rounded bg-[#111622] border border-white/5 space-y-1">
                        <div className="flex items-center justify-between font-studio-mono text-[10px]">
                          <span className="text-emerald-400 font-semibold">C · LANDING</span>
                          <span className="text-slate-400">
                            {sourceLabel(sc.landingPromptSource)}
                          </span>
                        </div>
                        <p className="text-slate-200 leading-relaxed m-0">
                          {sc.landingPrompt || '—'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-studio-mono text-[11px] text-slate-400 pt-1">
                      <div>
                        <span className="text-slate-200">Outgoing:</span>{' '}
                        {sc.transition.outgoingDirection || '—'}
                      </div>
                      <div>
                        <span className="text-slate-200">Incoming:</span>{' '}
                        {sc.transition.incomingDirection || '—'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#121621] border-t border-white/10 flex items-center justify-between">
          <button type="button" onClick={onClose} className="dcs-btn dcs-btn-sm">
            Cancel
          </button>
          {!analyzing && !error && proposedScenes.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onApplyReconciliation(proposedScenes);
                onClose();
              }}
              className="dcs-btn dcs-btn-sm dcs-btn-primary"
            >
              <CheckCircle2 size={14} />
              <span>Apply to All {proposedScenes.length} Clips</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
