// Private, ephemeral snapshots. Only cache complete small views; callers
// clear this map on mutation or lock and always revalidate with the server.
const TTL=45000, MAX_VIEWS=8, MAX_ROWS=24;
export function rememberView(cache,key,items,total,now=Date.now()){
 if(!Number.isInteger(total)||total<0||total>MAX_ROWS||items.length!==total)return;
 cache.delete(key);
 cache.set(key,{items,total,until:now+TTL});
 while(cache.size>MAX_VIEWS)cache.delete(cache.keys().next().value);
}
export function recallView(cache,key,now=Date.now()){
 const entry=cache.get(key);
 if(!entry)return null;
 cache.delete(key);
 if(entry.until<=now)return null;
 cache.set(key,entry);
 return entry;
}
