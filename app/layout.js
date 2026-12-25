import './globals.css';
export const metadata={
  title:'Prompt Vault',
  description:'A private library for your AI prompts and results.',
  manifest:'/manifest.webmanifest',
  robots:{index:false,follow:false},
  icons:{icon:'/logo.png',apple:'/icon-192.png'}
};
export const viewport={width:'device-width',initialScale:1,viewportFit:'cover',themeColor:'#f5f5f0'};
export default function RootLayout({children}) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:"try{var t=localStorage.getItem('vault-theme');if(t==='dark'){document.documentElement.dataset.theme='dark';var m=document.querySelector('meta[name=theme-color]');if(m)m.content='#111b18';}}catch(e){}"}}/></head><body>{children}</body></html>;
}

