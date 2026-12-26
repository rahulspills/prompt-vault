// Sample only the edges adjacent to the letterbox. Ignore transparent pixels
// and keep near-white/near-black mattes comfortably away from pure endpoints.
export function edgeMatte(pixels,size=12,axis='sides'){
 if(!Number.isInteger(size)||size<4||pixels.length!==size*size*4)return null;
 let r=0,g=0,b=0,total=0;
 const edge=Math.max(1,Math.floor(size/6));
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  if(axis==='sides'?x>=edge&&x<size-edge:y>=edge&&y<size-edge)continue;
  const i=(y*size+x)*4,alpha=pixels[i+3]/255;
  if(alpha<.5)continue;
  r+=pixels[i]*alpha;g+=pixels[i+1]*alpha;b+=pixels[i+2]*alpha;total+=alpha;
 }
 if(!total)return null;
 const channels=[r/total,g/total,b/total];
 // Clamp only luminance extremes by mixing toward neutral instead of clipping hue.
 const luminance=.2126*channels[0]+.7152*channels[1]+.0722*channels[2];
 const target=Math.max(52,Math.min(215,luminance));
 const shift=target-luminance;
 return 'rgb('+channels.map(c=>Math.round(Math.max(0,Math.min(255,c+shift)))).join(', ')+')';
}
