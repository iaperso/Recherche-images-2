import {parsePublishedCatalog,norm,type Catalog} from './vkomic-index.ts'
export {parsePublishedCatalog} from './vkomic-index.ts'
const URL='https://g-kylexy.github.io/vkomic/catalog-v1.json'
const LIMIT=32
async function load():Promise<Catalog>{
 try{
  const r=await fetch(URL,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(7000),next:{revalidate:1800}})
  if(!r.ok||!r.body)return{entries:[],status:'unavailable',generatedAt:null}
  const reader=r.body.getReader(),decoder=new TextDecoder();let size=0,text=''
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>12_000_000){await reader.cancel();return{entries:[],status:'unavailable',generatedAt:null}}text+=decoder.decode(value,{stream:true})}text+=decoder.decode()}finally{reader.releaseLock()}
  return parsePublishedCatalog(JSON.parse(text))
 }catch{return{entries:[],status:'unavailable',generatedAt:null}}
}
export async function searchPublishedCatalog(q:string,page:number){
 const data=await load(),terms=norm(q).split(' ').filter(Boolean)
 const books=data.entries.filter(b=>terms.every(t=>norm([b.title,...b.genres,...b.titles].join(' ')).includes(t)))
 return{books:books.slice((page-1)*LIMIT,page*LIMIT),nextPage:page*LIMIT<books.length?page+1:null,partial:false,vkStatus:data.status==='published'?'published':data.status==='empty'?'published-empty':'published-unavailable',total:books.length,generatedAt:data.generatedAt}
}
