import React, { useState } from 'react';
import { Flow } from 'flow-sdk';
import { ScriptScene, CameraMovement } from '../types';
import {
  FileText,
  Upload,
  Download,
  Plus,
  RotateCcw,
  Sparkles,
  Check,
  AlertCircle,
  Copy,
  Sliders,
  X
} from 'lucide-react';
interface BatchScriptImporterProps {
  scenes: ScriptScene[];
  onSetScenes: (scenes: ScriptScene[]) => void;
  onResetDefault: () => void;
  onClose: () => void;
}
export const BatchScriptImporter: React.FC<BatchScriptImporterProps> = ({
  scenes,
  onSetScenes,
  onResetDefault,
  onClose,
}) => {
  const [importMode, setImportMode] = useState<'text' | 'json'>('text');
  const [rawText, setRawText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  // Parse structured text (Scene 1: Title\nPrompt...) or JSON
  const handleImport = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!rawText.trim()) {
      setErrorMsg('Please enter or paste script text or JSON before importing.');
      return;
    }
    try {
      const trimmed = rawText.trim();
      const isJsonString = importMode === 'json' || trimmed.startsWith('[') || trimmed.startsWith('{');
      if (isJsonString) {
        let parsed = JSON.parse(rawText);
        // If parsed is a single object, wrap it or look for nested array property
        if (!Array.isArray(parsed) && typeof parsed === 'object' && parsed !== null) {
          if (Array.isArray(parsed.scenes)) {
            parsed = parsed.scenes;
          } else if (Array.isArray(parsed.clips)) {
            parsed = parsed.clips;
          } else if (Array.isArray(parsed.shots)) {
            parsed = parsed.shots;
          } else if (Array.isArray(parsed.production)) {
            parsed = parsed.production;
          } else if (Array.isArray(parsed.data)) {
            parsed = parsed.data;
          } else {
            // Single scene JSON object pasted
            parsed = [parsed];
          }
        }
        if (Array.isArray(parsed) && parsed.length > 0) {
          const formatted: ScriptScene[] = parsed.map((sc: any, i: number) => {
            let startP = sc.startPrompt || sc.start_prompt || sc.startMotion || sc.start_motion || sc.start || '';
            let motionP = sc.motionPrompt || sc.motion_prompt || sc.middleMotion || sc.middle_motion || sc.inBetween || sc.in_between || sc.motion || '';
            let landingP = sc.landingPrompt || sc.landing_prompt || sc.landingMotion || sc.landing_motion || sc.landing || '';
            let rawPrompt = sc.prompt || '';
            // Extract inline Start: ... In-between: ... Landing: ... from sc.prompt string if present
            if (rawPrompt && (!startP || !motionP || !landingP)) {
              const startMatch = rawPrompt.match(/Start:\s*([\s\S]*?)(?=(?:In-between|Middle|Motion|Landing):|$)/i);
              const motionMatch = rawPrompt.match(/(?:In-between|Middle|Motion):\s*([\s\S]*?)(?=(?:Landing):|$)/i);
              const landingMatch = rawPrompt.match(/Landing:\s*([\s\S]*?)$/i);
              if (startMatch && startMatch[1].trim()) startP = startP || startMatch[1].trim();
              if (motionMatch && motionMatch[1].trim()) motionP = motionP || motionMatch[1].trim();
              if (landingMatch && landingMatch[1].trim()) landingP = landingP || landingMatch[1].trim();
              // If no explicit markers found, fallback motionP to rawPrompt if motionP is empty
              if (!startP && !motionP && !landingP) {
                motionP = rawPrompt;
              }
            }
            return {
              id: sc.id || `scene-${Date.now()}-${i}`,
              sceneNumber: sc.sceneNumber || sc.scene_number || i + 1,
              title: sc.title || `Scene ${i + 1}`,
              location: sc.location || 'Location Unspecified',
              setting: sc.setting || 'EXT',
              timeOfDay: sc.timeOfDay || 'DAY',
              cameraMovement: sc.cameraMovement || sc.camera_movement || 'Dolly Push In',
              prompt: rawPrompt || motionP || startP || landingP || `Scene ${i + 1}`,
              startPrompt: startP,
              motionPrompt: motionP,
              landingPrompt: landingP,
              startPromptSource: startP ? 'manifest' : undefined,
              motionPromptSource: motionP ? 'manifest' : undefined,
              landingPromptSource: landingP ? 'manifest' : undefined,
              startFrameFilename: sc.startFrameFilename || sc.start_frame_filename || sc.startImage || sc.start_image || sc.firstFrameFilename || undefined,
              landingFrameFilename: sc.landingFrameFilename || sc.landing_frame_filename || sc.endFrameFilename || sc.end_frame_filename || sc.landingImage || sc.landing_image || sc.lastFrameFilename || undefined,
              audioCue: sc.audioCue || sc.audio_cue || '',
              transition: sc.transition || sc.transitionType || 'Hard Cut',
              outgoingDirection: sc.outgoingDirection || sc.outgoing_direction || sc.outgoingExitCue || '',
              incomingDirection: sc.incomingDirection || sc.incoming_direction || sc.incomingEntryCue || '',
              approved: sc.approved ?? false,
              status: sc.status || 'idle',
              durationSeconds: sc.durationSeconds || sc.duration_seconds || sc.duration || 5,
              aspectRatio: sc.aspectRatio || sc.aspect_ratio || '16:9',
              resolution: sc.resolution || '720p',
              renderModelDisplayName: sc.renderModelDisplayName || sc.model || 'Omni 1.2 Flash',
            };
          });
          onSetScenes(formatted);
          setSuccessMsg(`Successfully imported ${formatted.length} scene(s) from JSON!`);
          setTimeout(() => onClose(), 1200);
          return;
        } else {
          throw new Error('JSON structure must be an array of scenes or contain a "scenes" / "clips" array.');
        }
      } else {
        // Plain text script parser (splits by double line breaks or Scene markers)
        const blocks = rawText
          .split(/(?=(?:Scene|CLIP|\[SCENE\])\s*\d+)/i)
          .filter((b) => b.trim().length > 0);
        if (blocks.length === 0) {
          throw new Error('Could not identify scene blocks. Separate scenes with "Scene 1:", "Scene 2:", or blank lines.');
        }
        const newScenes: ScriptScene[] = blocks.map((block, idx) => {
          const lines = block.trim().split('\n').map((l) => l.trim()).filter(Boolean);
          const firstLine = lines[0] || `Scene ${idx + 1}`;
          const titleClean = firstLine.replace(/^(Scene|CLIP|\[SCENE\])\s*\d*[:\-]?\s*/i, '') || `Scene ${idx + 1}`;
          let promptStr = '';
          let audioCueStr = '';
          let transitionStr = '';
          let cameraMovementStr: CameraMovement = 'Dolly Push In';
          lines.slice(1).forEach((line) => {
            if (/^(Audio|Audio Cue|SFX|Sound|Voiceover):/i.test(line)) {
              audioCueStr = line.replace(/^(Audio|Audio Cue|SFX|Sound|Voiceover):/i, '').trim();
            } else if (/^(Transition|Cut|FX):/i.test(line)) {
              transitionStr = line.replace(/^(Transition|Cut|FX):/i, '').trim();
            } else if (/^(Camera|Shot|Movement):/i.test(line)) {
              const camMatch = line.replace(/^(Camera|Shot|Movement):/i, '').trim();
              if (camMatch) cameraMovementStr = camMatch as CameraMovement;
            } else if (/^(Prompt|Visual|Details):/i.test(line)) {
              promptStr += (promptStr ? ' ' : '') + line.replace(/^(Prompt|Visual|Details):/i, '').trim();
            } else {
              promptStr += (promptStr ? ' ' : '') + line;
            }
          });
          return {
            id: `scene-imported-${Date.now()}-${idx}`,
            sceneNumber: idx + 1,
            title: titleClean,
            location: 'Location Unspecified',
            setting: 'EXT',
            timeOfDay: 'DAY',
            cameraMovement: cameraMovementStr,
            prompt: promptStr || titleClean,
            audioCue: audioCueStr,
            transition: transitionStr,
            approved: false,
            status: 'idle',
            durationSeconds: 5,
            aspectRatio: '16:9',
            resolution: '720p',
          };
        });
        onSetScenes(newScenes);
        setSuccessMsg(`Successfully parsed ${newScenes.length} scenes from script text!`);
        setTimeout(() => onClose(), 1200);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to parse script. Check your formatting.');
    }
  };
  // Export full script manifest as JSON using Flow.download
  const handleExportJSON = async () => {
    try {
      const exportData = JSON.stringify(scenes, null, 2);
      const base64 = btoa(unescape(encodeURIComponent(exportData)));
      await Flow.download({
        base64,
        mimeType: 'application/json',
        filename: 'director_cut_script_manifest.json',
      });
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to export script');
    }
  };
  // Export full script text breakdown
  const handleExportTXT = async () => {
    try {
      let txt = `=========================================================\n`;
      txt += `DIRECTOR'S EDITION FULL SCRIPT (Total ${scenes.length} Clips)\n`;
      txt += `=========================================================\n\n`;
      scenes.forEach((sc) => {
        txt += `SCENE ${sc.sceneNumber}: ${sc.title.toUpperCase()}\n`;
        txt += `Setting: ${sc.setting} | Location: ${sc.location} | Time: ${sc.timeOfDay}\n`;
        txt += `Camera: ${sc.cameraMovement} | Duration: ${sc.durationSeconds}s | Format: ${sc.aspectRatio} (${sc.resolution})\n`;
        txt += `Visual Prompt: ${sc.prompt}\n`;
        txt += `Audio Cue: ${sc.audioCue || 'N/A'}\n`;
        txt += `Approval Status: ${sc.approved ? 'APPROVED [LOCKED]' : 'PENDING APPROVAL'}\n`;
        txt += `---------------------------------------------------------\n\n`;
      });
      const base64 = btoa(unescape(encodeURIComponent(txt)));
      await Flow.download({
        base64,
        mimeType: 'text/plain',
        filename: 'directors_cut_script.txt',
      });
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to export text file');
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-3xl overflow-hidden rounded-2xl bg-[#141419] border border-[#272732] shadow-2xl text-slate-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#181822] border-b border-[#272732]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
              <FileText size={20} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Batch Script Importer & Manifest</h3>
              <p className="text-xs text-slate-400">
                Paste your full Director's script or export current project manifest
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
        {/* Mode Tabs */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          <div className="flex items-center justify-between border-b border-[#252533] pb-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setImportMode('text')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  importMode === 'text'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#1e1e28] text-slate-400 hover:text-white'
                }`}
              >
                Formatted Text Script
              </button>
              <button
                onClick={() => setImportMode('json')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  importMode === 'json'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#1e1e28] text-slate-400 hover:text-white'
                }`}
              >
                JSON Data Format
              </button>
            </div>
            <button
              onClick={onResetDefault}
              className="text-xs font-mono text-amber-400 hover:text-amber-300 flex items-center gap-1 hover:underline"
            >
              <RotateCcw size={13} /> Reset 22-Clip Sample Script
            </button>
          </div>
          <p className="text-xs text-slate-400">
            {importMode === 'text'
              ? 'Paste text separated by "Scene 1: Title", "Scene 2: Title", or standard script paragraphs.'
              : 'Paste an array of JSON objects containing title, prompt, location, cameraMovement, durationSeconds, etc.'}
          </p>
          <textarea
            rows={10}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            className="w-full p-3 rounded-xl bg-[#0b0b0f] border border-[#272732] text-xs font-mono text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500/50 resize-none"
            placeholder={
              importMode === 'text'
                ? `Scene 1: Neon Skyline Awakening\nWide aerial shot of a futuristic cyberpunk city illuminated in neon lights...\n\nScene 2: Rain-Slicked Alleyway\nCinematic low-angle pan across a narrow misty alleyway...`
                : `[\n  {\n    "title": "Neon Skyline",\n    "prompt": "Cyberpunk city aerial shot",\n    "cameraMovement": "Drone Orbit"\n  }\n]`
            }
          />
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle size={15} className="text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <Check size={15} className="text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>
        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#181822] border-t border-[#272732]">
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportJSON}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-slate-700"
            >
              <Download size={13} /> Export JSON Manifest
            </button>
            <button
              onClick={handleExportTXT}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-slate-700"
            >
              <Download size={13} /> Export Script (.txt)
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-medium"
            >
              Cancel
            </button>
            <button
              onClick={handleImport}
              className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md active:scale-95 transition-all"
            >
              <Upload size={14} /> Import & Replace Script
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};