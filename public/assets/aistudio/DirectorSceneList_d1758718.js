import React, { useId, useLayoutEffect, useRef, useState } from "react";
import "./director-cut-studio.css";

const PREVIEW_TABS = ["A", "Preview", "C"];

const DEFAULT_SCENE = {
  id: "scene-1",
  sceneNumber: 1,
  title: "New Scene 1",
  startAsset: null,
  landingAsset: null,
  previewVideo: null,
  startPrompt: "",
  connectionPrompt: "",
  landingPrompt: "",
  cameraMovement: "Slow Dolly Push-In",
  durationSeconds: 5,
  aspectRatio: "16:9",
  renderModel: "Omni 1.2 Flash",
  audioCue: "",
  lipSync: false,
  transition: {
    type: "Cross Dissolve",
    outgoingDirection: "",
    incomingDirection: "",
  },
  approved: false,
  status: "idle",
};

function formatTime(seconds) {
  const safe = Math.max(0, Number.isFinite(seconds) ? Math.floor(seconds) : 0);
  const mins = String(Math.floor(safe / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

const DIRECTION_FIELDS = [
  "startPrompt", "connectionPrompt", "landingPrompt", "cameraMovement", "audioCue", "lipSync",
];
const TRANSITION_FIELDS = ["type", "outgoingDirection", "incomingDirection"];
const ASSET_FIELDS = ["startAsset", "landingAsset", "previewVideo"];

function copyScene(scene) {
  return { ...scene, transition: { ...scene.transition } };
}

// A generated value wins only when the editor still holds the value the request saw.
function generatedPatch(before, current, returned, fields) {
  const patch = {};
  for (const field of fields) {
    const value = returned[field];
    if (value !== undefined && value !== before[field] && current[field] === before[field]) {
      patch[field] = value;
    }
  }
  return patch;
}

function mergeGeneratedScenes(current, snapshot, result, fields, includeTransition) {
  const originals = new Map(snapshot.map((item) => [item.id, item]));
  const updates = new Map(result.filter(Boolean).map((item) => [item.id, item]));
  return current.map((item) => {
    const before = originals.get(item.id);
    const returned = updates.get(item.id);
    if (!before || !returned) return item;
    const patch = generatedPatch(before, item, returned, fields);
    if (includeTransition && returned.transition) {
      const changes = generatedPatch(
        before.transition || {}, item.transition || {}, returned.transition, TRANSITION_FIELDS
      );
      if (Object.keys(changes).length) patch.transition = { ...item.transition, ...changes };
    }
    return Object.keys(patch).length ? { ...item, ...patch } : item;
  });
}

export function buildRenderPrompt(scene) {
  const trimmedAudio = (scene.audioCue || "").trim();
  const audioDirective = scene.lipSync === true
    ? trimmedAudio
      ? `Active vocal lip-sync performance (${trimmedAudio}).`
      : "Active vocal lip-sync performance."
    : trimmedAudio
    ? `Audio cue: ${trimmedAudio}.`
    : "";

  return [
    scene.startPrompt && `Opening frame: ${scene.startPrompt}`,
    [scene.cameraMovement, scene.connectionPrompt].filter(Boolean).join(": "),
    audioDirective,
    scene.landingPrompt && `Ending frame: ${scene.landingPrompt}`,
  ]
    .filter(Boolean)
    .join(" ");
}

function ClipMonitor({ scene, mode, isLooping, onToggleLoop, panelId, tabId }) {
  const videoRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(null);
  const [error, setError] = useState("");
  const hasVideo = mode === "Preview" && Boolean(scene.previewVideo);
  const canPlay = hasVideo && ready && !error;
  const still = mode === "A" ? scene.startAsset
    : mode === "C" ? scene.landingAsset : scene.startAsset || scene.landingAsset;

  function fail(message) {
    setPlaying(false);
    setReady(false);
    setError(message);
  }

  async function togglePlay() {
    const video = videoRef.current;
    if (!video || !canPlay) return;
    if (!video.paused) {
      video.pause();
      return;
    }
    try {
      await video.play();
    } catch {
      if (videoRef.current === video) fail("Unable to play this preview.");
    }
  }

  function retry() {
    setElapsed(0);
    setDuration(null);
    setReady(false);
    setError("");
  }

  return (
    <>
      <div className="dcs-viewport-16x9" role="tabpanel" id={panelId} aria-labelledby={tabId}>
        <div className="dcs-composition-frame" data-aspect={scene.aspectRatio || "16:9"}>
          {error ? (
            <span className="dcs-viewport-error" role="alert">{error}</span>
          ) : hasVideo ? (
            <video
              ref={videoRef}
              src={scene.previewVideo}
              className="dcs-viewport-media"
              loop={isLooping}
              playsInline
              preload="auto"
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
              onCanPlay={() => setReady(true)}
              onPlaying={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime)}
              onError={() => fail("Preview failed to load. Check the media URL.")}
            />
          ) : still ? (
            <img className="dcs-viewport-media" src={still} alt={`Clip ${scene.sceneNumber} ${mode}`} />
          ) : (
            <span className="dcs-viewport-empty">No {mode} asset loaded ({scene.aspectRatio || "16:9"})</span>
          )}
        </div>
      </div>
      <div className="dcs-transport-bar">
        <div className="dcs-transport-left">
          <button type="button" className="dcs-btn" disabled={!canPlay} onClick={togglePlay}>
            {playing ? "❚❚ Pause" : "▶ Play"}
          </button>
          <button type="button" className={`dcs-btn ${isLooping ? "dcs-btn-primary" : ""}`}
            disabled={!canPlay} aria-pressed={isLooping} onClick={onToggleLoop}>
            ↻ Loop
          </button>
          {error && <button type="button" className="dcs-btn" onClick={retry}>Retry preview</button>}
        </div>
        <span className="dcs-timecode">
          {formatTime(elapsed)} / {formatTime(Number.isFinite(duration) ? duration : scene.durationSeconds)}
        </span>
      </div>
    </>
  );
}

export default function DirectorSceneList({
  scenes: controlledScenes,
  initialScenes = [DEFAULT_SCENE],
  onScenesChange,
  onCompleteDirections,
  onAutoFrameMissing,
  onGenerateFrame,
}) {
  const isControlled = Array.isArray(controlledScenes);
  const [internalScenes, setInternalScenes] = useState(initialScenes);
  const scenes = isControlled ? controlledScenes : internalScenes;

  const scenesRef = useRef(scenes);
  useLayoutEffect(() => {
    scenesRef.current = scenes;
  }, [scenes]);

  const [activeId, setActiveId] = useState(() => scenes[0]?.id);
  const foundIndex = scenes.findIndex((item) => item.id === activeId);
  const safeIndex = Math.max(0, foundIndex);
  const scene = scenes[safeIndex];
  const nextScene = scenes[safeIndex + 1];
  const [previewMode, setPreviewMode] = useState("Preview");
  const [isLooping, setIsLooping] = useState(false);
  const [busyAction, setBusyAction] = useState(null);
  const [actionError, setActionError] = useState("");
  const activeRequest = useRef(false);
  const tabRefs = useRef([]);
  const monitorId = useId();

  const commitScenes = (updater) => {
    const next =
      typeof updater === "function" ? updater(scenesRef.current) : updater;
    scenesRef.current = next;
    if (!isControlled) {
      setInternalScenes(next);
    }
    onScenesChange?.(next);
  };

  const updateSceneById = (id, patch) => {
    commitScenes((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const updateActiveScene = (patch) => {
    if (!scene) return;
    updateSceneById(scene.id, patch);
  };

  const updateTransition = (patch) => {
    if (!scene) return;
    commitScenes((prev) =>
      prev.map((item) =>
        item.id === scene.id
          ? { ...item, transition: { ...item.transition, ...patch } }
          : item
      )
    );
  };

  const handleAddScene = () => {
    const nextNum = scenesRef.current.reduce(
      (highest, item) => Math.max(highest, Number(item.sceneNumber) || 0), 0
    ) + 1;
    const newScene = {
      ...DEFAULT_SCENE,
      id: `scene-${Date.now()}-${nextNum}`,
      sceneNumber: nextNum,
      title: `New Scene ${nextNum}`,
    };
    commitScenes((prev) => [...prev, newScene]);
    setActiveId(newScene.id);
  };

  const handleSwapAC = () => {
    if (!scene) return;
    commitScenes((prev) =>
      prev.map((item) =>
        item.id === scene.id
          ? {
              ...item,
              startAsset: item.landingAsset,
              landingAsset: item.startAsset,
              startPrompt: item.landingPrompt,
              landingPrompt: item.startPrompt,
            }
          : item
      )
    );
  };

  async function runAction(name, work) {
    if (activeRequest.current) return;
    activeRequest.current = true;
    setActionError("");
    setBusyAction(name);
    try {
      await work();
    } catch (error) {
      const detail = error instanceof Error && error.message ? ` ${error.message}` : "";
      setActionError(`Could not complete ${name}. Try again.${detail}`);
    } finally {
      activeRequest.current = false;
      setBusyAction(null);
    }
  }

  function generateBatch(name, callback, fields, includeTransition = false) {
    if (!callback) return;
    return runAction(name, async () => {
      const snapshot = scenesRef.current.map(copyScene);
      const result = await callback(snapshot.map(copyScene));
      if (Array.isArray(result)) {
        commitScenes((current) => mergeGeneratedScenes(current, snapshot, result, fields, includeTransition));
      }
    });
  }

  function handleGenerateFrame(slot) {
    if (!scene || !onGenerateFrame) return;
    const field = slot === "start" ? "startAsset" : "landingAsset";
    return runAction(`frame-${slot}`, async () => {
      const before = copyScene(scene);
      const result = await onGenerateFrame(copyScene(before), slot);
      const url = typeof result === "string" ? result : result?.[field] || result?.assetUrl || result?.url;
      if (!url) return;
      const updates = [{ id: before.id, [field]: url }];
      commitScenes((current) => mergeGeneratedScenes(current, [before], updates, [field], false));
    });
  }

  const handleTabKeyDown = (e, idx) => {
    let nextIdx = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % PREVIEW_TABS.length;
    if (e.key === "ArrowLeft")
      nextIdx = (idx - 1 + PREVIEW_TABS.length) % PREVIEW_TABS.length;
    if (e.key === "Home") nextIdx = 0;
    if (e.key === "End") nextIdx = PREVIEW_TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      setPreviewMode(PREVIEW_TABS[nextIdx]);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="dcs-app-shell">
      {/* TOP HEADER BAR */}
      <header className="dcs-topbar titanium-grain">
        <div className="dcs-topbar-title">
          Director&apos;s Scene List ({scenes.length}{" "}
          {scenes.length === 1 ? "Clip" : "Clips"})
        </div>

        <div className="dcs-topbar-actions">
          <button
            type="button"
            className="dcs-btn"
            disabled={!onCompleteDirections || !scenes.length || Boolean(busyAction)}
            onClick={() => generateBatch("directions", onCompleteDirections, DIRECTION_FIELDS, true)}
          >
            {busyAction === "directions" ? "Working..." : "Complete Shot Directions"}
          </button>
          <button
            type="button"
            className="dcs-btn"
            disabled={!onAutoFrameMissing || !scenes.length || Boolean(busyAction)}
            onClick={() => generateBatch("auto-frame", onAutoFrameMissing, ASSET_FIELDS)}
          >
            {busyAction === "auto-frame" ? "Framing..." : "Auto-Frame Missing"}
          </button>
          <button
            type="button"
            className="dcs-btn dcs-btn-primary"
            onClick={handleAddScene}
          >
            + Add Scene
          </button>
        </div>
      </header>

      {actionError && <div className="dcs-media-alert" role="alert">{actionError}</div>}

      {/* EMPTY PROJECT STATE */}
      {!scene ? (
        <main className="dcs-empty-state">
          <div className="dcs-carbon-card dcs-empty-card">
            <h2 className="dcs-card-heading">No Scenes Yet</h2>
            <p className="dcs-field-label">
              Create your first A • START → B • CONNECTION → C • LANDING clip to begin.
            </p>
            <button
              type="button"
              className="dcs-btn dcs-btn-primary"
              onClick={handleAddScene}
            >
              + Add Scene
            </button>
          </div>
        </main>
      ) : (
        <main className="dcs-workspace">
          {/* LEFT COLUMN: MONITOR + TECH CONFIG + TRANSITION */}
          <section className="dcs-col-left">
            <div className="dcs-monitor-shell titanium-grain">
              <div
                className="dcs-preview-tabs"
                role="tablist"
                aria-label="Monitor preview mode"
              >
                {PREVIEW_TABS.map((tab, idx) => {
                  const isSelected = previewMode === tab;
                  return (
                    <button
                      key={tab}
                      ref={(el) => { tabRefs.current[idx] = el; }}
                      id={`${monitorId}-${tab}`}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      aria-controls={monitorId}
                      tabIndex={isSelected ? 0 : -1}
                      className={`dcs-preview-tab ${isSelected ? "active" : ""}`}
                      onClick={() => setPreviewMode(tab)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>

              <ClipMonitor
                key={JSON.stringify([scene.id, scene.previewVideo, previewMode])}
                scene={scene}
                mode={previewMode}
                panelId={monitorId}
                tabId={`${monitorId}-${previewMode}`}
                isLooping={isLooping}
                onToggleLoop={() => setIsLooping((prev) => !prev)}
              />
            </div>

            {/* Shot Technical Configuration */}
            <div className="dcs-carbon-card">
              <h2 className="dcs-card-heading">Shot Technical Configuration</h2>

              <div className="dcs-tech-grid">
                <label className="dcs-field-group">
                  <span className="dcs-field-label">Camera Movement</span>
                  <select
                    className="dcs-select"
                    value={scene.cameraMovement}
                    onChange={(e) =>
                      updateActiveScene({ cameraMovement: e.target.value })
                    }
                  >
                    <option value="Slow Dolly Push-In">Slow Dolly Push-In</option>
                    <option value="Dynamic Handheld Push-In">
                      Dynamic Handheld Push-In
                    </option>
                    <option value="Steadicam Tracking">Steadicam Tracking</option>
                    <option value="Sweeping Orbital Move">
                      Sweeping Orbital Move
                    </option>
                    <option value="Slow Pullback">Slow Pullback</option>
                    <option value="Static Medium Shot">Static Medium Shot</option>
                  </select>
                </label>

                <label className="dcs-field-group">
                  <span className="dcs-field-label">Duration</span>
                  <select
                    className="dcs-select"
                    value={scene.durationSeconds}
                    onChange={(e) =>
                      updateActiveScene({ durationSeconds: Number(e.target.value) })
                    }
                  >
                    <option value={3}>3s</option>
                    <option value={5}>5s</option>
                    <option value={8}>8s</option>
                  </select>
                </label>

                <label className="dcs-field-group">
                  <span className="dcs-field-label">Aspect Ratio</span>
                  <select
                    className="dcs-select"
                    value={scene.aspectRatio}
                    onChange={(e) =>
                      updateActiveScene({ aspectRatio: e.target.value })
                    }
                  >
                    <option value="16:9">16:9</option>
                    <option value="9:16">9:16</option>
                    <option value="2.39:1">2.39:1</option>
                  </select>
                </label>

                <label className="dcs-field-group">
                  <span className="dcs-field-label">Render Model</span>
                  <select
                    className="dcs-select"
                    value={scene.renderModel}
                    onChange={(e) =>
                      updateActiveScene({ renderModel: e.target.value })
                    }
                  >
                    <option value="Omni 1.2 Flash">Omni 1.2 Flash</option>
                    <option value="Omni 1.2 Pro">Omni 1.2 Pro</option>
                    <option value="Veo 3.1">Veo 3.1</option>
                  </select>
                </label>
              </div>

              <div className="dcs-audio-row">
                <label className="dcs-field-group">
                  <span className="dcs-field-label">Audio / Vocal Cue</span>
                  <input
                    type="text"
                    className="dcs-input"
                    placeholder='e.g., Rising strings OR "Her heart still calls his name..."'
                    value={scene.audioCue}
                    onChange={(e) =>
                      updateActiveScene({ audioCue: e.target.value })
                    }
                  />
                </label>

                <label className="dcs-checkbox-group">
                  <input
                    type="checkbox"
                    checked={scene.lipSync === true}
                    onChange={(e) =>
                      updateActiveScene({ lipSync: e.target.checked })
                    }
                  />
                  <span>Vocal Lip-Sync</span>
                </label>
              </div>
            </div>

            {/* Inter-Clip Handoff Card */}
            <div className="dcs-carbon-card">
              <h2 className="dcs-card-heading">
                {nextScene ? `Transition to Clip #${nextScene.sceneNumber}` : "Outgoing Transition"}
              </h2>

              <div className="dcs-transition-grid">
                <label className="dcs-field-group">
                  <span className="dcs-field-label">Type</span>
                  <select
                    className="dcs-select"
                    value={scene.transition?.type ?? DEFAULT_SCENE.transition.type}
                    onChange={(e) => updateTransition({ type: e.target.value })}
                  >
                    <option value="Cross Dissolve">Cross Dissolve</option>
                    <option value="Match Cut">Match Cut</option>
                    <option value="Whip Pan">Whip Pan</option>
                    <option value="Hard Cut">Hard Cut</option>
                    <option value="Fade to Black">Fade to Black</option>
                  </select>
                </label>

                <label className="dcs-field-group">
                  <span className="dcs-field-label">Outgoing Direction</span>
                  <input
                    type="text"
                    className="dcs-input"
                    placeholder="Exit vector (6–10 words)"
                    value={scene.transition?.outgoingDirection ?? ""}
                    onChange={(e) =>
                      updateTransition({ outgoingDirection: e.target.value })
                    }
                  />
                </label>

                <label className="dcs-field-group">
                  <span className="dcs-field-label">Incoming Direction</span>
                  <input
                    type="text"
                    className="dcs-input"
                    placeholder="Entry vector for next clip"
                    value={scene.transition?.incomingDirection ?? ""}
                    onChange={(e) =>
                      updateTransition({ incomingDirection: e.target.value })
                    }
                  />
                </label>
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN: CLIP NAVIGATOR + A • B • C SHOT-BRIDGE STACK */}
          <section className="dcs-col-right">
            <div className="dcs-clip-header titanium-grain">
              <div className="dcs-clip-nav">
                <button
                  type="button"
                  className="dcs-btn dcs-btn-icon"
                  aria-label="Previous clip"
                  disabled={safeIndex <= 0}
                  onClick={() => setActiveId(scenes[safeIndex - 1].id)}
                >
                  ◀
                </button>

                <select
                  aria-label="Select clip"
                  className="dcs-select dcs-clip-picker"
                  value={safeIndex}
                  onChange={(e) => setActiveId(scenes[Number(e.target.value)].id)}
                >
                  {scenes.map((item, idx) => (
                    <option key={item.id} value={idx}>
                      CLIP {String(item.sceneNumber).padStart(2, "0")} • {item.title}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="dcs-btn dcs-btn-icon"
                  aria-label="Next clip"
                  disabled={safeIndex >= scenes.length - 1}
                  onClick={() =>
                    setActiveId(scenes[safeIndex + 1].id)
                  }
                >
                  ▶
                </button>

                <input
                  type="text"
                  aria-label="Clip title"
                  className="dcs-input dcs-clip-title-input"
                  value={scene.title}
                  onChange={(e) => updateActiveScene({ title: e.target.value })}
                />
              </div>

              <div className="dcs-clip-actions">
                <button
                  type="button"
                  className="dcs-btn"
                  onClick={handleSwapAC}
                >
                  Swap A ⇄ C
                </button>
                <button
                  type="button"
                  className={`dcs-btn ${scene.approved ? "dcs-btn-primary" : ""}`}
                  onClick={() => updateActiveScene({ approved: !scene.approved })}
                >
                  {scene.approved ? "✓ Shot Plan Approved" : "Approve Shot Plan"}
                </button>
              </div>
            </div>

            {/* A • START */}
            <article className="dcs-bridge-card dcs-stage-start">
              <div className="dcs-stage-header">
                <span className="dcs-led-dot dcs-led-amber" />
                <span>A • START</span>
              </div>

              <div className="dcs-stage-body-split">
                <div className="dcs-frame-slot">
                  <span className="dcs-frame-slot-label">Start Frame</span>
                  {scene.startAsset ? (
                    <span className="dcs-field-label">Asset Loaded</span>
                  ) : (
                    <span className="dcs-badge-missing">Missing Start Asset</span>
                  )}
                  <button
                    type="button"
                    className="dcs-btn"
                    disabled={!onGenerateFrame || Boolean(busyAction)}
                    onClick={() => handleGenerateFrame("start")}
                  >
                    {busyAction === "frame-start" ? "Generating..." : "AI Start Frame"}
                  </button>
                </div>

                <label className="dcs-field-group">
                  <span className="dcs-field-label">Prompt</span>
                  <textarea
                    className="dcs-prompt-well"
                    placeholder="Scenario A: opening frame description only. No future action."
                    value={scene.startPrompt}
                    onChange={(e) =>
                      updateActiveScene({ startPrompt: e.target.value })
                    }
                  />
                </label>
              </div>
            </article>

            {/* B • CONNECTION */}
            <article className="dcs-bridge-card dcs-stage-connection">
              <div className="dcs-stage-header">
                <span className="dcs-led-dot dcs-led-sapphire" />
                <span>B • CONNECTION</span>
              </div>

              <label className="dcs-field-group">
                <span className="dcs-field-label">Prompt</span>
                <textarea
                  className="dcs-prompt-well"
                  placeholder='Pure physical bridge: A into C. One camera move / subject move / wipe / flare / orbit. No meta-text like "cut to".'
                  value={scene.connectionPrompt}
                  onChange={(e) =>
                    updateActiveScene({ connectionPrompt: e.target.value })
                  }
                />
              </label>
            </article>

            {/* C • LANDING */}
            <article className="dcs-bridge-card dcs-stage-landing">
              <div className="dcs-stage-header">
                <span className="dcs-led-dot dcs-led-emerald" />
                <span>C • LANDING</span>
              </div>

              <div className="dcs-stage-body-split">
                <div className="dcs-frame-slot">
                  <span className="dcs-frame-slot-label">Landing Frame</span>
                  {scene.landingAsset && (
                    <span className="dcs-field-label">Asset Loaded</span>
                  )}
                  <button
                    type="button"
                    className="dcs-btn"
                    disabled={!onGenerateFrame || Boolean(busyAction)}
                    onClick={() => handleGenerateFrame("landing")}
                  >
                    {busyAction === "frame-landing" ? "Generating..." : "AI Landing Frame"}
                  </button>
                </div>

                <label className="dcs-field-group">
                  <span className="dcs-field-label">Prompt</span>
                  <textarea
                    className="dcs-prompt-well"
                    placeholder="Scenario C: destination frame description only. Visual contrast from A."
                    value={scene.landingPrompt}
                    onChange={(e) =>
                      updateActiveScene({ landingPrompt: e.target.value })
                    }
                  />
                </label>
              </div>
            </article>
          </section>
        </main>
      )}
    </div>
  );
}