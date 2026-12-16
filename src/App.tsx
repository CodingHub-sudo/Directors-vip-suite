import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Images,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Contrast,
} from 'lucide-react';
import type {
  BlockingSlateSpec,
  ContinuityAuditReport,
  ContinuityBible,
  DirectorScene,
  StudioTab,
  SeamPlan,
} from './types';
import {
  DEFAULT_CONTINUITY_BIBLE,
  SAMPLE_MUSIC_VIDEO_SCENES,
  createBlankScene,
} from './data/sampleProject';
import { fileToDataUrl, renderBlockingSlatePng } from './utils/studioEngine';
import { DirectorConsole } from './components/DirectorConsole';
import { BatchScriptImporter } from './components/BatchScriptImporter';
import { BulkMediaMatcherModal } from './components/BulkMediaMatcherModal';
import { ShotDirectionReconciliationModal } from './components/ShotDirectionReconciliationModal';
import { ContinuityBibleModal } from './components/ContinuityBibleModal';
import { ApprovalGateView } from './components/ApprovalGateView';
import { RenderQueueView } from './components/RenderQueueView';
import { SequencePlayer } from './components/SequencePlayer';
import { ContinuityWorkspace } from './components/ContinuityWorkspace';
import { getSeam, makeSeam, seamFingerprint, sumSeconds } from './utils/continuityEngine';

const STORAGE_SCENES_KEY = 'dcs_scenes_v2';
const STORAGE_BIBLE_KEY = 'dcs_bible_v2';

function loadPersistedScenes(): DirectorScene[] {
  try {
    const raw = localStorage.getItem(STORAGE_SCENES_KEY);
    if (!raw) return SAMPLE_MUSIC_VIDEO_SCENES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Fall back to sample project
  }
  return SAMPLE_MUSIC_VIDEO_SCENES;
}

function loadPersistedBible(): ContinuityBible {
  try {
    const raw = localStorage.getItem(STORAGE_BIBLE_KEY);
    if (!raw) return DEFAULT_CONTINUITY_BIBLE;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return { ...DEFAULT_CONTINUITY_BIBLE, ...parsed };
    }
  } catch {
    // Fall back to default bible
  }
  return DEFAULT_CONTINUITY_BIBLE;
}

