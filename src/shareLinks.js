const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN=/^[0-9a-f]{64}$/i;
export function parseShareLink(value){
 try{
  const url=new URL(value),params=new URLSearchParams(url.hash.slice(1)),id=params.get('aquarium'),token=params.get('key');
  if(UUID.test(id||'')&&TOKEN.test(token||''))return {id:id.toLowerCase(),token:token.toLowerCase(),mode:'viewer'};
 }catch{}
 return null;
}
export function makeShareLink(connection,base){
 const url=new URL(base);url.hash=new URLSearchParams({aquarium:connection.id,key:connection.token}).toString();return url.href;
}
export function newShareToken(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');}
