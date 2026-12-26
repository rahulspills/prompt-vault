'use client';
import {mediaSrc} from '../lib/client.mjs';
import {quotaStatus} from '../lib/storage-report.mjs';
const mb=bytes=>(bytes/1_000_000).toFixed(bytes<1_000_000?2:1)+' MB';
export default function StorageReport({storage}){
 const total=storage.originals.bytes+storage.thumbnails.bytes;
 const {percent,level}=quotaStatus(total),partial=storage.originals.partial||storage.thumbnails.partial;
 const warning={warning:'Getting full · review large images soon.',danger:'Storage nearly full · back up and review unused files.',critical:'Critical storage level · new uploads may fail until you free space.'}[level];
 return <>
  <div className="storage-total storage-summary">
   <div className="storage-total-line"><strong>{mb(total)}</strong><span>of 1 GB</span></div>
   <div className={'storage-meter '+level} role="progressbar" aria-label="Estimated free-tier image storage usage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,Math.round(percent))}><span style={{width:Math.min(100,percent)+'%'}}/></div>
   <span>{percent.toFixed(1)}% of free storage{partial?' · partial scan':''}</span>
   {warning&&<p className="storage-warning" role="status">{warning}</p>}
  </div>
  <div className="storage-grid">{[['Originals',storage.originals.files,mb(storage.originals.bytes)],['Thumbnails',storage.thumbnails.files,mb(storage.thumbnails.bytes)],['Active records',storage.active],['Trash',storage.trash]].map(([label,n,detail])=><div key={label}><strong>{n}</strong><span>{label}</span>{detail&&<small>{detail}</small>}</div>)}</div>
  {!!storage.largest?.length&&<section className="storage-largest"><h3>Largest images</h3><p className="small">Review these first if you need to free space. Nothing is deleted here.</p>{storage.largest.map(row=><div className="storage-file-row" key={row.path}><div><strong>{row.owner?.title||'Image '+row.path.slice(-15)}</strong><small>{row.owner?(row.owner.trash?'In Trash':'Saved record'):'No current title · may be in history or unused'}</small></div><span>{mb(row.bytes)}</span>{mediaSrc('vault:'+row.path)&&<a className="btn" href={mediaSrc('vault:'+row.path)} target="_blank" rel="noopener noreferrer" aria-label={'View image '+(row.owner?.title||row.path)}>View</a>}</div>)}</section>}
  <p className="small">Estimate covers this vault's two image buckets only. Other buckets, database and bandwidth are not included. Check Supabase's dashboard for official account usage.</p>
 </>;
}
