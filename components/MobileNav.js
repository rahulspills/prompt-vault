'use client';
export function MobileIcon({name,size=22}){
 const paths={
  sparkles:<><path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3ZM19 2v4m-2-2h4M5 19v3m-1.5-1.5h3"/></>,
  moon:<path d="M20.5 15A9 9 0 0 1 9 3.5 9 9 0 1 0 20.5 15Z"/>,
  sun:<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  trash:<><path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></>,
  edit:<><path d="m14 5 5 5M4 20l1-5L16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L9 19Z"/></>,
  'chevron-right':<path d="m9 6 6 6-6 6"/>,
  'chevron-left':<path d="m15 6-6 6 6 6"/>,
  refresh:<><path d="M20 8a8 8 0 1 0 0 8M20 3v5h-5"/></>,
  download:<><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></>,
  storage:<><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.1m-.1 9h.1"/></>,
  external:<><path d="M13 5h6v6m0-6-9 9M19 13v6H5V5h6"/></>,
  close:<path d="m6 6 12 12M18 6 6 18"/>,
  lock:<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></>,
  search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
  copy:<><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></>,
  more:<><circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/></>,
  chat:<path d="M20 11a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 14-4Z"/>,
  file:<><path d="M6 3h8l4 4v14H6zM14 3v5h5M9 12h6M9 16h6"/></>,
  video:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></>,
  home:<><path d="M3 10 12 3l9 7v10h-6v-6H9v6H3z"/></>,
  folder:<path d="M3 6h7l2 3h9v11H3z"/>,
  add:<><path d="M12 5v14M5 12h14"/></>,
  favorite:<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>,
  gear:<><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><circle cx="12" cy="12" r="7"/></>,
  settings:<><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/></>,
  single:<rect x="5" y="4" width="14" height="16" rx="2"/>,
  grid:<><rect x="3" y="4" width="7" height="7" rx="1"/><rect x="14" y="4" width="7" height="7" rx="1"/><rect x="3" y="15" width="7" height="5" rx="1"/><rect x="14" y="15" width="7" height="5" rx="1"/></>,
  image:<><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1"/><path d="m3 17 5-5 4 4 4-5 5 6"/></>
 };
 return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
export default function MobileNav({active,onHome,onFolders,onAdd,onFavorites,onSettings}){
 const nav=[['home','Home',onHome],['folder','Folders',onFolders],['add','New',onAdd],['favorite','Favorites',onFavorites],['settings','Settings',onSettings]];
 return <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
  {nav.map(([key,label,action])=><button key={key} type="button" className={'mobile-nav-btn '+(active===key?'active ':'')+(key==='add'?'nav-add':'')} aria-current={active===key?'page':undefined} onClick={action}><span className="mobile-nav-icon"><MobileIcon name={key}/></span><span>{label}</span></button>)}
 </nav>;
}
