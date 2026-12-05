import {NextRequest,NextResponse} from 'next/server'
import {searchBooks} from '../../../lib/direct-books'
import {searchReferences} from '../../../lib/book-references'
import {searchVkBooks} from '../../../lib/vk-books'
import {searchPublishedCatalog} from '../../../lib/vkomic-catalog'
import {searchPublicVk} from '../../../lib/vk-public-board'
export const maxDuration=30
export async function GET(req:NextRequest){
 const q=(req.nextUrl.searchParams.get('q')||'').trim().slice(0,180)
 const page=Math.max(1,Math.min(100,Math.floor(Number(req.nextUrl.searchParams.get('page'))||1)))
 const requestedKind=req.nextUrl.searchParams.get('kind')||'bd'
 const kind=['bd','livre','all','manga','comics'].includes(requestedKind)?requestedKind:'bd'
 const view=req.nextUrl.searchParams.get('view')==='catalogue'?'catalogue':'direct'
 const source=req.nextUrl.searchParams.get('source')||'all'
 if(source==='vk'&&view==='direct'){
  const group=process.env.VK_BOOKS_PUBLIC_GROUP_ID?.trim()||''
  const token=process.env.VK_BOOKS_ACCESS_TOKEN?.trim()||''
  if(!/^[1-9]\d{0,14}$/.test(group)||!token)return NextResponse.json({books:[],nextPage:null,partial:false,vkStatus:'no-direct-files'},{headers:{'Cache-Control':'private, no-store'}})
  const result=await searchVkBooks(q,page,kind,'direct')
  return NextResponse.json({...result,vkStatus:result.partial?'partial':'connected'},{headers:{'Cache-Control':'private, no-store'}})
 }
 if(source==='vk'){
  const [published,publicBoard]=await Promise.all([searchPublishedCatalog(q,page),searchPublicVk(q,page)])
  if(publicBoard.vkStatus==='public-web')return NextResponse.json(publicBoard,{headers:{'Cache-Control':'public, max-age=60, s-maxage=300'}})
  if(published.vkStatus==='published')return NextResponse.json(published,{headers:{'Cache-Control':'public, max-age=60, s-maxage=300, stale-while-revalidate=600'}})
  const group=process.env.VK_BOOKS_PUBLIC_GROUP_ID?.trim()||''
  const token=process.env.VK_BOOKS_ACCESS_TOKEN?.trim()||''
  if(!/^[1-9]\d{0,14}$/.test(group)||!token)return NextResponse.json({...published,publicHttp:publicBoard.publicHttp,diagnostic:publicBoard.diagnostic},{headers:{'Cache-Control':'private, no-store'}})
  const result=await searchVkBooks(q,page,kind,view)
  return NextResponse.json({...result,vkStatus:result.partial?'partial':'connected'},{headers:{'Cache-Control':'private, no-store'}})
 }
 if(['bnr','public','references'].includes(source)){
  try{
   const result=source==='references'?await searchReferences(q,page,kind):view==='catalogue'?source==='bnr'?{books:[],nextPage:null,partial:false}:await searchReferences(q,page,kind):await searchBooks(q,page,kind,source==='bnr'?'bnr':'public')
   return NextResponse.json(result,{headers:{'Cache-Control':result.partial?'private, no-store':'public, max-age=60, s-maxage=300, stale-while-revalidate=600'}})
  }catch{return NextResponse.json({error:'Catalogue indisponible'},{status:502})}
 }
 const [base,vk]=await Promise.allSettled([view==='catalogue'?searchReferences(q,page,kind):searchBooks(q,page,kind),searchVkBooks(q,page,kind,view)])
 if(base.status==='rejected'&&(vk.status==='rejected'||!vk.value.books.length))return NextResponse.json({error:'Catalogues indisponibles'},{status:502})
 const a=base.status==='fulfilled'?base.value:null
 const b=vk.status==='fulfilled'?vk.value:null
 return NextResponse.json({books:[...(b?.books||[]),...(a?.books||[])],nextPage:page<100&&(a?.nextPage||b?.nextPage)?page+1:null,partial:!a||!b||a.partial||b.partial})
}
