import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDataUrl(dataUrl?: string | null): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return null;
  }
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

interface ContinuityBiblePayload {
  projectTitle?: string;
  artistName?: string;
  protagonistLock?: string;
  wardrobeLock?: string;
  lightingAndLens?: string;
  colorPalette?: string;
  bpm?: number;
}

interface SceneInputPayload {
  id: string;
  sceneNumber: number;
  title: string;
  location?: string;
  setting?: string;
  timeOfDay?: string;
  cameraMovement?: string;
  durationSeconds?: number;
  aspectRatio?: string;
  startPrompt?: string;
  connectionPrompt?: string;
  landingPrompt?: string;
  audioCue?: string;
  lipSync?: boolean;
  startAsset?: string | null;
  landingAsset?: string | null;
  transition?: {
    type?: string;
    outgoingDirection?: string;
    incomingDirection?: string;
  };
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API key is invalid or unauthorized. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Wait a moment and retry, or select a higher-quota key in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to reach Gemini API.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  app.get('/api/health', (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    res.json({
      ok: true,
      aiConfigured: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
      model: 'gemini-4-hydrogen',
    });
  });

  /**
   * Reconcile & complete A • START -> B • CONNECTION -> C • LANDING shot directions
   * plus inter-clip handoff vectors using Gemini 4 Hydrogen (multimodal when frames are attached).
   */
  app.post('/api/ai/reconcile-directions', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      scenes?: SceneInputPayload[];
      continuityBible?: ContinuityBiblePayload;
      mode?: 'fill-missing' | 'reconcile-all';
    };

    const scenes = Array.isArray(body.scenes) ? body.scenes : [];
    if (scenes.length === 0) {
      res.status(400).json({ error: 'Provide at least one scene to reconcile.' });
      return;
    }

    const bible = body.continuityBible || {};
    const mode = body.mode || 'fill-missing';

