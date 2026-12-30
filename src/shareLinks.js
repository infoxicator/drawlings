const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN=/^[0-9a-f]{64}$/i;
const CODE=/^[a-z]{5}$/i;
// A code viewer has no aquarium id until the server resolves it, so the code
// also names the connection locally (for example its offline cache).
const codeViewer=code=>({id:code.toUpperCase(),code:code.toUpperCase(),mode:'viewer'});
// Accepts a short link (…/#KQZRM), the 5 letters typed on their own, or a
// long link from before short codes (…/#aquarium=<id>&key=<secret>).
export function parseShareLink(value){
 const typed=String(value??'').trim();
 if(CODE.test(typed))return codeViewer(typed);
 try{
  const url=new URL(typed),hash=url.hash.slice(1);
  if(CODE.test(hash))return codeViewer(hash);
  const params=new URLSearchParams(hash),id=params.get('aquarium'),token=params.get('key');
  if(UUID.test(id||'')&&TOKEN.test(token||''))return {id:id.toLowerCase(),token:token.toLowerCase(),mode:'viewer'};
 }catch{}
 return null;
}
export function makeShareLink(connection,base){
 const url=new URL(base);
 url.hash=connection.code||new URLSearchParams({aquarium:connection.id,key:connection.token}).toString();
 return url.href;
}
// True when a link opens this owner's own drawings.
export function sameShare(owner,link){return !!owner&&(link.code?owner.code===link.code:owner.id===link.id&&owner.token===link.token);}
export function newShareToken(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');}
// Letters only, so a code can be read off a TV and typed on a remote.
// Rejection sampling keeps every letter equally likely (256 is not a multiple of 26).
export function newShareCode(){
 const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ';let code='';
 while(code.length<5){const [b]=crypto.getRandomValues(new Uint8Array(1));if(b<234)code+=letters[b%26];}
 return code;
}
