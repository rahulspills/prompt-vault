import './globals.css';
export const metadata={
  title:'Prompt Vault',
  description:'A private library for your AI prompts and results.',
  manifest:'/manifest.webmanifest',
  robots:{index:false,follow:false},
  icons:{icon:'/logo.png',apple:'/icon-192.png'}
};
export const viewport={width:'device-width',initialScale:1,viewportFit:'cover',themeColor:'#f6f4ef'};
export default function RootLayout({children}) {
  return <html lang="en"><body>{children}</body></html>;
}

