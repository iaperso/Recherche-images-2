import {NextRequest,NextResponse} from 'next/server'
import {searchMedia} from '../../../lib/federated'
export async function GET(req:NextRequest){const q=(req.nextUrl.searchParams.get('q')||'').trim().slice(0,180);if(!q)return NextResponse.json({error:'Recherche vide'},{status:400});try{return NextResponse.json(await searchMedia(q,'image',req.nextUrl.searchParams.get('cursor')))}catch{return NextResponse.json({error:'Sources momentanément indisponibles'},{status:502})}}
