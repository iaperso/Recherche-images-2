import {NextRequest,NextResponse} from 'next/server'
import {getVkBookFiles} from '../../../../lib/vk-books'
export const maxDuration=25
export async function GET(req:NextRequest){
 const key=req.nextUrl.searchParams.get('key')||''
 if(!/^vk:[1-9]\d{0,14}:[1-9]\d{0,14}$/.test(key))return NextResponse.json({error:'Référence invalide'},{status:400})
 return NextResponse.json(await getVkBookFiles(key),{headers:{'Cache-Control':'private, no-store'}})
}
