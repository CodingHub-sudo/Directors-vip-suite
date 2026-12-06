import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileText,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type {
  AspectRatioOption,
  CameraMovementOption,
  ContinuityBible,
  DirectorScene,
  RenderModelOption,
  TransitionTypeOption,
} from '../types';
import { buildRenderPrompt, downloadTextFile } from '../utils/studioEngine';

interface BatchScriptImporterProps {
  scenes: DirectorScene[];
  continuityBible: ContinuityBible;
  onSetScenes: (scenes: DirectorScene[]) => void;
  onResetSample: () => void;
  onClose: () => void;
}

export const BatchScriptImporter: React.FC<BatchScriptImporterProps> = ({
  scenes,
  continuityBible,
  onSetScenes,
  onResetSample,
  onClose,
}) => {
  const [importMode, setImportMode] = useState<'text' | 'json'>('text');
  const [rawText, setRawText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleImport = () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!rawText.trim()) {
      setErrorMsg('Paste structured script text or a JSON manifest before importing.');
      return;
    }

    try {
      const trimmed = rawText.trim();
      const isJson =
        importMode === 'json' || trimmed.startsWith('[') || trimmed.startsWith('{');

      if (isJson) {
        let parsed: unknown = JSON.parse(trimmed);
        if (!Array.isArray(parsed) && typeof parsed === 'object' && parsed !== null) {
          const obj = parsed as Record<string, unknown>;
          const candidate =
            obj.scenes ?? obj.clips ?? obj.shots ?? obj.production ?? obj.data;
          parsed = Array.isArray(candidate) ? candidate : [obj];
        }

        if (!Array.isArray(parsed) || parsed.length === 0) {
          throw new Error(
            'JSON must be an array of clips or an object containing a "scenes" or "clips" array.'
          );
        }

        const formatted: DirectorScene[] = parsed.map((raw, i) => {
          const sc = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
          let startP = String(
            sc.startPrompt ?? sc.start_prompt ?? sc.start ?? ''
          ).trim();
          let connP = String(
            sc.connectionPrompt ??
              sc.connection_prompt ??
              sc.motionPrompt ??
              sc.motion_prompt ??
              sc.inBetween ??
              sc.motion ??
              ''
          ).trim();
          let landingP = String(
            sc.landingPrompt ?? sc.landing_prompt ?? sc.landing ?? ''
          ).trim();
          const legacyPrompt = String(sc.prompt ?? '').trim();

          if (legacyPrompt && (!startP || !connP || !landingP)) {
            const startMatch = legacyPrompt.match(
              /Start:\s*([\s\S]*?)(?=(?:Connection|In-between|Middle|Motion|Landing):|$)/i
            );
            const connMatch = legacyPrompt.match(
              /(?:Connection|In-between|Middle|Motion):\s*([\s\S]*?)(?=(?:Landing):|$)/i
            );
            const landingMatch = legacyPrompt.match(/Landing:\s*([\s\S]*?)$/i);

            if (startMatch?.[1]?.trim()) startP = startP || startMatch[1].trim();
            if (connMatch?.[1]?.trim()) connP = connP || connMatch[1].trim();
            if (landingMatch?.[1]?.trim()) landingP = landingP || landingMatch[1].trim();
            if (!startP && !connP && !landingP) connP = legacyPrompt;
          }

          const transObj =
            typeof sc.transition === 'object' && sc.transition !== null
              ? (sc.transition as Record<string, unknown>)
              : null;

          const transType = String(
            transObj?.type ??
              (typeof sc.transition === 'string' ? sc.transition : '') ??
              sc.transitionType ??
              'Cross Dissolve'
          ) as TransitionTypeOption;

          const audioCue = String(sc.audioCue ?? sc.audio_cue ?? '').trim();
          const explicitLipSync =
            typeof sc.lipSync === 'boolean'
              ? sc.lipSync
              : /["“”']/.test(audioCue);

          return {
            id: String(sc.id || `scene-${Date.now()}-${i + 1}`),
            sceneNumber: Number(sc.sceneNumber ?? sc.scene_number ?? i + 1) || i + 1,
            title: String(sc.title || `Scene ${i + 1}`),
            setting: String(sc.setting || 'EXT'),
            location: String(sc.location || 'Location Unspecified'),
            timeOfDay: String(sc.timeOfDay || 'NIGHT'),
            startAsset: null,
            landingAsset: null,
            previewVideo: null,
            startPrompt: startP,
            connectionPrompt: connP,
            landingPrompt: landingP,
            startPromptSource: startP ? 'manifest' : undefined,
            connectionPromptSource: connP ? 'manifest' : undefined,
            landingPromptSource: landingP ? 'manifest' : undefined,
            startFrameFilename:
              typeof sc.startFrameFilename === 'string'
                ? sc.startFrameFilename
                : typeof sc.start_frame_filename === 'string'
                ? sc.start_frame_filename
                : undefined,
            landingFrameFilename:
              typeof sc.landingFrameFilename === 'string'
                ? sc.landingFrameFilename
                : typeof sc.landing_frame_filename === 'string'
                ? sc.landing_frame_filename
                : undefined,
            cameraMovement: (String(
              sc.cameraMovement ?? sc.camera_movement ?? 'Slow Dolly Push-In'
            ) || 'Slow Dolly Push-In') as CameraMovementOption,
            durationSeconds:
              Number(sc.durationSeconds ?? sc.duration_seconds ?? sc.duration ?? 5) || 5,
            aspectRatio: (String(
              sc.aspectRatio ?? sc.aspect_ratio ?? '16:9'
            ) || '16:9') as AspectRatioOption,
            renderModel: (String(
              sc.renderModel ?? sc.renderModelDisplayName ?? sc.model ?? 'Omni 1.2 Flash'
            ) || 'Omni 1.2 Flash') as RenderModelOption,
            audioCue,
            lipSync: explicitLipSync,
            transition: {
              type: transType || 'Cross Dissolve',
              outgoingDirection: String(
                transObj?.outgoingDirection ??
                  sc.outgoingDirection ??
                  sc.outgoing_direction ??
                  ''
              ),
              incomingDirection: String(
                transObj?.incomingDirection ??
                  sc.incomingDirection ??
                  sc.incoming_direction ??
                  ''
              ),
            },
            approved: Boolean(sc.approved),
            status: 'idle',
          };
        });

        onSetScenes(formatted);
        setSuccessMsg(`Imported ${formatted.length} clip(s) from JSON manifest.`);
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
                Import structured A/B/C scripts or export your production package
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

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div className="dcs-preview-tabs">
              <button
                type="button"
                onClick={() => setImportMode('text')}
                className={`dcs-preview-tab ${importMode === 'text' ? 'active' : ''}`}
              >
                Formatted Text Script
              </button>
              <button
                type="button"
                onClick={() => setImportMode('json')}
                className={`dcs-preview-tab ${importMode === 'json' ? 'active' : ''}`}
              >
                JSON Manifest
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onResetSample();
                onClose();
              }}
              className="dcs-btn dcs-btn-sm"
            >
              <RotateCcw size={13} />
              <span>Restore Sample Music Video</span>
            </button>
          </div>

          <p className="text-xs text-slate-400 m-0">
            {importMode === 'text'
              ? 'Separate clips with "Scene 1: Title" and optional A:/B:/C:/Audio:/Camera:/Transition: lines.'
              : 'Paste a JSON array of scene objects (or an object containing a "scenes" or "clips" array).'}
          </p>

          <textarea
            rows={11}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            className="dcs-prompt-well font-studio-mono text-xs min-h-[240px]"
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
            <button type="button" onClick={onClose} className="dcs-btn dcs-btn-sm">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImport}
              className="dcs-btn dcs-btn-sm dcs-btn-primary"
            >
              <Upload size={13} />
              <span>Import & Replace Script</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
