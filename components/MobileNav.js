'use client';
export function MobileIcon({name,size=22}){
 const paths={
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
  settings:<><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/></>,
  single:<rect x="5" y="4" width="14" height="16" rx="2"/>,
  grid:<><rect x="3" y="4" width="7" height="7" rx="1"/><rect x="14" y="4" width="7" height="7" rx="1"/><rect x="3" y="15" width="7" height="5" rx="1"/><rect x="14" y="15" width="7" height="5" rx="1"/></>,
  image:<><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1"/><path d="m3 17 5-5 4 4 4-5 5 6"/></>
 };
 return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
export default function MobileNav({active,onHome,onFolders,onAdd,onFavorites,onSettings}){
 const nav=[['home','Home',onHome],['folder','Folders',onFolders],['add','Add',onAdd],['favorite','Favorites',onFavorites],['settings','Settings',onSettings]];
 return <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
  {nav.map(([key,label,action])=><button key={key} type="button" className={'mobile-nav-btn '+(active===key?'active ':'')+(key==='add'?'nav-add':'')} aria-current={active===key?'page':undefined} onClick={action}><span className="mobile-nav-icon"><MobileIcon name={key}/></span><span>{label}</span></button>)}
 </nav>;
}
