import {NextRequest,NextResponse} from 'next/server'
import {accountMedia} from '../../../lib/federated'
export async function GET(req:NextRequest){try{return NextResponse.json(await accountMedia((req.nextUrl.searchParams.get('q')||'').split(',').map(s=>s.trim().replace(/^@/,'')),req.nextUrl.searchParams.get('cursor')))}catch{return NextResponse.json({error:'Flux indisponible'},{status:502})}}