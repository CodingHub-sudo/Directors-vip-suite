import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, Download, Film, Link2, RefreshCw, Sparkles, Lock, Plus } from 'lucide-react';
import type { ContinuityBible, DirectorScene, SeamPlan, SceneAsset } from '../types';
import { assembleDraft, clampSeamDuration, compileSeam, getSeam, makeSeam, maxSeamDuration, scaffoldIdea, seamFingerprint, seamWindow, splitDuration, sumSeconds } from '../utils/continuityEngine';
import { downloadTextFile, formatTimecode } from '../utils/studioEngine';

interface Props {
  scenes: DirectorScene[];
  bible: ContinuityBible;
  activeSceneId: string;
  onSaveSeam: (id: string, seam: SeamPlan, expected?: SeamPlan) => void;
  onBuildMissing: () => void;
  onAppend: (draft: DirectorScene[]) => void;
  onNewSequence: (draft: DirectorScene[]) => void;
  onOpenScene: (id: string) => void;
  onEditBible: () => void;
}

function EndpointPreview({ asset, label }: { asset: SceneAsset | null; label: string }) {
  return <div className="dcs-seam-preview">
    {asset?.kind === 'image' ? <img src={asset.url} alt={label} /> :
      asset?.kind === 'video' ? <video src={asset.url} muted preload="metadata" aria-label={label} /> :
      <div className="dcs-preview-placeholder"><Film size={21} /><span>Frame not attached</span></div>}
  </div>;
}

