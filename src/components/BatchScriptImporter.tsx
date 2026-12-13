import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileJson,
  FileText,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {
  CameraMovementOption,
  ContinuityBible,
  DirectorScene,
  TransitionTypeOption,
} from '../types';
import { buildRenderPrompt, downloadTextFile } from '../utils/studioEngine';
import {
  normalizeSceneRecord,
  parseJsonScript,
} from '../utils/jsonScriptParser';

interface BatchScriptImporterProps {
  scenes: DirectorScene[];
  continuityBible: ContinuityBible;
  initialFileContent?: { name: string; content: string } | null;
  onSetScenes: (scenes: DirectorScene[]) => void;
  onUpdateContinuityBible?: (patch: Partial<ContinuityBible>) => void;
  onResetSample: () => void;
  onClose: () => void;
}

export const BatchScriptImporter: React.FC<BatchScriptImporterProps> = ({
  scenes,
  continuityBible,
  initialFileContent,
  onSetScenes,
  onUpdateContinuityBible,
  onResetSample,
  onClose,
}) => {
  const [importMode, setImportMode] = useState<'text' | 'json'>('json');
  const [rawText, setRawText] = useState('');
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isAiMapping, setIsAiMapping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialFileContent?.content) {
      setRawText(initialFileContent.content);
      setLoadedFileName(initialFileContent.name);
      const trimmed = initialFileContent.content.trim();
      if (
        initialFileContent.name.toLowerCase().endsWith('.json') ||
        trimmed.startsWith('{') ||
        trimmed.startsWith('[')
      ) {
        setImportMode('json');
      } else {
        setImportMode('text');
      }
    }
  }, [initialFileContent]);

  // Live preview of heuristic JSON parsing so user immediately sees which boxes will fill
  const livePreview = useMemo(() => {
    const trimmed = rawText.trim();
    if (!trimmed) return null;
    const looksJson =
      importMode === 'json' ||
      trimmed.startsWith('{') ||
      trimmed.startsWith('[') ||
      trimmed.startsWith('```');
    if (!looksJson) return null;
    try {
      return { ok: true as const, result: parseJsonScript(trimmed) };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : 'Invalid JSON syntax',
      };
    }
  }, [rawText, importMode]);

  const handleLoadLocalFile = async (file: File | undefined | null) => {
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const text = await file.text();
      setRawText(text);
      setLoadedFileName(file.name);
      const trimmed = text.trim();
      if (
        file.name.toLowerCase().endsWith('.json') ||
        trimmed.startsWith('{') ||
        trimmed.startsWith('[')
      ) {
        setImportMode('json');
      } else {
        setImportMode('text');
      }
    } catch {
      setErrorMsg(`Unable to read ${file.name}.`);
    }
  };

  const runAiSmartMap = async (sourceJson: string): Promise<boolean> => {
    setIsAiMapping(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/ai/map-json-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawJson: sourceJson }),
      });
      const data = (await res.json()) as {
        scenes?: Record<string, unknown>[];
        continuityBible?: Partial<ContinuityBible>;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.scenes) || data.scenes.length === 0) {
        throw new Error(
          data.error || 'AI could not map any clips from this JSON structure.'
        );
      }
      const mappedScenes = data.scenes.map((sc, i) => normalizeSceneRecord(sc, i));
      if (data.continuityBible && onUpdateContinuityBible) {
        onUpdateContinuityBible(data.continuityBible);
      }
      onSetScenes(mappedScenes);
      setSuccessMsg(
        `AI Smart-Mapped ${mappedScenes.length} clip(s) and populated all detected fields.`
      );
      setTimeout(onClose, 900);
      return true;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'AI Smart-Map failed for this JSON.'
      );
      return false;
    } finally {
      setIsAiMapping(false);
    }
  };

  const handleImport = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!rawText.trim()) {
      setErrorMsg('Upload a .json/.txt file or paste script content before importing.');
      return;
    }

    try {
      const trimmed = rawText.trim();
      const isJson =
        importMode === 'json' ||
        trimmed.startsWith('[') ||
        trimmed.startsWith('{') ||
        trimmed.startsWith('```');

      if (isJson) {
        const result = parseJsonScript(trimmed);
        const { scenes: parsedScenes, continuityBiblePatch, stats } = result;

        // If custom JSON keys caused most A/B/C boxes to be empty, automatically invoke
        // server-side Gemini Smart-Map so the user never gets blank boxes!
        const filledAnyPrompt = parsedScenes.filter(
          (s) =>
            Boolean(s.startPrompt.trim()) ||
            Boolean(s.connectionPrompt.trim()) ||
            Boolean(s.landingPrompt.trim())
        ).length;

        if (filledAnyPrompt === 0 || filledAnyPrompt < Math.ceil(parsedScenes.length * 0.5)) {
          const aiOk = await runAiSmartMap(trimmed);
          if (aiOk) return;
          // If AI endpoint is unavailable, still fall through if at least some data exists
          if (filledAnyPrompt === 0) return;
        }

        if (continuityBiblePatch && onUpdateContinuityBible) {
          onUpdateContinuityBible(continuityBiblePatch);
        }
        onSetScenes(parsedScenes);
        setSuccessMsg(
          `Imported ${stats.totalClips} clip(s) — A: ${stats.withStart}/${stats.totalClips}, B: ${stats.withConnection}/${stats.totalClips}, C: ${stats.withLanding}/${stats.totalClips}.`
        );
        setTimeout(onClose, 900);
        return;
      }

      // Structured Text Parser
      const blocks = trimmed
        .split(/(?=(?:Scene|CLIP|\[SCENE\])\s*\d+)/i)
        .filter((b) => b.trim().length > 0);

      if (blocks.length === 0) {
        throw new Error(
          'Could not detect scene headers. Separate clips using "Scene 1: Title", "Scene 2: Title", etc.'
        );
      }

      const parsedScenes: DirectorScene[] = blocks.map((block, idx) => {
        const lines = block
          .trim()
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        const firstLine = lines[0] || `Scene ${idx + 1}`;
        const titleClean =
          firstLine.replace(/^(Scene|CLIP|\[SCENE\])\s*\d*[:\-.]?\s*/i, '') ||
          `Scene ${idx + 1}`;

        let startPrompt = '';
        let connectionPrompt = '';
        let landingPrompt = '';
        let audioCue = '';
        let transitionType: TransitionTypeOption = 'Cross Dissolve';
        let cameraMovement: CameraMovementOption = 'Slow Dolly Push-In';
        let lipSync = false;

        lines.slice(1).forEach((line) => {
          if (/^(A|Start|Opening):/i.test(line)) {
            startPrompt = line.replace(/^(A|Start|Opening):/i, '').trim();
          } else if (/^(B|Connection|Motion|Bridge):/i.test(line)) {
            connectionPrompt = line
              .replace(/^(B|Connection|Motion|Bridge):/i, '')
              .trim();
          } else if (/^(C|Landing|Ending):/i.test(line)) {
            landingPrompt = line.replace(/^(C|Landing|Ending):/i, '').trim();
          } else if (/^(Audio|Vocal|Lyric|Audio Cue|SFX):/i.test(line)) {
            audioCue = line
              .replace(/^(Audio|Vocal|Lyric|Audio Cue|SFX):/i, '')
              .trim();
            if (/["“”']/.test(audioCue) || /^Vocal|Lyric/i.test(line)) {
              lipSync = true;
            }
          } else if (/^(Transition|Cut):/i.test(line)) {
            transitionType = line
              .replace(/^(Transition|Cut):/i, '')
              .trim() as TransitionTypeOption;
          } else if (/^(Camera|Movement):/i.test(line)) {
            cameraMovement = line
              .replace(/^(Camera|Movement):/i, '')
              .trim() as CameraMovementOption;
          } else {
            connectionPrompt += (connectionPrompt ? ' ' : '') + line;
          }
        });

        return {
          id: `scene-imported-${Date.now()}-${idx + 1}`,
          sceneNumber: idx + 1,
          title: titleClean,
          setting: 'EXT',
          location: 'Location Unspecified',
          timeOfDay: 'NIGHT',
          startAsset: null,
          landingAsset: null,
          previewVideo: null,
          startPrompt,
          connectionPrompt: connectionPrompt || titleClean,
          landingPrompt,
          startPromptSource: startPrompt ? 'manifest' : undefined,
          connectionPromptSource: 'manifest',
          landingPromptSource: landingPrompt ? 'manifest' : undefined,
          cameraMovement,
          durationSeconds: 5,
          aspectRatio: '16:9',
          renderModel: 'Omni 1.2 Flash',
          audioCue,
          lipSync,
          transition: {
            type: transitionType,
            outgoingDirection: '',
            incomingDirection: '',
          },
          approved: false,
          status: 'idle',
        };
      });

      onSetScenes(parsedScenes);
      setSuccessMsg(`Parsed ${parsedScenes.length} clip(s) from script text.`);
      setTimeout(onClose, 900);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to parse script input.'
      );
    }
  };

  const handleExportJSON = () => {
    const payload = {
      continuityBible,
      scenes: scenes.map((s) => ({
        ...s,
        compiledRenderPrompt: buildRenderPrompt(s, continuityBible),
      })),
    };
    downloadTextFile(
      JSON.stringify(payload, null, 2),
      'director_cut_manifest.json',
      'application/json'
    );
  };

  const handleExportTXT = () => {
    let txt = `DIRECTOR CUT STUDIO — PRODUCTION SCRIPT\n`;
    txt += `Project: ${continuityBible.projectTitle} (${continuityBible.artistName}) · ${continuityBible.bpm} BPM\n`;
    txt += `Total Clips: ${scenes.length} · Runtime: ${scenes.reduce((a, s) => a + s.durationSeconds, 0)}s\n`;
    txt += `====================================================================\n\n`;
    scenes.forEach((sc) => {
      txt += `CLIP ${String(sc.sceneNumber).padStart(2, '0')}: ${sc.title}\n`;
      txt += `Spec: ${sc.aspectRatio} | ${sc.durationSeconds}s | ${sc.cameraMovement} | ${sc.renderModel}\n`;
      txt += `Vocal Mode: ${sc.lipSync ? 'ACTIVE LIP-SYNC' : 'INSTRUMENTAL'} | Audio Cue: ${sc.audioCue || 'None'}\n`;
      txt += `A · START: ${sc.startPrompt || '(Unassigned)'}\n`;
      txt += `B · CONNECTION: ${sc.connectionPrompt || '(Unassigned)'}\n`;
      txt += `C · LANDING: ${sc.landingPrompt || '(Unassigned)'}\n`;
      txt += `HANDOFF (${sc.transition.type}): Out -> ${sc.transition.outgoingDirection || '—'} | In -> ${sc.transition.incomingDirection || '—'}\n`;
      txt += `COMPILED PROMPT: ${buildRenderPrompt(sc, continuityBible)}\n`;
      txt += `--------------------------------------------------------------------\n\n`;
    });
    downloadTextFile(txt, 'director_cut_script.txt', 'text/plain');
  };

  const firstPreviewScene = livePreview?.ok ? livePreview.result.scenes[0] : null;
  const lowFieldCoverage =
    livePreview?.ok &&
    livePreview.result.stats.withStart === 0 &&
    livePreview.result.stats.withConnection === 0 &&
    livePreview.result.stats.withLanding === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Batch Script Importer and Manifest"
    >
      <div className="w-full max-w-3xl rounded-[10px] overflow-hidden border border-white/15 bg-[#0e121b] shadow-2xl flex flex-col max-h-[90vh]">
        <div className="titanium-grain px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileText size={18} className="text-amber-400" />
            <div>
              <h3 className="text-sm font-semibold text-white m-0">
                Batch Script Importer & Manifest
              </h3>
              <p className="text-xs text-slate-300 m-0">
                Upload a .json or .txt script file, paste JSON directly, or export your project
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="dcs-btn dcs-btn-sm dcs-btn-icon"
            aria-label="Close importer"
          >
            <X size={15} />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.txt,application/json,text/plain"
          className="hidden"
          onChange={(e) => {
            handleLoadLocalFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Mode Tabs + File Upload Trigger */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div className="dcs-preview-tabs">
              <button
                type="button"
                onClick={() => setImportMode('json')}
                className={`dcs-preview-tab ${importMode === 'json' ? 'active' : ''}`}
              >
                JSON Manifest
              </button>
              <button
                type="button"
                onClick={() => setImportMode('text')}
                className={`dcs-preview-tab ${importMode === 'text' ? 'active' : ''}`}
              >
                Formatted Text Script
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="dcs-btn dcs-btn-sm dcs-btn-amber"
              >
                <FileJson size={13} />
                <span>Upload .JSON / .TXT File</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onResetSample();
                  onClose();
                }}
                className="dcs-btn dcs-btn-sm"
              >
                <RotateCcw size={13} />
                <span>Restore Sample</span>
              </button>
            </div>
          </div>

          {/* Drag-and-Drop File Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleLoadLocalFile(e.dataTransfer.files?.[0]);
            }}
            className={`rounded-[6px] border border-dashed px-4 py-3 flex flex-wrap items-center justify-between gap-2 transition-colors ${
              isDragging
                ? 'border-amber-400 bg-amber-950/25'
                : 'border-white/15 bg-[#080b12]'
            }`}
          >
            <div className="text-xs text-slate-300">
              {loadedFileName ? (
                <span>
                  Loaded file:{' '}
                  <strong className="font-studio-mono text-amber-300">
                    {loadedFileName}
                  </strong>
                </span>
              ) : (
                <span>
                  Drop a <span className="font-studio-mono text-amber-300">.json</span> or{' '}
                  <span className="font-studio-mono text-slate-200">.txt</span> script file here, or paste below.
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-xs text-blue-400 hover:underline bg-transparent border-0 cursor-pointer"
            >
              Browse files
            </button>
          </div>

          {/* Live Detection Preview Strip */}
          {livePreview && (
            <div
              className={`p-3 rounded-[6px] border text-xs space-y-2 ${
                !livePreview.ok
                  ? 'bg-rose-950/25 border-rose-500/35 text-rose-200'
                  : lowFieldCoverage
                  ? 'bg-amber-950/25 border-amber-500/35 text-amber-200'
                  : 'bg-emerald-950/20 border-emerald-500/30 text-emerald-200'
              }`}
            >
              {!livePreview.ok ? (
                <div className="flex items-center gap-2">
                  <AlertCircle size={14} className="text-rose-400 shrink-0" />
                  <span>JSON syntax issue: {livePreview.error}</span>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-studio-mono">
                      Detected {livePreview.result.stats.totalClips} Clip(s) · A:{' '}
                      {livePreview.result.stats.withStart}/{livePreview.result.stats.totalClips} · B:{' '}
                      {livePreview.result.stats.withConnection}/{livePreview.result.stats.totalClips} · C:{' '}
                      {livePreview.result.stats.withLanding}/{livePreview.result.stats.totalClips} · Audio:{' '}
                      {livePreview.result.stats.withAudio}/{livePreview.result.stats.totalClips}
                    </span>
                    {lowFieldCoverage && (
                      <span className="font-medium text-amber-300">
                        Custom keys detected — AI Smart-Map will run automatically on Import
                      </span>
                    )}
                  </div>

                  {firstPreviewScene && !lowFieldCoverage && (
                    <div className="pt-1.5 border-t border-white/10 text-[11px] text-slate-300 space-y-0.5">
                      <div className="font-studio-mono text-slate-200">
                        Preview Clip 01: {firstPreviewScene.title} ({firstPreviewScene.durationSeconds}s · {firstPreviewScene.cameraMovement})
                      </div>
                      {firstPreviewScene.startPrompt && (
                        <div className="truncate">
                          <span className="text-amber-400 font-studio-mono">A:</span>{' '}
                          {firstPreviewScene.startPrompt}
                        </div>
                      )}
                      {firstPreviewScene.connectionPrompt && (
                        <div className="truncate">
                          <span className="text-blue-400 font-studio-mono">B:</span>{' '}
                          {firstPreviewScene.connectionPrompt}
                        </div>
                      )}
                      {firstPreviewScene.landingPrompt && (
                        <div className="truncate">
                          <span className="text-emerald-400 font-studio-mono">C:</span>{' '}
                          {firstPreviewScene.landingPrompt}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <textarea
            rows={10}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setErrorMsg(null);
            }}
            className="dcs-prompt-well font-studio-mono text-xs min-h-[210px]"
            placeholder={
              importMode === 'text'
                ? `Scene 1: Rooftop Rain Overture\nA: Wide establishing shot of vocalist on rainy concrete rooftop...\nB: Slow dolly push-in as she lifts the vintage microphone on beat...\nC: Intimate profile close-up with warm sodium key light...\nAudio: "Every harbor light still calls your name..."\nTransition: Cross Dissolve`
                : `[\n  {\n    "title": "Rooftop Rain Overture",\n    "startPrompt": "Wide establishing shot...",\n    "connectionPrompt": "Slow dolly push-in...",\n    "landingPrompt": "Intimate close-up...",\n    "lipSync": true,\n    "audioCue": "\\"Every harbor light...\\""\n  }\n]`
            }
          />

          {errorMsg && (
            <div className="p-3 rounded-[6px] bg-rose-950/35 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle size={15} className="text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-[6px] bg-emerald-950/35 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
              <Check size={15} className="text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#121621] border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleExportJSON} className="dcs-btn dcs-btn-sm">
              <Download size={13} />
              <span>Export JSON</span>
            </button>
            <button type="button" onClick={handleExportTXT} className="dcs-btn dcs-btn-sm">
              <Download size={13} />
              <span>Export Script (.txt)</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {rawText.trim() && importMode === 'json' && (
              <button
                type="button"
                disabled={isAiMapping}
                onClick={() => runAiSmartMap(rawText.trim())}
                className="dcs-btn dcs-btn-sm"
                title="Use Gemini to intelligently map any custom JSON field names into A, B, and C boxes"
              >
                {isAiMapping ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Sparkles size={13} className="text-blue-400" />
                )}
                <span>{isAiMapping ? 'Mapping...' : 'AI Smart-Map JSON'}</span>
              </button>
            )}
            <button type="button" onClick={onClose} className="dcs-btn dcs-btn-sm">
              Cancel
            </button>
            <button
              type="button"
              disabled={isAiMapping}
              onClick={handleImport}
              className="dcs-btn dcs-btn-sm dcs-btn-primary"
            >
              {isAiMapping ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Upload size={13} />
              )}
              <span>Import & Populate Clips</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
