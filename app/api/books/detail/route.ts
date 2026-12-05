import {NextResponse} from 'next/server'
export async function GET(){return NextResponse.json({error:'Consulter la référence Open Library'},{status:410})}