export function ContinuityWorkspace({scenes, bible, activeSceneId, onSaveSeam, onBuildMissing, onAppend, onNewSequence, onOpenScene, onEditBible}: Props) {
  const [selectedId, setSelectedId] = useState(activeSceneId);
  const [idea, setIdea] = useState('');
  const [total, setTotal] = useState('32');
  const [slot, setSlot] = useState('8');
  const [draft, setDraft] = useState<DirectorScene[]>([]);
  const [draftKind, setDraftKind] = useState<'scaffold'|'ai'>('scaffold');
  const [busy, setBusy] = useState<'draft'|'refine'|null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const pairs = scenes.slice(0, -1).map((from, i) => ({from, to: scenes[i + 1], boundary: sumSeconds(scenes.slice(0, i+1).map(s => s.durationSeconds))}));
  const selected = pairs.find(p => p.from.id === selectedId) || pairs[0];
  const seam = selected && getSeam(selected.from, selected.to, bible);
  const stale = Boolean(selected && seam && seam.sourceFingerprint !== seamFingerprint(selected.from, selected.to, bible));
  const saved = Boolean(selected && selected.from.transition.seam?.toSceneId === selected.to.id);
  const totalSeconds = sumSeconds(scenes.map(s => s.durationSeconds));
  const savedCount = pairs.filter(p => p.from.transition.seam?.toSceneId === p.to.id && p.from.transition.seam.sourceFingerprint === seamFingerprint(p.from,p.to,bible)).length;
  const missingEndpoints = Boolean(seam && (!seam.promptA.trim() || !seam.promptC.trim()));
  useEffect(() => { if (selected && !pairs.some(p => p.from.id === selectedId)) setSelectedId(selected.from.id); }, [selected?.from.id, selectedId]);
  const update = (patch: Partial<SeamPlan>) => {
    if (!selected || !seam) return;
    onSaveSeam(selected.from.id, {...seam, ...patch, source:'user'});
  };
  const createDraft = async (ai: boolean) => {
    setError(''); setConfirmNew(false);
    try {
      const schedule = splitDuration(Number(total), Number(slot));
      if (!idea.trim()) throw new Error('Enter a creative concept.');
      if (!ai) {
        setDraft(scaffoldIdea(idea,schedule)); setDraftKind('scaffold'); return;
      }
      setBusy('draft');
      const res = await fetch('/api/ai/draft-continuity-sequence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idea,durations:schedule,continuityBible:bible})});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to draft sequence.');
      setDraft(assembleDraft(data.beats,schedule,'ai_suggested')); setDraftKind('ai');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to prepare draft.'); }
    finally { setBusy(null); }
  };
  const refine = async () => {
    if (!selected || !seam || stale || missingEndpoints) return;
    setBusy('refine'); setError('');
    const {from,to} = selected;
    try {
      const res = await fetch('/api/ai/refine-continuity-seam',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        seam, outgoing:{title:from.title, location:from.location, audioCue:from.audioCue, lipSync:from.lipSync, direction:from.transition.outgoingDirection},
        incoming:{title:to.title, location:to.location, audioCue:to.audioCue, lipSync:to.lipSync, direction:from.transition.incomingDirection},
        continuityBible:bible,maxDurationSeconds:maxSeamDuration(from,to),
      })});
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Refinement failed.');
      // The parent checks the fingerprint again before accepting any async update.
      onSaveSeam(from.id,{...seam,promptB:data.promptB,durationSeconds:clampSeamDuration(data.durationSeconds,from,to),source:'ai_suggested'},seam);
    } catch(err) { setError(err instanceof Error ? err.message : 'Unable to refine seam.'); }
    finally {setBusy(null);}
  };
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(()=>setCopied(false),1800); }
    catch { downloadTextFile(text,'continuity_prompt.txt','text/plain'); }
  };
  const exportPlan = () => downloadTextFile(JSON.stringify({
    schemaVersion: 1, continuityBible:bible, totalDurationSeconds:totalSeconds,
    scenes:scenes.map((s,i)=>({...s,transition:{...s.transition,seam:pairs[i] ? getSeam(s,pairs[i].to,bible) : undefined}})),
    seams:pairs.map(p=>{const plan=getSeam(p.from,p.to,bible);return {fromSceneId:p.from.id,...plan,stale:plan.sourceFingerprint!==seamFingerprint(p.from,p.to,bible),...seamWindow(p.boundary,plan.durationSeconds),compiledPrompt:compileSeam(plan,bible,p.boundary)};}),
  },null,2),'director_continuity_sequence.json','application/json');
  return <div className="dcs-continuity-workspace">
    <section className="dcs-continuity-heading">
      <div><h1>Sequence continuity</h1><p>Connect the outgoing endpoint to the next opening without extending the timeline.</p></div>
      <div className="dcs-continuity-metrics"><button className="dcs-btn dcs-btn-sm" onClick={()=>document.getElementById('sequence-idea')?.scrollIntoView({behavior:'smooth',block:'start'})}><Sparkles size={14}/>Draft sequence</button><div><span>Runtime</span><strong>{totalSeconds.toFixed(2)}s</strong></div><div><span>Seams prepared</span><strong>{savedCount} / {pairs.length}</strong></div></div>
    </section>
    {error && <div role="alert" className="dcs-inline-error">{error}<button className="dcs-btn dcs-btn-sm" onClick={()=>setError('')}>Dismiss</button></div>}
    <section className="dcs-carbon-card dcs-sequence-rail">
      <div className="dcs-section-row"><h2>Sequence map</h2><div className="dcs-actions"><button className="dcs-btn dcs-btn-sm" disabled={!pairs.length || busy!==null} onClick={onBuildMissing}><Link2 size={14}/>Prepare missing seams</button><button className="dcs-btn dcs-btn-sm" disabled={!scenes.length} onClick={exportPlan}><Download size={14}/>Export plan</button></div></div>
      <div className="dcs-sequence-flow">
        {scenes.map((scene,i)=><React.Fragment key={scene.id}>
          <button className="dcs-clip-tile" onClick={()=>onOpenScene(scene.id)}><span>CLIP {String(scene.sceneNumber).padStart(2,'0')} <span>{scene.durationSeconds}s</span></span><strong>{scene.title}</strong>{scene.approved && <small><Lock size={11}/> Approved</small>}</button>
          {i < pairs.length && <button className={'dcs-seam-node '+(selected?.from.id===scene.id?'is-selected':'')} onClick={()=>setSelectedId(scene.id)} disabled={busy!==null} aria-label={`Edit seam ${i+1}`} aria-pressed={selected?.from.id===scene.id}><Link2 size={17}/><span>{i+1}</span></button>}
        </React.Fragment>)}
        {!scenes.length && <p>No clips yet. Draft a sequence below.</p>}
      </div>
    </section>
    {selected && seam && <section className="dcs-carbon-card dcs-seam-editor">
      <div className="dcs-section-row"><div><h2>Clip {selected.from.sceneNumber} <ArrowRight size={16}/> Clip {selected.to.sceneNumber}</h2><p className="dcs-seam-time">At {formatTimecode(selected.boundary)} · {saved ? stale ? 'Source changed' : 'Prepared' : 'Local draft'}</p></div>
        <div className="dcs-actions"><button className="dcs-btn dcs-btn-sm" disabled={busy!==null} onClick={()=>onSaveSeam(selected.from.id,makeSeam(selected.from,selected.to,bible,seam.mode))}><RefreshCw size={13}/>Rebuild from frames</button><button className="dcs-btn dcs-btn-sm dcs-btn-primary" disabled={busy!==null||stale||missingEndpoints} onClick={refine}><Sparkles size={14}/>{busy==='refine'?'Refining…':'Refine B with AI'}</button></div>
      </div>
      {(stale||missingEndpoints) && <div role="status" className="dcs-seam-warning">{stale?'The source endpoint, timing or continuity lock changed. Rebuild this seam before using it.':'Add both endpoint prompts before rendering this seam.'}</div>}
      <div className="dcs-seam-grid">
        <article className="dcs-bridge-card dcs-stage-start"><h3><span className="dcs-led-dot dcs-led-amber"/>A · OUTGOING ENDPOINT</h3><EndpointPreview asset={selected.from.landingAsset} label="Outgoing landing frame"/><label className="dcs-field-label" htmlFor="outgoing-prompt">Prompt A</label><textarea id="outgoing-prompt" className="dcs-prompt-well" value={seam.promptA} readOnly/><button className="dcs-btn dcs-btn-sm" onClick={()=>onOpenScene(selected.from.id)}>Edit source shot</button></article>
        <article className="dcs-bridge-card dcs-stage-connection"><h3><span className="dcs-led-dot dcs-led-sapphire"/>B · CONNECTION</h3>
          <label className="dcs-field-label">Handoff mode<select className="dcs-select" value={seam.mode} disabled={busy!==null||stale} onChange={e=>onSaveSeam(selected.from.id,makeSeam(selected.from,selected.to,bible,e.target.value as SeamPlan['mode']))}><option value="continuous">Continuous action</option><option value="editorial">Intentional editorial cut</option></select></label>
          <label className="dcs-field-label">Adaptive bridge budget (seconds)<input className="dcs-input font-studio-mono" type="number" min={0} max={maxSeamDuration(selected.from,selected.to)} step="0.1" disabled={busy!==null||stale} value={seam.durationSeconds} onChange={e=>update({durationSeconds:clampSeamDuration(Number(e.target.value),selected.from,selected.to)})}/></label>
          <p className="dcs-seam-time">{(seam.durationSeconds/2).toFixed(2)}s reserved on each side · +0s runtime</p>
          <label className="dcs-field-label" htmlFor="bridge-prompt">Prompt B</label><textarea id="bridge-prompt" className="dcs-prompt-well" disabled={busy!==null||stale} value={seam.promptB} onChange={e=>update({promptB:e.target.value})}/></article>
        <article className="dcs-bridge-card dcs-stage-landing"><h3><span className="dcs-led-dot dcs-led-emerald"/>C · INCOMING START</h3><EndpointPreview asset={selected.to.startAsset} label="Incoming start frame"/><label className="dcs-field-label" htmlFor="incoming-prompt">Prompt C</label><textarea id="incoming-prompt" className="dcs-prompt-well" value={seam.promptC} readOnly/><button className="dcs-btn dcs-btn-sm" onClick={()=>onOpenScene(selected.to.id)}>Edit source shot</button></article>
      </div>
      <div className="dcs-section-row dcs-seam-footer"><span><Lock size={15}/> Identity, wardrobe, lighting and palette included as protected instructions. Bridge timing is a planning budget, not extra footage.</span><button className="dcs-btn dcs-btn-primary" disabled={stale||missingEndpoints||busy!==null} onClick={()=>copy(compileSeam(seam,bible,selected.boundary))}>{copied?<Check size={15}/>:<Copy size={15}/>} {copied?'Copied':'Copy A/B/C prompts'}</button></div>
    </section>}
    <section id="sequence-idea" className="dcs-carbon-card dcs-idea-builder">
      <div className="dcs-section-row"><div><h2>Draft sequence from a raw idea</h2><p className="dcs-seam-time">Text planning only. Uses the current Continuity Bible: {bible.projectTitle} · {bible.artistName}.</p></div><button className="dcs-btn dcs-btn-sm" onClick={onEditBible}><Lock size={14}/>Edit continuity lock</button></div>
      <textarea className="dcs-prompt-well" aria-label="Raw creative concept" placeholder="Describe the vision, or enter one rough story beat per line…" value={idea} onChange={e=>setIdea(e.target.value)} />
      <div className="dcs-draft-controls"><label className="dcs-field-label">Total seconds<input type="number" min="0.1" step=".1" className="dcs-input font-studio-mono" value={total} onChange={e=>setTotal(e.target.value)}/></label><label className="dcs-field-label">Clip length (seconds)<input type="number" min=".1" step=".1" className="dcs-input font-studio-mono" value={slot} onChange={e=>setSlot(e.target.value)}/></label><div className="dcs-actions"><button className="dcs-btn" disabled={busy!==null} onClick={()=>createDraft(false)}>Build offline scaffold</button><button className="dcs-btn dcs-btn-primary" disabled={busy!==null} onClick={()=>createDraft(true)}><Sparkles size={15}/>{busy==='draft'?'Drafting…':'Draft with Gemini'}</button></div></div>
      {draft.length>0 && <div className="dcs-draft-results">
        <div className="dcs-section-row"><strong>{draft.length} clips · {sumSeconds(draft.map(s=>s.durationSeconds))}s · {draftKind==='ai'?'AI draft':'Offline scaffold — refine before rendering'}</strong><button className="dcs-btn dcs-btn-sm" onClick={()=>downloadTextFile(JSON.stringify({continuityBible:bible,scenes:draft},null,2),'director_draft.json','application/json')}><Download size={14}/>Export draft</button></div>
        <div className="dcs-draft-list">{draft.map((s,i)=><details key={s.id}><summary><span>{i+1}. {s.title}</span><span>{s.durationSeconds}s</span></summary><p><b>A:</b> {s.startPrompt}</p><p><b>B:</b> {s.connectionPrompt}</p><p><b>C:</b> {s.landingPrompt}</p></details>)}</div>
        {confirmNew ? <div className="dcs-seam-warning"><p>Replace the current timeline with this draft? Export your current plan first. The current Continuity Bible stays active.</p><div className="dcs-actions"><button className="dcs-btn" onClick={()=>setConfirmNew(false)}>Cancel</button><button className="dcs-btn dcs-btn-primary" onClick={()=>{onNewSequence(draft);setDraft([]);setConfirmNew(false);}}>Replace timeline</button></div></div> :
          <div className="dcs-actions"><button className="dcs-btn" disabled={busy!==null} onClick={()=>setConfirmNew(true)}>Use as new sequence</button><button className="dcs-btn dcs-btn-primary" disabled={busy!==null} onClick={()=>{onAppend(draft);setDraft([]);}}><Plus size={15}/>Append to timeline</button></div>}
      </div>}
    </section>
  </div>;
}
