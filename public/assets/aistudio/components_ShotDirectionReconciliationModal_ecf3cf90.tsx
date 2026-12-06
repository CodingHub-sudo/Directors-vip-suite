import React, { useState, useEffect } from 'react';
import { Flow } from 'flow-sdk';
import { ScriptScene, PromptSource } from '../types';
import {
  Sparkles,
  CheckCircle2,
  Eye,
  FileText,
  User,
  Sliders,
  ArrowRight,
  ShieldAlert,
  Loader2,
  X,
  Layers,
  MoveRight
} from 'lucide-react';
interface ShotDirectionReconciliationModalProps {
  isOpen: boolean;
  scenes: ScriptScene[];
  onApplyReconciliation: (updatedScenes: ScriptScene[]) => void;
  onClose: () => void;
}
export const ShotDirectionReconciliationModal: React.FC<
  ShotDirectionReconciliationModalProps
> = ({ isOpen, scenes, onApplyReconciliation, onClose }) => {
  const [analyzing, setAnalyzing] = useState(false);
  const [reconciledScenes, setReconciledScenes] = useState<ScriptScene[]>([]);
  const [invalidatedCount, setInvalidatedCount] = useState(0);
  useEffect(() => {
    if (isOpen) {
      runReconciliation();
    }
  }, [isOpen]);
  const runReconciliation = async () => {
    setAnalyzing(true);
    let changedApprovalCount = 0;
    const processed: ScriptScene[] = [];
    for (let idx = 0; idx < scenes.length; idx++) {
      const scene = scenes[idx];
      let newStartPrompt = scene.startPrompt || '';
      let startSource: PromptSource = scene.startPromptSource || (scene.startPrompt ? 'manifest' : 'ai_suggested');
      let newMotionPrompt = scene.motionPrompt || scene.prompt || '';
      let motionSource: PromptSource = scene.motionPromptSource || 'manifest';
      let newLandingPrompt = scene.landingPrompt || '';
      let landingSource: PromptSource = scene.landingPromptSource || (scene.landingPrompt ? 'manifest' : 'ai_suggested');
      let newOutgoing = scene.outgoingDirection || '';
      let newIncoming = scene.incomingDirection || '';
      const startMedia = scene.firstFrame || scene.keyframe;
      const landingMedia = scene.lastFrame;
      // 1. Opening Composition reconciliation & visual fallback analysis
      if (!newStartPrompt) {
        if (startMedia && startMedia.base64 && startMedia.mimeType?.startsWith('image/')) {
          try {
            const res = await Flow.generate.text(
              `Describe the visible composition, subject, camera angle, and lighting of this keyframe in 1 concise sentence for a cinematic storyboard. Context: ${scene.title}.`,
              {
                images: [{ base64: startMedia.base64, mimeType: startMedia.mimeType }],
              }
            );
            if (res?.text) {
              newStartPrompt = res.text.trim();
              startSource = 'visual_analysis';
            }
          } catch (e) {
            newStartPrompt = `Opening composition establishing ${scene.title.toLowerCase()} in ${scene.setting} ${scene.timeOfDay.toLowerCase()}`;
            startSource = 'ai_suggested';
          }
        } else {
          newStartPrompt = `Opening composition establishing ${scene.title.toLowerCase()} in ${scene.setting} ${scene.timeOfDay.toLowerCase()}`;
          startSource = 'ai_suggested';
        }
      }
      // 2. Motion direction (preserve original visual motion instructions)
      if (!newMotionPrompt) {
        newMotionPrompt = scene.prompt || `${scene.cameraMovement} across ${scene.location}`;
        motionSource = 'manifest';
      }
      // 3. Ending Composition reconciliation & visual fallback analysis
      if (!newLandingPrompt && landingMedia && landingMedia.base64 && landingMedia.mimeType?.startsWith('image/')) {
        try {
          const res = await Flow.generate.text(
            `Describe the target arrival composition and framing of this landing keyframe in 1 concise sentence. Context: ${scene.title}.`,
            {
              images: [{ base64: landingMedia.base64, mimeType: landingMedia.mimeType }],
            }
          );
          if (res?.text) {
            newLandingPrompt = res.text.trim();
            landingSource = 'visual_analysis';
          }
        } catch (e) {
          // Landing prompt remains optional
        }
      }
      // 4. Transition blueprint exit/entry cues
      if (!newOutgoing) {
        newOutgoing = `Camera holds on ${scene.title} as shot resolves into ${scene.transition || 'Hard Cut'}`;
      }
      if (!newIncoming) {
        const nextScene = scenes[idx + 1];
        newIncoming = nextScene
          ? `Reveals opening composition for ${nextScene.title}`
          : 'Final scene fade out';
      }
      // Check if effective config changed
      const configChanged =
        newStartPrompt !== scene.startPrompt ||
        newMotionPrompt !== scene.motionPrompt ||
        newLandingPrompt !== scene.landingPrompt ||
        newOutgoing !== scene.outgoingDirection ||
        newIncoming !== scene.incomingDirection;
      let approvedState = scene.approved;
      if (configChanged && scene.approved) {
        approvedState = false; // Invalidate approval only if configuration changes
        changedApprovalCount++;
      }
      processed.push({
        ...scene,
        startPrompt: newStartPrompt,
        startPromptSource: startSource,
        motionPrompt: newMotionPrompt,
        motionPromptSource: motionSource,
        landingPrompt: newLandingPrompt,
        landingPromptSource: landingSource,
        outgoingDirection: newOutgoing,
        incomingDirection: newIncoming,
        approved: approvedState,
      });
    }
    setReconciledScenes(processed);
    setInvalidatedCount(changedApprovalCount);
    setAnalyzing(false);
  };
  if (!isOpen) return null;
  const renderBadge = (source?: PromptSource) => {
    switch (source) {
      case 'manifest':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-blue-500/20 text-blue-300 border border-blue-500/30">
            <FileText size={10} /> Manifest
          </span>
        );
      case 'visual_analysis':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-purple-500/20 text-purple-300 border border-purple-500/30">
            <Eye size={10} /> Visual Analysis
          </span>
        );
      case 'ai_suggested':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/30">
            <Sparkles size={10} /> AI Suggested
          </span>
        );
      case 'user':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            <User size={10} /> User Authored
          </span>
        );
      default:
        return null;
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
      <div className="relative w-full max-w-4xl overflow-hidden rounded-2xl bg-[#141419] border border-[#272732] shadow-2xl text-slate-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#181822] border-b border-[#272732]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/30">
              <Sparkles size={22} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Shot Direction Autofill & Reconciliation</h3>
              <p className="text-xs text-slate-400">
                Review proposed chronological shot execution plan mappings before applying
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
          {analyzing ? (
            <div className="p-12 text-center space-y-4">
              <Loader2 size={36} className="mx-auto text-amber-400 animate-spin" />
              <h4 className="text-base font-bold text-white">Analyzing Production Manifest & Keyframes...</h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Extracting visible keyframe compositions and mapping transition exit/entry cues across all {scenes.length} shots.
              </p>
            </div>
          ) : (
            <>
              {invalidatedCount > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2.5">
                  <ShieldAlert size={18} className="shrink-0 text-amber-400" />
                  <span>
                    <strong>Director Oversight Notice:</strong> {invalidatedCount} scenes have updated execution prompts. Approval will be invalidated for changed scenes so you can review them prior to rendering.
                  </span>
                </div>
              )}
              {/* Provenance Legend */}
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[#0d0d12] border border-[#20202c] text-xs font-mono">
                <span className="text-slate-400 font-bold">Provenance Badges:</span>
                {renderBadge('manifest')}
                {renderBadge('visual_analysis')}
                {renderBadge('ai_suggested')}
                {renderBadge('user')}
              </div>
              {/* Reconciled Shots List */}
              <div className="space-y-3">
                {reconciledScenes.map((scene) => (
                  <div
                    key={scene.id}
                    className="p-4 rounded-xl bg-[#0d0d12] border border-[#232332] space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-[#1f1f2c] pb-2">
                      <div className="flex items-center gap-2 font-mono">
                        <span className="font-bold text-amber-400">
                          CLIP {String(scene.sceneNumber).padStart(2, '0')}
                        </span>
                        <span className="text-white font-semibold">{scene.title}</span>
                      </div>
                      <span className="text-slate-400 font-mono text-[11px]">
                        🎥 {scene.cameraMovement} • ⚡ {scene.transition || 'Hard Cut'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {/* 01 START */}
                      <div className="p-2.5 rounded-lg bg-[#14141d] border border-[#20202e] space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-bold text-amber-400">
                            01 · START
                          </span>
                          {renderBadge(scene.startPromptSource)}
                        </div>
                        <p className="text-slate-200 leading-relaxed font-sans">{scene.startPrompt}</p>
                      </div>
                      {/* 02 MOTION */}
                      <div className="p-2.5 rounded-lg bg-[#14141d] border border-[#20202e] space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-bold text-cyan-400">
                            02 · MOTION
                          </span>
                          {renderBadge(scene.motionPromptSource)}
                        </div>
                        <p className="text-slate-200 leading-relaxed font-sans">{scene.motionPrompt}</p>
                      </div>
                      {/* 03 LANDING */}
                      <div className="p-2.5 rounded-lg bg-[#14141d] border border-[#20202e] space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-bold text-emerald-400">
                            03 · LANDING
                          </span>
                          {scene.landingPrompt
                            ? renderBadge(scene.landingPromptSource)
                            : <span className="text-[10px] font-mono text-slate-500">Optional (Empty)</span>}
                        </div>
                        <p className="text-slate-200 leading-relaxed font-sans">
                          {scene.landingPrompt || 'Single-frame generation mode'}
                        </p>
                      </div>
                    </div>
                    {/* Exit/Entry Cues */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono pt-1 text-slate-400">
                      <div>
                        <span className="text-cyan-400 font-bold">Exit Cue:</span> {scene.outgoingDirection}
                      </div>
                      <div>
                        <span className="text-emerald-400 font-bold">Entry Cue:</span> {scene.incomingDirection}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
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
          {!analyzing && (
            <button
              onClick={() => {
                onApplyReconciliation(reconciledScenes);
                onClose();
              }}
              className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-2 shadow-lg active:scale-95 transition-all"
            >
              <CheckCircle2 size={16} /> Apply Shot Directions & Reconcile All {reconciledScenes.length} Clips
            </button>
          )}
        </div>
      </div>
    </div>
  );
};