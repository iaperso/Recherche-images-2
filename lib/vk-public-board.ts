// Read only the anonymously accessible HTML of the designated discussion board.
// No login, cookies, access keys, evasion, or file proxy.
const HOST='https://vk.ru'
const BOARD=HOST+'/board203785966'
const INDEX=HOST+'/topic-203785966_47515406'
const GROUP='203785966'
const SAMPLE=HOST+'/topic-203785966_47435057?offset=0'
type Topic={key:string;title:string;authors:string[];cover:null;source:string;rights:string;kind:'bd';files:never[];referenceUrl:string}
export function parsePublicTopics(html:string):Topic[]{
 const seen=new Map<string,Topic>()
 const decode=(s:string)=>s.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g,' ').replace(/&#(\d+);/g,(_,n)=>{const v=Number(n);return v>0&&v<=0x10ffff?String.fromCodePoint(v):''}).replace(/&#x([0-9a-f]+);/gi,(_,n)=>{const v=parseInt(n,16);return v>0&&v<=0x10ffff?String.fromCodePoint(v):''})
 for(const a of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a\s*>/gi)){
  let url:URL;try{url=new URL(decode(a[2]),HOST)}catch{continue}
  if(!['vk.ru','vk.com','m.vk.ru','m.vk.com'].includes(url.hostname)||url.protocol!=='https:')continue
  const m=new RegExp('^/topic-'+GROUP+'_(\\d+)$').exec(url.pathname)
  if(!m)continue
  const title=decode(a[3].replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim()
  if(title.length<3||title.length>200||/^(https?:|@topic|topic[-_]|discussion$|commentaires?$|\\d+$)/i.test(title))continue
  const key='vk-web:'+m[1]
  if(!seen.has(key))seen.set(key,{key,title,authors:[],cover:null,source:'Discussions publiques VK',rights:'Notice de discussion publique ; consultation des fichiers sur VK selon leurs droits et autorisations.',kind:'bd',files:[],referenceUrl:HOST+url.pathname})
 }
 return [...seen.values()]
}
// Only literal HTTPS URLs to PDFs on VK's public CDN. Never infer opaque IDs.
export function findPublicPdfUrls(html:string):string[]{
 const urls=new Set<string>()
 const cleaned=html.replace(/\\\//g,'/').replace(/\\u002[fF]/g,'/').replace(/&amp;/g,'&')
 for(const match of cleaned.matchAll(/https:\/\/(?:[a-z0-9-]+\.)*vkuserphoto\.ru\/[^\s"'<>\\]+?\.pdf(?:\?[^\s"'<>\\]*)?(?=[\s"'<>\\]|$)/gi)){
  try{const u=new URL(match[0]);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/^(?:[a-z0-9-]+\.)*vkuserphoto\.ru$/i.test(u.hostname)&&/\.pdf$/i.test(u.pathname)&&!u.search&&!u.hash)urls.add(u.href)}catch{}
  if(urls.size>=100)break
 }
 return [...urls]
}
async function checkPdf(url:string){
 try{
  const r=await fetch(url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(3500),cache:'no-store'})
  return{status:r.status,pdf:r.ok&&(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()==='application/pdf'}
 }catch{return{status:0,pdf:false}}
}
async function read(url:string){
 try{
  const r=await fetch(url,{headers:{Accept:'text/html','User-Agent':'VisualSearch2 (public discussion index)'},redirect:'manual',signal:AbortSignal.timeout(7000),next:{revalidate:1800}})
  if(!r.ok||!r.body)return{topics:[] as Topic[],status:r.status}
  if(!r.headers.get('content-type')?.includes('text/html'))return{topics:[] as Topic[],status:r.status}
  const reader=r.body.getReader(),decoder=new TextDecoder();let size=0,html=''
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>3_000_000){await reader.cancel();return{topics:[] as Topic[],status:r.status}}html+=decoder.decode(value,{stream:true})}html+=decoder.decode()}finally{reader.releaseLock()}
  const pdfs=findPublicPdfUrls(html);const verified=await Promise.all(pdfs.slice(0,4).map(checkPdf));
  return{topics:parsePublicTopics(html),status:r.status,diagnostic:{bytes:size,pdfNames:(html.match(/\.pdf\b/gi)||[]).length,directPdfUrls:pdfs.length,verifiedPdfChecks:verified,documentMarkers:(html.match(/(?:vkuserphoto\.ru|\bdoc-\d+_\d+|\.pdf\b|\.cbz\b)/gi)||[]).length,topicMarkers:(html.match(/topic-203785966_\d+/gi)||[]).length}}
 }catch{return{topics:[] as Topic[],status:0}}
}
export async function searchPublicVk(q:string,page:number){
 const results=await Promise.all([read(BOARD),read(INDEX),read(SAMPLE)])
 const all=[...new Map(results.flatMap(r=>r.topics).map(b=>[b.key,b])).values()]
 const norm=(s:string)=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
 const terms=norm(q).split(/\s+/).filter(Boolean)
 const books=all.filter(b=>terms.every(t=>norm(b.title).includes(t)))
 return{books:books.slice((page-1)*32,page*32),nextPage:page*32<books.length?page+1:null,partial:false,vkStatus:all.length?'public-web':'public-web-unavailable',total:books.length,publicHttp:results.map(r=>r.status),diagnostic:results.map(r=>'diagnostic' in r?r.diagnostic:null)}
}
