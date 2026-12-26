// Fallback when an older installed PWA has not activated the new service worker.
export async function POST(){
 return new Response('Open Prompt Vault and paste your link in Resources. The new share handler is not active yet.',{status:400,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
}
