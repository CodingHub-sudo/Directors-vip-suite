import React from 'react';
import {
  AlertTriangle,
  Check,
  Edit3,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { ContinuityAuditReport, DirectorScene } from '../types';
import { detectLocalClipWarnings } from '../utils/studioEngine';

interface ApprovalGateViewProps {
  scenes: DirectorScene[];
  auditReport: ContinuityAuditReport | null;
  auditing: boolean;
  auditError: string | null;
  onRunAudit: () => void;
  onToggleApprove: (id: string) => void;
  onApproveAll: (approved: boolean) => void;
  onEditScene: (id: string) => void;
  onProceedToRender: () => void;
}

export const ApprovalGateView: React.FC<ApprovalGateViewProps> = ({
  scenes,
  auditReport,
  auditing,
  auditError,
  onRunAudit,
  onToggleApprove,
  onApproveAll,
  onEditScene,
  onProceedToRender,
}) => {
  const approvedCount = scenes.filter((s) => s.approved).length;
  const isAllApproved = scenes.length > 0 && approvedCount === scenes.length;
  const pct = scenes.length > 0 ? Math.round((approvedCount / scenes.length) * 100) : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Header Progress Card */}
      <div className="dcs-carbon-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white m-0">
              Director Approval Gate & Continuity Audit
            </h2>
            <p className="text-xs text-slate-400 mt-1 m-0">
              Audit vocal lip-sync toggles, hard-cut handoff vectors, and A/C framing contrast before locking clips for final render.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={auditing || scenes.length === 0}
              onClick={onRunAudit}
              className="dcs-btn dcs-btn-sm"
            >
              {auditing ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Sparkles size={13} />
              )}
              <span>{auditing ? 'Auditing Timeline...' : 'Run Gemini Continuity Audit'}</span>
            </button>

            <button
              type="button"
              disabled={scenes.length === 0}
              onClick={() => onApproveAll(!isAllApproved)}
              className={`dcs-btn dcs-btn-sm ${isAllApproved ? '' : 'dcs-btn-approved'}`}
            >
              <ShieldCheck size={13} />
              <span>{isAllApproved ? 'Unlock All Clips' : 'Approve All Clips'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between font-studio-mono text-xs text-slate-300">
            <span>Sign-Off Progress</span>
            <span>
              {pct}% ({approvedCount}/{scenes.length} Clips Approved)
            </span>
          </div>
          <div className="h-2 rounded bg-[#070a10] border border-white/10 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Gemini Audit Report Output */}
      {auditError && (
        <div className="p-3.5 rounded-[8px] bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle size={15} className="text-rose-400 shrink-0" />
          <span>{auditError}</span>
        </div>
      )}

      {auditReport && (
        <div className="dcs-bridge-card dcs-stage-connection space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-300 m-0">
              Gemini Continuity Supervisor Report
            </h3>
            <span className="font-studio-mono text-[11px] text-slate-400">
              {auditReport.issues.length} Finding(s) · {auditReport.auditedAt}
            </span>
          </div>
          <p className="text-xs text-slate-200 m-0 leading-relaxed">
            {auditReport.summary}
          </p>

          {auditReport.issues.length > 0 && (
            <div className="space-y-2 pt-1">
              {auditReport.issues.map((issue, idx) => (
                <div
                  key={`${issue.sceneId}-${idx}`}
                  className="p-3 rounded-[6px] bg-[#080b12] border border-white/10 flex flex-wrap items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 flex-1 min-w-[240px]">
                    <div className="font-studio-mono text-[11px] text-amber-300">
                      CLIP {String(issue.sceneNumber).padStart(2, '0')} · {issue.category} ·{' '}
                      {issue.severity.toUpperCase()}
                    </div>
                    <p className="text-slate-100 m-0">{issue.message}</p>
                    <p className="text-slate-400 m-0">
                      Fix: {issue.recommendation}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="dcs-btn dcs-btn-sm"
                    onClick={() => onEditScene(issue.sceneId)}
                  >
                    <Edit3 size={12} />
                    <span>Inspect Clip</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Per-Clip Approval Table */}
      <div className="dcs-carbon-card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 font-studio-mono text-[11px] text-slate-400">
                <th className="py-3 px-4 font-medium">Clip</th>
                <th className="py-3 px-4 font-medium">Framing & Motion</th>
                <th className="py-3 px-4 font-medium">Vocal Mode</th>
                <th className="py-3 px-4 font-medium">Assets</th>
                <th className="py-3 px-4 font-medium">Checks</th>
                <th className="py-3 px-4 font-medium text-right">Sign-Off</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {scenes.map((scene) => {
                const warnings = detectLocalClipWarnings(scene);
                return (
                  <tr
                    key={scene.id}
                    className="hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onEditScene(scene.id)}
                        className="text-left bg-transparent border-0 p-0 cursor-pointer group"
                      >
                        <div className="font-studio-mono text-[11px] text-amber-400">
                          CLIP {String(scene.sceneNumber).padStart(2, '0')}
                        </div>
                        <div className="font-medium text-slate-100 group-hover:text-blue-300">
                          {scene.title}
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-4 font-studio-mono text-[11px] text-slate-300">
                      {scene.aspectRatio} · {scene.durationSeconds}s · {scene.cameraMovement}
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      {scene.lipSync ? 'Vocal Lip-Sync' : 'Instrumental'}
                    </td>
                    <td className="py-3 px-4 font-studio-mono text-[11px] text-slate-400">
                      {scene.startAsset ? 'A' : '—'} / {scene.landingAsset ? 'C' : '—'} /{' '}
                      {scene.previewVideo ? 'VID' : '—'}
                    </td>
                    <td className="py-3 px-4">
                      {warnings.length === 0 ? (
                        <span className="text-emerald-400">Clean</span>
                      ) : (
                        <span className="text-amber-300">
                          {warnings.length} alert(s)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onToggleApprove(scene.id)}
                        className={`dcs-btn dcs-btn-sm ${
                          scene.approved ? 'dcs-btn-approved' : ''
                        }`}
                      >
                        {scene.approved ? <Check size={13} /> : <Lock size={13} />}
                        <span>{scene.approved ? 'Approved' : 'Approve'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={approvedCount === 0}
          onClick={onProceedToRender}
          className="dcs-btn dcs-btn-primary"
        >
          Open Prompt & Render Queue ({approvedCount} Approved)
        </button>
      </div>
    </div>
  );
};