    try {
      // Optional visual analysis pass for scenes that have inline base64 Start or Landing frames
      // and missing A or C prompts.
      const visualHints = new Map<string, { startVisual?: string; landingVisual?: string }>();

      for (const sc of scenes) {
        const startImg = !sc.startPrompt?.trim() ? parseDataUrl(sc.startAsset) : null;
        const landingImg = !sc.landingPrompt?.trim() ? parseDataUrl(sc.landingAsset) : null;

        if (startImg || landingImg) {
          const hint: { startVisual?: string; landingVisual?: string } = {};
          if (startImg) {
            const imgResp = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: {
                parts: [
                  { inlineData: { mimeType: startImg.mimeType, data: startImg.data } },
                  {
                    text: `Describe ONLY the visible opening frame composition, subject posture, wardrobe, framing, and lighting of this still for music video Clip #${sc.sceneNumber} ("${sc.title}"). 1-2 concrete visual sentences. No future action, no transition words.`,
                  },
                ],
              },
            });
            if (imgResp.text?.trim()) {
              hint.startVisual = imgResp.text.trim();
            }
          }
          if (landingImg) {
            const imgResp = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: {
                parts: [
                  { inlineData: { mimeType: landingImg.mimeType, data: landingImg.data } },
                  {
                    text: `Describe ONLY the visible destination landing frame composition, subject posture, framing, and lighting of this still for music video Clip #${sc.sceneNumber} ("${sc.title}"). 1-2 concrete visual sentences. No camera move narration.`,
                  },
                ],
              },
            });
            if (imgResp.text?.trim()) {
              hint.landingVisual = imgResp.text.trim();
            }
          }
          visualHints.set(sc.id, hint);
        }
      }

      const sceneSummary = scenes.map((sc, idx) => {
        const hint = visualHints.get(sc.id);
        const nextScene = scenes[idx + 1];
        return {
          id: sc.id,
          sceneNumber: sc.sceneNumber,
          title: sc.title,
          setting: sc.setting || 'EXT',
          location: sc.location || 'Unspecified',
          timeOfDay: sc.timeOfDay || 'NIGHT',
          cameraMovement: sc.cameraMovement || 'Slow Dolly Push-In',
          durationSeconds: sc.durationSeconds || 5,
          aspectRatio: sc.aspectRatio || '16:9',
          lipSync: Boolean(sc.lipSync),
          audioCue: sc.audioCue || '',
          existingStartPrompt: sc.startPrompt || '',
          existingConnectionPrompt: sc.connectionPrompt || '',
          existingLandingPrompt: sc.landingPrompt || '',
          visualAnalysisStart: hint?.startVisual || '',
          visualAnalysisLanding: hint?.landingVisual || '',
          transitionType: sc.transition?.type || 'Cross Dissolve',
          existingOutgoingDirection: sc.transition?.outgoingDirection || '',
          existingIncomingDirection: sc.transition?.incomingDirection || '',
          nextSceneTitle: nextScene ? nextScene.title : null,
        };
      });

      const systemInstruction = `You are a veteran AI music video director and cinematographer operating Director Cut Studio.
Your job is to engineer each clip using the strict A · START -> B · CONNECTION -> C · LANDING motion-bridge architecture:
1. startPrompt (Scenario A): Opening still composition ONLY. Lock protagonist wardrobe, framing, lens depth, and lighting. ZERO future motion or transition words.
2. connectionPrompt (Stage B): Pure physical kinetic bridge moving A into C. Specify ONE concrete camera move, subject motion, and lighting shift. If lipSync is true, include explicit vocal lip-sync performance direction synced to the audioCue; if lipSync is false, keep the face/mouth natural and instrumental (no singing). STRICTLY FORBIDDEN words: "cut to", "transition to", "scene changes", "then we see".
3. landingPrompt (Scenario C): Destination still composition ONLY, showing clear spatial or lighting contrast from A while maintaining character/wardrobe continuity.
4. outgoingDirection: 6-10 word physical exit vector at the tail end of this clip (e.g., "Camera drifts rightward into warm amber lens flare").
5. incomingDirection: 6-10 word physical entry vector that receives the momentum into the next clip (or final hold for the last clip).

Mode: "${mode}". If mode is "fill-missing", preserve non-empty user fields and only fill or clean empty/weak fields. If visualAnalysisStart or visualAnalysisLanding is provided, prioritize that exact visual description and mark its source as "visual_analysis".`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify({
          continuityBible: bible,
          scenes: sceneSummary,
        }),
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    startPrompt: { type: Type.STRING },
                    startPromptSource: { type: Type.STRING },
                    connectionPrompt: { type: Type.STRING },
                    connectionPromptSource: { type: Type.STRING },
                    landingPrompt: { type: Type.STRING },
                    landingPromptSource: { type: Type.STRING },
                    cameraMovement: { type: Type.STRING },
                    audioCue: { type: Type.STRING },
                    lipSync: { type: Type.BOOLEAN },
                    outgoingDirection: { type: Type.STRING },
                    incomingDirection: { type: Type.STRING },
                  },
                  required: [
                    'id',
                    'startPrompt',
                    'connectionPrompt',
                    'landingPrompt',
                    'outgoingDirection',
                    'incomingDirection',
                  ],
                },
              },
            },
            required: ['scenes'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"scenes":[]}').trim()) as {
        scenes: Array<{
          id: string;
          startPrompt: string;
          startPromptSource?: string;
          connectionPrompt: string;
          connectionPromptSource?: string;
          landingPrompt: string;
          landingPromptSource?: string;
          cameraMovement?: string;
          audioCue?: string;
          lipSync?: boolean;
          outgoingDirection: string;
          incomingDirection: string;
        }>;
      };

      const normalized = parsed.scenes.map((item) => {
        const hint = visualHints.get(item.id);
        return {
          ...item,
          startPromptSource: hint?.startVisual
            ? 'visual_analysis'
            : item.startPromptSource || 'ai_suggested',
          connectionPromptSource: item.connectionPromptSource || 'ai_suggested',
          landingPromptSource: hint?.landingVisual
            ? 'visual_analysis'
            : item.landingPromptSource || 'ai_suggested',
        };
      });

      res.json({ scenes: normalized });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  /**
   * Audit the multi-clip timeline for hard-cut risks, silent-vocal mismatches,
   * meta-text leaks in B · CONNECTION, and continuity drift.
   */
  app.post('/api/ai/audit-continuity', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      scenes?: SceneInputPayload[];
      continuityBible?: ContinuityBiblePayload;
    };

    const scenes = Array.isArray(body.scenes) ? body.scenes : [];
    if (scenes.length === 0) {
      res.status(400).json({ error: 'No scenes provided for continuity audit.' });
      return;
    }

    try {
      const compactScenes = scenes.map((sc) => ({
        id: sc.id,
        sceneNumber: sc.sceneNumber,
        title: sc.title,
        cameraMovement: sc.cameraMovement,
        durationSeconds: sc.durationSeconds,
        aspectRatio: sc.aspectRatio,
        startPrompt: sc.startPrompt || '',
        connectionPrompt: sc.connectionPrompt || '',
        landingPrompt: sc.landingPrompt || '',
        audioCue: sc.audioCue || '',
        lipSync: Boolean(sc.lipSync),
        transition: sc.transition,
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify({
          continuityBible: body.continuityBible || {},
          scenes: compactScenes,
        }),
        config: {
          systemInstruction: `You are a Music Video Continuity Supervisor auditing an A -> B -> C shot timeline.
Check every clip for:
1. Hard-cut handoff breaks (missing or clashing outgoingDirection -> next clip incomingDirection).
2. Silent-vocal risks (quoted lyrics or singing cue when lipSync is false, or lipSync true with empty/instrumental audioCue).
3. Meta-text contamination inside connectionPrompt ("cut to", "transition to", "fade into").
4. Continuity drift against the Continuity Bible (wardrobe, lighting, protagonist traits).
5. Weak A-to-C contrast or missing stage prompts.
Return concise, actionable findings and a 1-sentence director summary.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              issues: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sceneId: { type: Type.STRING },
                    sceneNumber: { type: Type.INTEGER },
                    category: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    message: { type: Type.STRING },
                    recommendation: { type: Type.STRING },
                  },
                  required: [
                    'sceneId',
                    'sceneNumber',
                    'category',
                    'severity',
                    'message',
                    'recommendation',
                  ],
                },
              },
            },
            required: ['summary', 'issues'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"summary":"","issues":[]}').trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  /**
   * Generate a structured camera-blocking blueprint for a Start (A) or Landing (C) frame
   * using Gemini 4 Hydrogen so directors can render an aspect-accurate optical blocking slate
   * without requiring a paid image-generation key.
   */
  app.post('/api/ai/blocking-slate', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      scene?: SceneInputPayload;
      slot?: 'start' | 'landing';
      continuityBible?: ContinuityBiblePayload;
    };

    if (!body.scene || !body.slot) {
      res.status(400).json({ error: 'Scene and slot are required.' });
      return;
    }

    try {
      const promptFocus =
        body.slot === 'start'
          ? body.scene.startPrompt || body.scene.title
          : body.scene.landingPrompt || body.scene.title;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify({
          slot: body.slot,
          sceneTitle: body.scene.title,
          cameraMovement: body.scene.cameraMovement,
          aspectRatio: body.scene.aspectRatio || '16:9',
          prompt: promptFocus,
          continuityBible: body.continuityBible || {},
        }),
        config: {
          systemInstruction: `Return a concise cinematographer's optical blocking slate specification for this shot frame.
Pick 2 complementary hex colors matching the scene's lighting mood (keyColorHex and ambientColorHex), a concise lens/framing callout (e.g., "35mm Anamorphic · Medium Close-Up"), subject position ("left-third", "center", "right-third"), lighting direction ("top-left", "top-right", "overhead", "backlit"), and 3 short visual blocking notes (max 9 words each).`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              lensFraming: { type: Type.STRING },
              subjectPosition: { type: Type.STRING },
              lightingDirection: { type: Type.STRING },
              keyColorHex: { type: Type.STRING },
              ambientColorHex: { type: Type.STRING },
              blockingNotes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              refinedPrompt: { type: Type.STRING },
            },
            required: [
              'lensFraming',
              'subjectPosition',
              'lightingDirection',
              'keyColorHex',
              'ambientColorHex',
              'blockingNotes',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  /**
   * Universal AI JSON Script Mapper: translates arbitrary or custom JSON music video
   * manifests into structured Director Cut Studio A/B/C clips and Continuity Bible.
   */
  app.post('/api/ai/map-json-script', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as { rawJson?: string };
    const rawJson = typeof body.rawJson === 'string' ? body.rawJson.trim() : '';
    if (!rawJson) {
      res.status(400).json({ error: 'Provide JSON content to map.' });
      return;
    }

    try {
      const truncated = rawJson.length > 90000 ? rawJson.slice(0, 90000) : rawJson;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Map the following JSON music video / storyboard file into Director Cut Studio clips. Preserve EVERY clip and EVERY piece of original wording accurately without inventing unrelated stories:\n\n${truncated}`,
        config: {
          systemInstruction: `You extract and normalize ANY user-provided JSON script or storyboard manifest into Director Cut Studio's schema.
Rules:
- Preserve the user's exact visual wording, lyrics, titles, camera moves, durations, and transition directions.
- Map opening/start frame descriptions into startPrompt (A · START).
- Map motion/bridge/action/main clip descriptions into connectionPrompt (B · CONNECTION). If a clip only has a single general prompt/description, put it in connectionPrompt and summarize its opening composition in startPrompt if clear.
- Map ending/landing/destination descriptions into landingPrompt (C · LANDING).
- Map any lyrics, vocal lines, or sound cues into audioCue, and set lipSync=true whenever vocals/singing/lyrics are indicated.
- Map outgoing/exit transition notes into outgoingDirection and incoming/entry notes into incomingDirection.
- Also extract projectTitle, artistName, bpm, protagonistLock, wardrobeLock, lightingAndLens, and colorPalette into continuityBible if present in the JSON.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              continuityBible: {
                type: Type.OBJECT,
                properties: {
                  projectTitle: { type: Type.STRING },
                  artistName: { type: Type.STRING },
                  bpm: { type: Type.NUMBER },
                  protagonistLock: { type: Type.STRING },
                  wardrobeLock: { type: Type.STRING },
                  lightingAndLens: { type: Type.STRING },
                  colorPalette: { type: Type.STRING },
                },
              },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sceneNumber: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    setting: { type: Type.STRING },
                    location: { type: Type.STRING },
                    timeOfDay: { type: Type.STRING },
                    startPrompt: { type: Type.STRING },
                    connectionPrompt: { type: Type.STRING },
                    landingPrompt: { type: Type.STRING },
                    cameraMovement: { type: Type.STRING },
                    durationSeconds: { type: Type.NUMBER },
                    aspectRatio: { type: Type.STRING },
                    renderModel: { type: Type.STRING },
                    audioCue: { type: Type.STRING },
                    lipSync: { type: Type.BOOLEAN },
                    transitionType: { type: Type.STRING },
                    outgoingDirection: { type: Type.STRING },
                    incomingDirection: { type: Type.STRING },
                    startFrameFilename: { type: Type.STRING },
                    landingFrameFilename: { type: Type.STRING },
                  },
                  required: ['sceneNumber', 'title'],
                },
              },
            },
            required: ['scenes'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"scenes":[]}').trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Text-only planning. No image or video generation entitlement is required.
  app.post('/api/ai/draft-continuity-sequence', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) { res.status(503).json({ error: 'Text planning needs GEMINI_API_KEY. Use the offline scaffold instead.' }); return; }
    const { idea, durations, continuityBible } = req.body || {};
    if (typeof idea !== 'string' || !idea.trim() || idea.length > 16000 ||
        !Array.isArray(durations) || !durations.length || durations.length > 120 ||
        durations.some((d: unknown) => typeof d !== 'number' || !Number.isFinite(d) || d <= 0)) {
      res.status(400).json({ error: 'Provide a creative concept and a valid clip schedule.' }); return;
    }
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify({ idea, durations, continuityBible }),
        config: {
          systemInstruction: 'You are a music-video director. Return exactly one chronological shot for each provided duration, in the given order. Each shot has A start (visible opening state), B connection (specific physical motion within the shot), and C landing (visible ending state). Consecutive shots must progress the story rather than restart it; matching continuous states should agree at the seam, and an intentional location/time jump must be clearly editorial, never teleportation. Respect protected identity, wardrobe, lighting and palette; no invented character revisions. Do not invent lyrics, singing or lip-sync. Keep prompts concrete, not instructions to write prompts.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              beats: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: {
                title: { type: Type.STRING }, startPrompt: { type: Type.STRING },
                connectionPrompt: { type: Type.STRING }, landingPrompt: { type: Type.STRING },
                location: { type: Type.STRING }, setting: { type: Type.STRING }, timeOfDay: { type: Type.STRING },
              }, required: ['title','startPrompt','connectionPrompt','landingPrompt'] } },
            }, required: ['beats'],
          },
        },
      });
      const data = JSON.parse(response.text || '{}');
      if (!Array.isArray(data.beats) || data.beats.length !== durations.length) {
        res.status(422).json({ error: 'The text model did not return one shot per timed slot. Retry or prepare an offline scaffold.' }); return;
      }
      res.json(data);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/refine-continuity-seam', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) { res.status(503).json({ error: 'Text refinement needs GEMINI_API_KEY. The local seam draft remains available.' }); return; }
    const { seam, outgoing, incoming, continuityBible, maxDurationSeconds } = req.body || {};
    if (typeof seam?.promptA !== 'string' || !seam.promptA.trim() || typeof seam?.promptC !== 'string' || !seam.promptC.trim() ||
        !['continuous','editorial'].includes(seam.mode) || typeof maxDurationSeconds !== 'number' || !Number.isFinite(maxDurationSeconds) || maxDurationSeconds < 0) {
      res.status(400).json({ error: 'Two complete endpoints and a valid seam duration limit are required.' }); return;
    }
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify({ seam, outgoing, incoming, continuityBible, maxDurationSeconds }),
        config: {
          systemInstruction: 'You are the inter-clip continuity director. A is the outgoing endpoint and C is the incoming start. They are fixed, not editable. Generate only B: the shortest sufficient bridge across the A|C seam, NOT the physical action inside either entire shot. Match pose, momentum, screen direction, lighting, spatial location, soundtrack timing and locked identity. A physically impossible continuous join must be flagged in B; do not teleport or alter endpoints. For an editorial mode supply the explicit cut/match/dissolve direction, never a character morph. Duration is adaptive from 0 to maxDurationSeconds; 0 means direct match/cut, no extra bridge footage. Reserve this duration within the existing timeline, never extend it. Return B and duration only.',
          responseMimeType: 'application/json',
          responseSchema: { type: Type.OBJECT, properties: {
            promptB: { type: Type.STRING }, durationSeconds: { type: Type.NUMBER },
          }, required: ['promptB','durationSeconds'] },
        },
      });
      const data = JSON.parse(response.text || '{}');
      if (typeof data.promptB !== 'string' || !data.promptB.trim() || typeof data.durationSeconds !== 'number' || !Number.isFinite(data.durationSeconds)) {
        res.status(422).json({ error: 'The text model returned an incomplete seam. The current bridge has been preserved.' }); return;
      }
      res.json({ promptB: data.promptB, durationSeconds: Math.max(0, Math.min(maxDurationSeconds, data.durationSeconds)) });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // HMR and WebSockets are disabled in this preview environment; serve a lightweight
    // Vite client module with style helpers and no WebSocket connection attempts.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

export function injectQuery(url, queryToInject) {
  if (!url.startsWith('.') && !url.startsWith('/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.local');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + hash;
}

export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Director Cut Studio listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

