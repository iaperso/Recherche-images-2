// Read the catalogue explicitly published by Vkomic, without VK credentials.
// Never copy access keys, tokens, private URLs or attachment download URLs.
type Node={type?:unknown;title?:unknown;vkGroupId?:unknown;vkTopicId?:unknown;extension?:unknown;children?:unknown;unavailable?:unknown}
export type Entry={key:string;title:string;authors:string[];cover:null;source:string;rights:string;kind:'bd';files:never[];referenceUrl:string;volumes:number;genres:string[];titles:string[]}
export type Catalog={entries:Entry[];status:'published'|'empty'|'unavailable';generatedAt:string|null}
export const norm=(s:string)=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const id=(v:unknown)=>typeof v==='string'&&/^[1-9]\d{0,14}$/.test(v)?v:null
const title=(v:unknown)=>typeof v==='string'?v.trim().slice(0,200):''
export function parsePublishedCatalog(raw:unknown):Catalog{
 if(!raw||typeof raw!=='object')return{entries:[],status:'unavailable',generatedAt:null}
 const data=raw as Record<string,unknown>
 if(data.schemaVersion!==1||!Array.isArray(data.items))return{entries:[],status:'unavailable',generatedAt:null}
 const entries=new Map<string,Entry>();let visited=0
 function walk(nodes:unknown[],ancestors:string[],depth:number){
  if(depth>12)return
  for(const rawNode of nodes){
   if(++visited>100000)return
   if(!rawNode||typeof rawNode!=='object')continue
   const n=rawNode as Node
   if(n.type==='file'||n.unavailable===true)continue
   const name=title(n.title),group=id(n.vkGroupId),topic=id(n.vkTopicId)
   const children=Array.isArray(n.children)?n.children:[]
   const docs=children.flatMap(child=>{
    if(!child||typeof child!=='object')return[]
    const f=child as Node
    return f.type==='file'&&/^(PDF|EPUB|CBZ|CBR)$/i.test(String(f.extension||''))&&title(f.title)?[title(f.title)]:[]
   })
   if(name&&group&&topic&&(n.type==='series'||docs.length)){
    const key='vkomic:'+group+':'+topic
    if(!entries.has(key))entries.set(key,{key,title:name,authors:[],cover:null,source:'Catalogue publié par Vkomic',rights:'Index bibliographique ; consulter les documents sur la source selon les droits et autorisations.',kind:'bd',files:[],referenceUrl:'https://vk.ru/topic-'+group+'_'+topic,volumes:docs.length,genres:ancestors.slice(-3),titles:[...new Set(docs)].slice(0,200)})
   }
   walk(children,name?[...ancestors,name]:ancestors,depth+1)
  }
 }
 walk(data.items,[],0)
 return{entries:[...entries.values()],status:entries.size?'published':'empty',generatedAt:typeof data.generatedAt==='string'?data.generatedAt:null}
}
