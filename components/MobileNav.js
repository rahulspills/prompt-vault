'use client';
export function MobileIcon({name,size=22}){
 const paths={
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
