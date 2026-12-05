import {NextRequest,NextResponse} from 'next/server'
import {searchMedia} from '../../../lib/federated'
export async function GET(req:NextRequest){const kind=req.nextUrl.searchParams.get('kind')==='video'?'video':'image';try{return NextResponse.json(await searchMedia('nature',kind,null,true))}catch{return NextResponse.json({error:'Sources momentanément indisponibles'},{status:502})}}