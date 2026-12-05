import {NextRequest,NextResponse} from 'next/server'
import {searchBooks} from '../../../lib/direct-books'
import {searchReferences} from '../../../lib/book-references'
export const maxDuration=30
export async function GET(req:NextRequest){const q=(req.nextUrl.searchParams.get('q')||'').trim().slice(0,180);const page=Math.max(1,Math.min(100,Math.floor(Number(req.nextUrl.searchParams.get('page'))||1)));const kind=req.nextUrl.searchParams.get('kind')||'bd';try{return NextResponse.json(await (req.nextUrl.searchParams.get('view')==='catalogue'?searchReferences(q,page,kind):searchBooks(q,page,kind)))}catch{return NextResponse.json({error:'Catalogues indisponibles'},{status:502})}}