const NAV_TABS: Array<{ id: StudioTab; label: string }> = [
  { id: 'console', label: 'Studio Console' },
  { id: 'continuity', label: 'Continuity' },
  { id: 'approval', label: 'Approval Gate' },
  { id: 'render', label: 'Render Queue' },
  { id: 'timeline', label: 'Sequence Player' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('console');
  const [scenes, setScenes] = useState<DirectorScene[]>(loadPersistedScenes);
  const [continuityBible, setContinuityBible] = useState<ContinuityBible>(
    loadPersistedBible
  );
  const [activeSceneId, setActiveSceneId] = useState<string>(
    () => loadPersistedScenes()[0]?.id || ''
  );

  const bibleRef = useRef(continuityBible);
  bibleRef.current = continuityBible;
  const [theme, setTheme] = useState<'obsidian' | 'titanium'>(() => {
    try { return localStorage.getItem('dcs_theme') === 'titanium' ? 'titanium' : 'obsidian'; }
    catch { return 'obsidian'; }
  });
  useEffect(() => {
    document.documentElement.dataset.studioTheme = theme;
    try { localStorage.setItem('dcs_theme', theme); } catch {}
  }, [theme]);

  const handleSaveSeam = (id: string, seam: SeamPlan, expected?: SeamPlan) => {
    setScenes(prev => {
      const index = prev.findIndex(item => item.id === id);
      const from = prev[index], to = prev[index + 1];
      if (index < 0 || !to || to.id !== seam.toSceneId ||
          seam.sourceFingerprint !== seamFingerprint(from, to, bibleRef.current)) return prev;
      if (expected && JSON.stringify(getSeam(from, to, bibleRef.current)) !== JSON.stringify(expected)) return prev;
      return prev.map(item => item.id === id ? {...item, transition: {...item.transition, seam}} : item);
    });
  };

  const handleBuildMissingSeams = () => setScenes(prev => prev.map((item, index) => {
    const next = prev[index + 1];
    if (!next || item.transition.seam?.toSceneId === next.id) return item;
    return {...item, transition: {...item.transition, seam: makeSeam(item, next, bibleRef.current)}};
  }));

  const addDraft = (draft: DirectorScene[], replace: boolean) => {
    setScenes(prev => {
      const base = replace ? [] : prev;
      const start = base.reduce((max,item) => Math.max(max,item.sceneNumber),0);
      const numbered = draft.map((item,i)=>({...item, sceneNumber:start+i+1}));
      return [...base,...numbered];
    });
    if (replace && draft[0]) setActiveSceneId(draft[0].id);
  };

  // Modals
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [pendingImportFile, setPendingImportFile] = useState<{
    name: string;
    content: string;
  } | null>(null);
  const [isBulkMediaOpen, setIsBulkMediaOpen] = useState(false);
  const [isReconciliationOpen, setIsReconciliationOpen] = useState(false);
  const [isBibleOpen, setIsBibleOpen] = useState(false);

  // Async AI states
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [auditing, setAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditReport, setAuditReport] = useState<ContinuityAuditReport | null>(
    null
  );

  // Persist lightweight state (exclude ephemeral blob: video URLs)
  useEffect(() => {
    try {
      const serializable = scenes.map((sc) => ({
        ...sc,
        startAsset:
          sc.startAsset && !sc.startAsset.url.startsWith('blob:')
            ? sc.startAsset
            : null,
        landingAsset:
          sc.landingAsset && !sc.landingAsset.url.startsWith('blob:')
            ? sc.landingAsset
            : null,
        previewVideo:
          sc.previewVideo && !sc.previewVideo.url.startsWith('blob:')
            ? sc.previewVideo
            : null,
      }));
      localStorage.setItem(STORAGE_SCENES_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore storage quota errors for large base64 uploads
    }
  }, [scenes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BIBLE_KEY, JSON.stringify(continuityBible));
    } catch {
      // Ignore storage errors
    }
  }, [continuityBible]);

  // Ensure activeSceneId always points to an existing clip
  useEffect(() => {
    if (scenes.length > 0 && !scenes.some((s) => s.id === activeSceneId)) {
      setActiveSceneId(scenes[0].id);
    }
  }, [scenes, activeSceneId]);

  const approvedCount = scenes.filter((s) => s.approved).length;
  const totalDuration = sumSeconds(scenes.map(s=>s.durationSeconds));

  const handleUpdateScene = (id: string, patch: Partial<DirectorScene>) => {
    setScenes((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleUpdateTransition = (
    id: string,
    patch: Partial<DirectorScene['transition']>
  ) => {
    setScenes((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, transition: { ...item.transition, ...patch } }
          : item
      )
    );
  };

  const handleAddScene = () => {
    const nextNum =
      scenes.reduce((max, s) => Math.max(max, s.sceneNumber), 0) + 1;
    const created = createBlankScene(nextNum);
    setScenes((prev) => [...prev, created]);
    setActiveSceneId(created.id);
    setActiveTab('console');
  };

  const handleDeleteScene = (id: string) => {
    setScenes((prev) =>
      prev
        .filter((s) => s.id !== id)
        .map((s, idx) => ({ ...s, sceneNumber: idx + 1 }))
    );
  };

  const handleSwapAC = (id: string) => {
    setScenes((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              startAsset: item.landingAsset,
              landingAsset: item.startAsset,
              startPrompt: item.landingPrompt,
              landingPrompt: item.startPrompt,
              startPromptSource: item.landingPromptSource,
              landingPromptSource: item.startPromptSource,
            }
          : item
      )
    );
  };

  const handleUploadFrameAsset = async (
    id: string,
    slot: 'start' | 'landing',
    file: File
  ) => {
    setStatusError(null);
    try {
      const isVideo = file.type.startsWith('video/');
      const url = isVideo ? URL.createObjectURL(file) : await fileToDataUrl(file);
      const asset = {
        url,
        mimeType: file.type || (isVideo ? 'video/mp4' : 'image/png'),
        kind: (isVideo ? 'video' : 'image') as 'image' | 'video',
        name: file.name,
      };
      handleUpdateScene(
        id,
        slot === 'start' ? { startAsset: asset } : { landingAsset: asset }
      );
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Unable to load frame file.'
      );
    }
  };

  const handleClearFrameAsset = (id: string, slot: 'start' | 'landing') => {
    handleUpdateScene(
      id,
      slot === 'start' ? { startAsset: null } : { landingAsset: null }
    );
  };

  const handleUploadPreviewVideo = (id: string, file: File) => {
    setStatusError(null);
    const url = URL.createObjectURL(file);
    handleUpdateScene(id, {
      previewVideo: {
        url,
        mimeType: file.type || 'video/mp4',
        kind: 'video',
        name: file.name,
      },
      status: 'rendered',
    });
  };

  const handleClearPreviewVideo = (id: string) => {
    handleUpdateScene(id, { previewVideo: null, status: 'ready' });
  };

  const handleGenerateBlockingSlate = async (
    id: string,
    slot: 'start' | 'landing'
  ) => {
    const target = scenes.find((s) => s.id === id);
    if (!target) return;
    setStatusError(null);
    setBusySlot(`${id}-${slot}`);

    try {
      const res = await fetch('/api/ai/blocking-slate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scene: target,
          slot,
          continuityBible,
        }),
      });
      const data = (await res.json()) as BlockingSlateSpec & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate optical blocking slate.');
      }

      const dataUrl = renderBlockingSlatePng(target, slot, data);
      const asset = {
        url: dataUrl,
        mimeType: 'image/png',
        kind: 'image' as const,
        name: `clip_${String(target.sceneNumber).padStart(2, '0')}_${slot}_slate.png`,
        isBlockingSlate: true,
      };

      handleUpdateScene(
        id,
        slot === 'start'
          ? {
              startAsset: asset,
              startPrompt:
                target.startPrompt.trim() || data.refinedPrompt || target.startPrompt,
            }
          : {
              landingAsset: asset,
              landingPrompt:
                target.landingPrompt.trim() || data.refinedPrompt || target.landingPrompt,
            }
      );
    } catch (err) {
      setStatusError(
        err instanceof Error
          ? err.message
          : 'Failed to create Gemini blocking slate.'
      );
    } finally {
      setBusySlot(null);
    }
  };

  const handleRunContinuityAudit = async () => {
    setAuditing(true);
    setAuditError(null);
    try {
      const res = await fetch('/api/ai/audit-continuity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenes,
          continuityBible,
        }),
      });
      const data = (await res.json()) as {
        summary?: string;
        issues?: ContinuityAuditReport['issues'];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Continuity audit failed.');
      }
      setAuditReport({
        summary: data.summary || 'Timeline continuity audit completed.',
        issues: Array.isArray(data.issues) ? data.issues : [],
        auditedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    } catch (err) {
      setAuditError(
        err instanceof Error ? err.message : 'Unable to complete continuity audit.'
      );
    } finally {
      setAuditing(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* STRICT 3-ZONE TITANIUM TOP BAR */}
      <header className="titanium-grain dcs-topbar sticky top-0 z-30 h-14 px-3 sm:px-5 flex items-center justify-between gap-3">
        {/* Zone 1: Single-line Wordmark */}
        <a
          href="#console"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('console');
          }}
          className="font-studio-display text-[22px] font-bold tracking-[0.06em] uppercase text-slate-100 no-underline whitespace-nowrap shrink-0"
        >
          Director Cut Studio
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav
          aria-label="Studio workflow stages"
          className="hidden lg:flex items-center gap-5"
        >
          {NAV_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-1 text-[13px] font-medium bg-transparent border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-blue-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleAddScene}
            className="dcs-btn dcs-btn-primary"
          >
            <Plus size={14} />
            <span>Add Scene</span>
          </button>
        </div>
      </header>

      {/* Mobile Navigation Strip (visible below md) */}
      <div className="lg:hidden dcs-command-strip flex items-center gap-1 px-4 py-2 border-b border-white/10 overflow-x-auto">
        {NAV_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap border-0 cursor-pointer ${
              activeTab === tab.id
                ? 'bg-blue-500/20 text-white'
                : 'bg-transparent text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Workspace Command Strip (Project Metadata + Production Tools) */}
      <div className="dcs-command-strip px-5 py-2.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="font-semibold text-slate-100">
            {continuityBible.projectTitle}
          </span>
          <span aria-hidden="true">·</span>
          <span>{continuityBible.artistName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-studio-mono">{continuityBible.bpm} BPM</span>
          <span aria-hidden="true">·</span>
          <span className="font-studio-mono">
            {scenes.length} {scenes.length === 1 ? 'Clip' : 'Clips'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-studio-mono">{totalDuration}s</span>
          <span aria-hidden="true">·</span>
          <span className="font-studio-mono text-emerald-400">
            {approvedCount}/{scenes.length} Approved
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="dcs-btn dcs-btn-sm" title="Switch studio finish" onClick={() => setTheme(theme === 'obsidian' ? 'titanium' : 'obsidian')}>
            <Contrast size={14}/><span>{theme === 'obsidian' ? 'Obsidian' : 'Titanium'}</span>
          </button>
          <button
            type="button"
            className="dcs-btn dcs-btn-sm"
            disabled={scenes.length === 0}
            onClick={() => setIsReconciliationOpen(true)}
          >
            <Sparkles size={13} className="text-blue-400" />
            <span>Complete Shot Directions</span>
          </button>

          <button
            type="button"
            className="dcs-btn dcs-btn-sm"
            onClick={() => setIsBibleOpen(true)}
          >
            <Lock size={13} className="text-amber-400" />
            <span>Continuity Lock</span>
          </button>

          <button
            type="button"
            className="dcs-btn dcs-btn-sm"
            onClick={() => setIsBulkMediaOpen(true)}
          >
            <Images size={13} />
            <span>Bulk Media</span>
          </button>

          <button
            type="button"
            className="dcs-btn dcs-btn-sm"
            onClick={() => {
              setPendingImportFile(null);
              setIsImporterOpen(true);
            }}
          >
            <FileText size={13} />
            <span>Import JSON / Script</span>
          </button>

          {activeTab !== 'approval' && (
            <button
              type="button"
              className="dcs-btn dcs-btn-sm"
              onClick={() => {
                setActiveTab('approval');
                if (!auditReport && !auditing) {
                  handleRunContinuityAudit();
                }
              }}
            >
              <ShieldCheck size={13} className="text-emerald-400" />
              <span>Audit Timeline</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Global Action Error Banner */}
      {statusError && (
        <div
          role="alert"
          className="mx-5 mt-3 px-4 py-2.5 rounded-[6px] bg-rose-950/35 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-3"
        >
          <span>{statusError}</span>
          <button
            type="button"
            className="text-rose-300 hover:text-white bg-transparent border-0 cursor-pointer text-xs"
            onClick={() => setStatusError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Studio Content */}
      <main className="flex-1 p-5 max-w-[1600px] w-full mx-auto">
        {activeTab === 'continuity' ? (
          <ContinuityWorkspace scenes={scenes} bible={continuityBible} activeSceneId={activeSceneId} onSaveSeam={handleSaveSeam} onBuildMissing={handleBuildMissingSeams} onAppend={(draft)=>addDraft(draft,false)} onNewSequence={(draft)=>addDraft(draft,true)} onEditBible={()=>setIsBibleOpen(true)} onOpenScene={(id)=>{setActiveSceneId(id);setActiveTab('console');}} />
        ) : scenes.length === 0 ? (
          <div className="dcs-carbon-card max-w-md mx-auto my-20 text-center space-y-3 py-8">
            <h2 className="text-base font-semibold text-white m-0">
              No Clips in Timeline
            </h2>
            <p className="text-xs text-slate-400 m-0">
              Create your first A · START → B · CONNECTION → C · LANDING clip or import an existing script manifest.
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                className="dcs-btn dcs-btn-primary"
                onClick={handleAddScene}
              >
                <Plus size={14} />
                <span>Add First Scene</span>
              </button>
              <button
                type="button"
                className="dcs-btn"
                onClick={() => setIsImporterOpen(true)}
              >
                <FileText size={14} />
                <span>Import Script</span>
              </button>
            </div>
          </div>
        ) : activeTab === 'console' ? (
          <DirectorConsole
            scenes={scenes}
            activeSceneId={activeSceneId}
            continuityBible={continuityBible}
            busySlot={busySlot}
            onSelectScene={setActiveSceneId}
            onUpdateScene={handleUpdateScene}
            onUpdateTransition={handleUpdateTransition}
            onSwapAC={handleSwapAC}
            onDeleteScene={handleDeleteScene}
            onUploadFrameAsset={handleUploadFrameAsset}
            onClearFrameAsset={handleClearFrameAsset}
            onUploadPreviewVideo={handleUploadPreviewVideo}
            onClearPreviewVideo={handleClearPreviewVideo}
            onGenerateBlockingSlate={handleGenerateBlockingSlate}
            onOpenContinuity={()=>setActiveTab('continuity')}
          />
        ) : activeTab === 'approval' ? (
          <ApprovalGateView
            scenes={scenes}
            auditReport={auditReport}
            auditing={auditing}
            auditError={auditError}
            onRunAudit={handleRunContinuityAudit}
            onToggleApprove={(id) => {
              const target = scenes.find((s) => s.id === id);
              if (target) handleUpdateScene(id, { approved: !target.approved });
            }}
            onApproveAll={(approved) =>
              setScenes((prev) => prev.map((s) => ({ ...s, approved })))
            }
            onEditScene={(id) => {
              setActiveSceneId(id);
              setActiveTab('console');
            }}
            onProceedToRender={() => setActiveTab('render')}
          />
        ) : activeTab === 'render' ? (
          <RenderQueueView
            scenes={scenes}
            continuityBible={continuityBible}
            onEditScene={(id) => {
              setActiveSceneId(id);
              setActiveTab('console');
            }}
            onUploadPreviewVideo={handleUploadPreviewVideo}
            onOpenSequence={() => setActiveTab('timeline')}
          />
        ) : (
          <SequencePlayer
            scenes={scenes}
            continuityBible={continuityBible}
            onEditScene={(id) => {
              setActiveSceneId(id);
              setActiveTab('console');
            }}
          />
        )}
      </main>

      {/* Modals (On-Demand Only — Zero Arrival Popups) */}
      {isImporterOpen && (
        <BatchScriptImporter
          scenes={scenes}
          continuityBible={continuityBible}
          initialFileContent={pendingImportFile}
          onSetScenes={(imported) => {
            setScenes(imported);
            if (imported[0]) setActiveSceneId(imported[0].id);
            setActiveTab('console');
          }}
          onUpdateContinuityBible={(patch) =>
            setContinuityBible((prev) => ({ ...prev, ...patch }))
          }
          onResetSample={() => {
            setScenes(SAMPLE_MUSIC_VIDEO_SCENES);
            setContinuityBible(DEFAULT_CONTINUITY_BIBLE);
            setActiveSceneId(SAMPLE_MUSIC_VIDEO_SCENES[0].id);
          }}
          onClose={() => {
            setIsImporterOpen(false);
            setPendingImportFile(null);
          }}
        />
      )}

      <BulkMediaMatcherModal
        isOpen={isBulkMediaOpen}
        scenes={scenes}
        onApplyMatches={setScenes}
        onJsonFileDetected={(file) => {
          setIsBulkMediaOpen(false);
          setPendingImportFile(file);
          setIsImporterOpen(true);
        }}
        onClose={() => setIsBulkMediaOpen(false)}
      />

      <ShotDirectionReconciliationModal
        isOpen={isReconciliationOpen}
        scenes={scenes}
        continuityBible={continuityBible}
        onApplyReconciliation={setScenes}
        onClose={() => setIsReconciliationOpen(false)}
      />

      <ContinuityBibleModal
        isOpen={isBibleOpen}
        bible={continuityBible}
        onSave={setContinuityBible}
        onClose={() => setIsBibleOpen(false)}
      />
    </div>
  );
}

