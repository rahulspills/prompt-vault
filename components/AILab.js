'use client';
import {useEffect,useRef,useState} from 'react';
import Dialog from './Dialog';
import {AI_TASKS,MAX_AI_TEXT,MAX_AI_IMAGE,MAX_AI_INSTRUCTION,AI_OPTIMIZER_TOOLS,AI_CUSTOMIZER_PRESETS} from '../lib/ai-lab.mjs';
import {request,networkMessage} from '../lib/client.mjs';
import {MobileIcon} from './MobileNav';

let localCooldownUntil=0;
function readFile(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('Could not read image.'));r.readAsDataURL(file);});}
export default function AILab({onClose,onError,onApply,initialText='',initialTask='improve',allowedTasks,dialogTitle='AI Lab',applyLabel='Use in draft',applyConfirmation='Use this suggestion in the current draft? It will not be saved until you save the editor.',resourceMode=false}){
 const tasks=allowedTasks||Object.keys(AI_TASKS).filter(id=>!id.startsWith('resource'));
 const [task,setTask]=useState(tasks.includes(initialTask)?initialTask:tasks[0]),[text,setText]=useState(initialText.length>MAX_AI_TEXT?'':initialText),[image,setImage]=useState(null),[consent,setConsent]=useState(false);
 const [enabled,setEnabled]=useState(null),[checking,setChecking]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null),[copied,setCopied]=useState(false),[cooldown,setCooldown]=useState(()=>Math.max(0,Math.ceil((localCooldownUntil-Date.now())/1000)));
 const controller=useRef(null),mounted=useRef(true),running=useRef(false);
 const config=AI_TASKS[task];
 const metadataTask=task==='smartfill'||task==='resourcefill',metadataKeys=task==='resourcefill'?['title','tags','category']:['title','tags','category','tool'];
 const [instruction,setInstruction]=useState(''),[platform,setPlatform]=useState(''),[metadataFields,setMetadataFields]=useState(['title','tags','category','tool']);
 const ready=Boolean(enabled&&consent&&!cooldown&&(task==='image'?image:text.trim())&&(task!=='customize'||instruction.trim())&&(task!=='optimize'||AI_OPTIMIZER_TOOLS.includes(platform)));
 useEffect(()=>{mounted.current=true;const c=new AbortController();request('/api/ai-lab',{signal:c.signal}).then(data=>{if(c.signal.aborted)return;setEnabled(data.enabled);if(data.retryAfter){localCooldownUntil=Math.max(localCooldownUntil,Date.now()+data.retryAfter*1000);setCooldown(Math.max(0,Math.ceil((localCooldownUntil-Date.now())/1000)));}}).catch(e=>{if(e.name!=='AbortError'){setError('Could not check AI Lab availability.');if(e.status===401)onError?.(e);}}).finally(()=>{if(!c.signal.aborted)setChecking(false);});return()=>{mounted.current=false;c.abort();controller.current?.abort();};},[]);
 useEffect(()=>{if(cooldown<=0)return;const t=setTimeout(()=>setCooldown(n=>Math.max(0,n-1)),1000);return()=>clearTimeout(t);},[cooldown]);
 function reset(){setResult(null);setCopied(false);setError('');setConsent(false);}
 async function pick(e){const f=e.target.files?.[0];e.target.value='';reset();setImage(null);if(!f)return;
  if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>MAX_AI_IMAGE){setError('Choose a JPG, PNG or WebP image under 1.5 MB.');return;}
  try{const value=await readFile(f);if(mounted.current)setImage({value,name:f.name});}catch(e){if(mounted.current)setError(e.message);}
 }
 async function run(e){
  e.preventDefault();if(running.current||!ready)return;
  running.current=true;const c=new AbortController();controller.current=c;setBusy(true);setConsent(false);setResult(null);setCopied(false);setError('');
  try{const response=await fetch('/api/ai-lab',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',signal:c.signal,body:JSON.stringify({task,text,consent:true,...(task==='image'?{image:image.value}:{}),...(task==='customize'?{instruction}:{}),...(task==='optimize'?{platform}:{})})});const data=await response.json();if(!mounted.current||c.signal.aborted)return;
   if(!response.ok){if(response.status===429){const seconds=Math.max(5,Number(data.retryAfter)||60);localCooldownUntil=Date.now()+seconds*1000;setCooldown(seconds);}if(response.status===401)onError?.(Object.assign(Error(data.error),{status:401}));throw Error(data.error||'AI request failed.');}
   setResult({...data,target:config.target});setMetadataFields(metadataKeys);setConsent(false);
  }catch(e){if(mounted.current&&!c.signal.aborted)setError(networkMessage(e));}
  finally{running.current=false;if(mounted.current&&controller.current===c){controller.current=null;setBusy(false);}}
 }
 function cancel(){controller.current?.abort();setConsent(false);setError('Request canceled. NVIDIA may already have received the input.');}
 async function copy(value=result?.output,key='all'){try{await navigator.clipboard.writeText(value);setCopied(key);}catch{setError('Clipboard unavailable. Select the result and copy manually.');}}
 function apply(value=result?.output,target=result?.target){if(!result||!onApply||!target)return;if(window.confirm(applyConfirmation)){onApply(target,value,{text});onClose();}}
 function applyMetadata(){const chosen=Object.fromEntries(metadataFields.map(key=>[key,result.structured[key]]));if(metadataFields.length)apply(chosen,'metadata');}
 function choosePreset(value){setInstruction(value);reset();}
 return <Dialog title={dialogTitle} kind="panel" wide onClose={onClose}>
 <div className="mobile-panel ai-lab">
  <div className="ai-lab-intro"><span className="tag">Experimental · NVIDIA</span><strong>Nemotron 3.5 Super VL</strong><p className="small">Testing and evaluation only. No paid provider fallback. Do not send confidential information, private images, credentials or personal data.</p></div>
  {checking?<p role="status">Checking availability…</p>:enabled===false?<div className="notice">AI Lab is disabled. Add your testing key and enable the lab in Vercel, then redeploy.</div>:null}
  {initialText.length>MAX_AI_TEXT&&<p className="small">The draft exceeds the AI input limit. Paste only a non-confidential excerpt.</p>}
  <form className="mobile-panel ai-lab-form" onSubmit={run}>
   {resourceMode&&<p className="small">AI only reads the text you review below. It does not open links, send attachments or read your other resources.</p>}
   {tasks.length>1&&<label>Task<select value={task} disabled={busy} onChange={e=>{setTask(e.target.value);setImage(null);setInstruction('');setPlatform('');reset();}}>{tasks.map(id=><option key={id} value={id}>{AI_TASKS[id].label}{id==='image'?' — May not work':''}</option>)}</select></label>}
   <label>{task==='image'?'Optional context':'Text to send to NVIDIA'}<textarea rows={6} value={text} disabled={busy} maxLength={MAX_AI_TEXT} onChange={e=>{setText(e.target.value);reset();}} placeholder={task==='image'?'Optional non-confidential notes':'Paste or type non-confidential sample text…'}/><small>{text.length.toLocaleString()} / {MAX_AI_TEXT.toLocaleString()} characters</small></label>
   {task==='customize'&&<div className="ai-customizer-options"><div className="ai-preset-row" aria-label="Quick modifications">{AI_CUSTOMIZER_PRESETS.map(([label,value])=><button key={label} type="button" className={'btn '+(instruction===value?'active':'')} disabled={busy} aria-pressed={instruction===value} onClick={()=>choosePreset(value)}>{label}</button>)}</div><label>Customization instruction<textarea rows={3} value={instruction} maxLength={MAX_AI_INSTRUCTION} disabled={busy} onChange={e=>{setInstruction(e.target.value);reset();}} placeholder="e.g. Change the background to a rainy city street."/></label></div>}
   {task==='optimize'&&<label>Target AI tool<select value={platform} disabled={busy} required onChange={e=>{setPlatform(e.target.value);reset();}}><option value="">Choose a tool</option>{AI_OPTIMIZER_TOOLS.map(tool=><option key={tool} value={tool}>{tool}</option>)}</select></label>}
   {task==='image'&&<p className="notice" role="status">NVIDIA vision may be temporarily unavailable. Image to Prompt may fail with HTTP 503 while NVIDIA resolves the issue. You can still try it.</p>}
   {task==='image'&&<fieldset><legend>Choose a sample image</legend><input aria-label="Sample image" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={pick}/>{image&&<div className="ai-image-row"><img src={image.value} alt="Selected sample image"/><span>{image.name}</span><button type="button" className="btn" disabled={busy} onClick={()=>{setImage(null);reset();}}>Remove</button></div>}<p className="small">JPG, PNG or WebP · up to 1.5 MB. Metadata is stripped before sending to NVIDIA.</p></fieldset>}
   <label className="check ai-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> I confirm this input is non-confidential and can be sent to NVIDIA for testing.</label>
   {busy?<button type="button" className="btn block" onClick={cancel}>Cancel request</button>:<button className="btn primary block" type="submit" disabled={!ready}>{cooldown?'Wait '+cooldown+'s':metadataTask?'Generate metadata':task==='variations'?'Generate 3 variations':task==='customize'?'Customize prompt':task==='optimize'?'Optimize prompt':'Generate suggestion'}</button>}
  </form>
  {busy&&<p role="status" className="ai-waiting small"><span className="ai-spinner" aria-hidden="true"/> Waiting for NVIDIA…</p>}
  {error&&<p role="alert" className="notice error">{error}</p>}
  {result&&<section className="ai-result">
   <h3>{metadataTask?'Suggested details':task==='variations'?'Your 3 variations':'Suggestion'}</h3>
   {result.truncated&&<p className="small">The answer reached its output limit. Review before using.</p>}
   {metadataTask&&result.structured?<div className="ai-metadata-list">
    {onApply&&<p className="small">Select the fields to update in your draft. Existing values are only replaced if selected.</p>}
    {metadataKeys.map(key=><label className="ai-metadata-row" key={key}>{onApply&&<input type="checkbox" aria-label={'Apply '+key} checked={metadataFields.includes(key)} onChange={e=>setMetadataFields(old=>e.target.checked?[...old,key]:old.filter(v=>v!==key))}/>}<span><strong>{({title:'Title',tags:'Tags',category:'Collection / folder',tool:'AI tool'})[key]}</strong><span>{key==='tags'?result.structured.tags.join(', '):result.structured[key]}</span></span></label>)}
    <div className="resource-actions"><button className="btn" onClick={()=>copy() }>{copied==='all'?'Copied ✓':'Copy details'}</button>{onApply&&<button className="btn primary" disabled={!metadataFields.length} onClick={applyMetadata}>Apply selected</button>}</div>
   </div>:task==='variations'&&result.structured?<div className="ai-variation-list">
    {result.structured.variations.map((v,i)=><article className="ai-variation" key={i}><h3>{v.title}</h3><div className="ai-result-text">{v.prompt}</div><div className="resource-actions"><button className="btn" onClick={()=>copy(v.prompt,String(i))}>{copied===String(i)?'Copied ✓':'Copy variation'}</button>{onApply&&<button className="btn primary" onClick={()=>apply(v.prompt,'prompt')}>{applyLabel}</button>}</div></article>)}
   </div>:<><div className="ai-result-text">{result.output}</div><div className="resource-actions"><button className="btn" onClick={()=>copy()}><MobileIcon name="copy" size={16}/> {copied==='all'?'Copied ✓':'Copy'}</button>{onApply&&result.target&&<button className="btn primary" onClick={()=>apply()}>{applyLabel}</button>}</div></>}
   {(result.usage?.input!=null||result.usage?.output!=null)&&<p className="small">Tokens: {result.usage.input??'—'} input · {result.usage.output??'—'} output</p>}
  </section>}
 </div></Dialog>;
}
