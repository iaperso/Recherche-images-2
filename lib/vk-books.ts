// Independent adapter inspired by the catalogue workflow, not Vkomic source code.
// Enable only for a public community whose catalogue and documents may be redistributed.
type Format='PDF'|'EPUB'|'CBZ'
type File={format:Format;url:string;label?:string}
type Book={key:string;title:string;authors:string[];cover:string|null;source:string;rights:string;kind:'bd';files:File[];referenceUrl:string;volumes?:number|null}
type Topic={id:number;title:string;comments?:number}
type Doc={id?:number;owner_id?:number;title?:string;ext?:string;url?:string}
type Comment={attachments?:{type?:string;doc?:Doc}[]}
type Items<T>={count:number;items:T[]}
type Result={books:Book[];nextPage:number|null;partial:boolean}
const PAGE_SIZE=6
const TOPIC_LIMIT=500
const COMMENT_LIMIT=200
const TTL=5*60*1000
let topicCache:{group:string;until:number;topics:Topic[];partial:boolean}|null=null
const docCache=new Map<string,{until:number;docs:Doc[];partial:boolean}>()
const empty:Result={books:[],nextPage:null,partial:false}
function norm(s:string){return s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()}
function safeUrl(s:unknown){try{const u=new URL(String(s));const h=u.hostname.toLowerCase();return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['vk.com','vk.ru','userapi.com','vkuser.net','vk-cdn.net','vkuserphoto.ru'].some(d=>h===d||h.endsWith('.'+d))?u:null}catch{return null}}
function formatOf(d:Doc):Format|null{const ext=String(d.ext||'').toUpperCase();return ext==='PDF'||ext==='EPUB'||ext==='CBZ'?ext:null}
function pause(ms:number){return new Promise<void>(r=>setTimeout(r,ms))}
async function api<T>(method:'board.getTopics'|'board.getComments',group:string,token:string,params:Record<string,string>,signal:AbortSignal):Promise<Items<T>>{
 const body=new URLSearchParams({group_id:group,access_token:token,v:'5.199',...params})
 const r=await fetch('https://api.vk.ru/method/'+method,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body,signal,cache:'no-store',redirect:'error'})
 if(!r.ok)throw Error('VK unavailable')
 const d=await r.json()
 if(d.error||!Array.isArray(d.response?.items))throw Error('VK catalogue unavailable')
 return d.response
}
async function topics(group:string,token:string,signal:AbortSignal){
 if(topicCache?.group===group&&topicCache.until>Date.now())return topicCache
 const out:Topic[]=[];let partial=false
 for(let offset=0;offset<TOPIC_LIMIT;offset+=100){
  try{const r=await api<Topic>('board.getTopics',group,token,{count:'100',offset:String(offset),preview:'0'},signal)
   out.push(...r.items.filter(x=>Number.isSafeInteger(x.id)&&x.id>0&&typeof x.title==='string'))
   if(offset+r.items.length>=r.count||r.items.length===0)break
   if(offset+100>=TOPIC_LIMIT)partial=true
   await pause(370)
  }catch{if(!out.length)throw Error('VK unavailable');partial=true;break}
 }
 topicCache={group,until:Date.now()+TTL,topics:out,partial};return topicCache
}
async function documents(group:string,token:string,topic:Topic,signal:AbortSignal){
 const key=group+':'+topic.id;const cached=docCache.get(key)
 if(cached&&cached.until>Date.now())return cached
 const docs:Doc[]=[];let partial=false
 for(let offset=0;offset<COMMENT_LIMIT;offset+=100){
  try{const r=await api<Comment>('board.getComments',group,token,{topic_id:String(topic.id),count:'100',offset:String(offset),sort:'asc'},signal)
   for(const c of r.items)for(const a of c.attachments||[])if(a.type==='doc'&&a.doc&&formatOf(a.doc)&&safeUrl(a.doc.url))docs.push(a.doc)
   if(offset+r.items.length>=r.count||r.items.length===0)break
   if(offset+100>=COMMENT_LIMIT)partial=true
   await pause(370)
  }catch{partial=true;break}
 }
 const result={until:Date.now()+TTL,docs:[...new Map(docs.map(d=>[String(d.owner_id)+':'+String(d.id)+':'+d.url,d])).values()],partial}
 if(!partial){if(docCache.size>=200)docCache.clear();docCache.set(key,result)}
 return result
}
async function verify(d:Doc,signal:AbortSignal):Promise<File|null>{
 const format=formatOf(d);let u=safeUrl(d.url);if(!u||!format)return null
 const original=u.href
 try{for(let i=0;i<4;i++){
  const r=await fetch(u.href,{method:'HEAD',redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(2500)]),cache:'no-store'})
  if(r.status>=300&&r.status<400){const next=r.headers.get('location');if(!next)return null;u=safeUrl(new URL(next,u).href);if(!u)return null;continue}
  if(!r.ok)return null
  const mime=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()
  const disposition=r.headers.get('content-disposition')||''
  const generic=mime==='application/octet-stream'&&disposition.toLowerCase().includes('.'+format.toLowerCase())
  const valid=format==='PDF'?mime==='application/pdf'||generic:format==='EPUB'?mime==='application/epub+zip'||generic:['application/vnd.comicbook+zip','application/x-cbz','application/zip','application/x-zip-compressed'].includes(mime)||generic
  return valid?{format,url:original,label:typeof d.title==='string'?d.title:undefined}:null
 }return null}catch{return null}
}
export async function searchVkBooks(q:string,page:number,kind:string,view:string):Promise<Result>{
 const group=process.env.VK_BOOKS_PUBLIC_GROUP_ID?.trim()||''
 const token=process.env.VK_BOOKS_ACCESS_TOKEN?.trim()||''
 if(!group&&!token)return empty
 if(!/^[1-9]\d{0,14}$/.test(group)||!token)return{...empty,partial:true}
 if(kind==='livre')return empty
 const signal=AbortSignal.timeout(18000)
 try{
  const catalog=await topics(group,token,signal);const query=norm(q)
  const matching=catalog.topics.filter(t=>!query||query.split(' ').every(w=>norm(t.title).includes(w)))
  const selected=matching.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE)
  const books:Book[]=[];let partial=catalog.partial
  for(const t of selected){
   const referenceUrl='https://vk.ru/topic-'+group+'_'+t.id
   const base={key:'vk:'+group+':'+t.id,title:t.title,authors:[],cover:null,source:'Catalogue VK public',rights:'Source configurée par l’administrateur ; vérifier les droits de chaque document.',kind:'bd' as const,referenceUrl}
   if(view==='catalogue'){books.push({...base,files:[]});continue}
   if(signal.aborted){partial=true;break}
   const data=await documents(group,token,t,signal);partial||=data.partial
   // Bound verification work; never expose HTML error pages as books.
   const candidates=data.docs.slice(0,30);if(data.docs.length>candidates.length)partial=true
   const files:File[]=[]
   for(let i=0;i<candidates.length;i+=6){if(signal.aborted){partial=true;break}const checks=await Promise.all(candidates.slice(i,i+6).map(d=>verify(d,signal)));files.push(...checks.filter((x):x is File=>x!==null))}
   if(files.length)books.push({...base,files,volumes:files.length})
   await pause(370)
  }
  return{books,nextPage:page*PAGE_SIZE<matching.length?page+1:null,partial}
 }catch{return{...empty,partial:true}}
}

export async function getVkBookFiles(key:string){
 const group=process.env.VK_BOOKS_PUBLIC_GROUP_ID?.trim()||''
 const token=process.env.VK_BOOKS_ACCESS_TOKEN?.trim()||''
 const m=/^vk:([1-9]\d{0,14}):([1-9]\d{0,14})$/.exec(key)
 if(!m||m[1]!==group||!token)return{files:[],partial:true}
 const signal=AbortSignal.timeout(18000)
 try{
  const catalog=await topics(group,token,signal)
  const topic=catalog.topics.find(t=>t.id===Number(m[2]))
  if(!topic)return{files:[],partial:catalog.partial}
  const data=await documents(group,token,topic,signal)
  const candidates=data.docs.slice(0,30)
  const files:File[]=[]
  for(let i=0;i<candidates.length;i+=6){
   if(signal.aborted)return{files,partial:true}
   const checks=await Promise.all(candidates.slice(i,i+6).map(d=>verify(d,signal)))
   files.push(...checks.filter((x):x is File=>x!==null))
  }
  return{files,partial:data.partial||data.docs.length>candidates.length||signal.aborted}
 }catch{return{files:[],partial:true}}
}
