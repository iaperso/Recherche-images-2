// Bibliographic metadata only, restored from the historical catalog.
const historical=[
  {
    "title": "GUERRES & DRAGONS",
    "genres": [
      "Aventure"
    ],
    "status": "Série en cours",
    "volumes": 3
  },
  {
    "title": "LE CHOUCAS",
    "genres": [
      "Polar"
    ],
    "status": "Série finie",
    "volumes": 6
  },
  {
    "title": "YIN YANG",
    "genres": [
      "Aventure"
    ],
    "status": "Série finie",
    "volumes": 7
  },
  {
    "title": "PASCAL BRUTAL",
    "genres": [
      "Humour"
    ],
    "status": "Série en cours",
    "volumes": 4
  },
  {
    "title": "LESTER COCKNEY",
    "genres": [
      "Histoire"
    ],
    "status": "Série finie",
    "volumes": 9
  },
  {
    "title": "VISAGES - CEUX QUE NOUS SOMMES",
    "genres": [
      "Histoire"
    ],
    "status": "Série en cours",
    "volumes": 1
  },
  {
    "title": "TRAINS DE LÉGENDE",
    "genres": [
      "Histoire"
    ],
    "status": "Série en cours",
    "volumes": 3
  },
  {
    "title": "ADOSTARS",
    "genres": [
      "Humour"
    ],
    "status": "Série en cours",
    "volumes": 3
  },
  {
    "title": "FEMMES EN RÉSISTANCE",
    "genres": [
      "Histoire"
    ],
    "status": "Série finie",
    "volumes": 4
  },
  {
    "title": "NARCOS",
    "genres": [
      "Polar",
      "Thriller"
    ],
    "status": "Série finie",
    "volumes": 3
  },
  {
    "title": "NOWAN",
    "genres": [
      "Humour",
      "Jeunesse"
    ],
    "status": "Série en cours",
    "volumes": 2
  },
  {
    "title": "APRÈS-GUERRE",
    "genres": [
      "Histoire"
    ],
    "status": null,
    "volumes": null
  },
  {
    "title": "LES GRANDES GRANDES VACANCES",
    "genres": [
      "Adaptation danime"
    ],
    "status": "Série en cours",
    "volumes": 4
  },
  {
    "title": "LA GRANDE GUERRE DE CHARLIE",
    "genres": [
      "Guerre"
    ],
    "status": "Série finie",
    "volumes": 10
  },
  {
    "title": "LE LINCEUL",
    "genres": [
      "Aventure"
    ],
    "status": "Série finie",
    "volumes": 4
  },
  {
    "title": "GREEN CLASS",
    "genres": [
      "Anticipation",
      "Thriller"
    ],
    "status": "Série en cours",
    "volumes": 3
  },
  {
    "title": "LES BEAUX ÉTÉS",
    "genres": [
      "Chronique sociale",
      "Humour"
    ],
    "status": "Série en cours",
    "volumes": 6
  },
  {
    "title": "SAMURAI",
    "genres": [
      "Aventure",
      "Histoire"
    ],
    "status": "Série en cours",
    "volumes": 18
  },
  {
    "title": "HAPPY BOOKS (adulte)",
    "genres": [
      "Humour"
    ],
    "status": "Série finie",
    "volumes": 5
  },
  {
    "title": "GARULFO",
    "genres": [
      "Aventure",
      "Humour"
    ],
    "status": "Série finie",
    "volumes": 6
  },
  {
    "title": "ARNO",
    "genres": [
      "Histoire"
    ],
    "status": "Série abandonnée",
    "volumes": 6
  },
  {
    "title": "SERPENTERS",
    "genres": [
      "Fantastique"
    ],
    "status": "Série finie",
    "volumes": 2
  },
  {
    "title": "ANTOINE SEVRES",
    "genres": [
      "Aventure"
    ],
    "status": "Série finie",
    "volumes": 2
  },
  {
    "title": "LES PETITES FEMMES (Adulte)",
    "genres": [
      "Érotique"
    ],
    "status": "Série finie",
    "volumes": 6
  },
  {
    "title": "SECTION R",
    "genres": [
      "Aventure"
    ],
    "status": "Série finie",
    "volumes": 8
  }
]
type Reference={key:string;title:string;authors:string[];cover:string|null;source:string;rights:string;kind:'bd'|'livre';files:never[];referenceUrl:string;readUrl?:string;volumes?:number|null;genres?:string[];status?:string|null}
function norm(s:string){return s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/jodorowski\b/g,'jodorowsky')}
export async function searchReferences(query:string,page:number,kind:string){
 const q=norm(query)
 const historicalBooks:Reference[]=page===1&&['bd','all'].includes(kind)&&q?historical.filter(x=>norm(x.title+' '+x.genres.join(' ')).includes(q)).map(x=>({key:'historical:'+x.title,title:x.title,authors:[],cover:null,source:'Ancien catalogue (référence uniquement)',rights:'Notice bibliographique ; aucun fichier numérique vérifié.',kind:'bd',files:[],referenceUrl:'https://openlibrary.org/search?'+new URLSearchParams({q:x.title}),volumes:x.volumes,genres:x.genres,status:x.status})):[]
 try{
  const u=new URL('https://openlibrary.org/search.json')
  const comicQuery=kind==='manga'?'subject:manga':kind==='comics'?'(subject:comics OR subject:"comic books")':'(subject:comics OR subject:manga OR subject:"bandes dessinées" OR subject:"graphic novels")'
  const visual=['bd','manga','comics'].includes(kind)
  const terms=[q? q:visual?comicQuery:'(subject:fiction OR subject:literature)', 'language:fre', ...(q&&visual?[comicQuery]:[])]
  u.searchParams.set('q',terms.join(' '));u.searchParams.set('lang','fr');u.searchParams.set('page',String(page));u.searchParams.set('limit','48');u.searchParams.set('fields','key,title,author_name,cover_i,subject,public_scan_b,ebook_access')
  const res=await fetch(u.href,{headers:{Accept:'application/json','User-Agent':'VisualSearch2 (https://github.com/iaperso/Recherche-images-2)'},signal:AbortSignal.timeout(9000),next:{revalidate:1800}})
  if(!res.ok)throw Error('Open Library unavailable')
  const d=await res.json();if(!Array.isArray(d.docs))throw Error('Invalid catalog')
  const refs:Reference[]=d.docs.flatMap((v:Record<string,any>)=>{
   if(typeof v.title!=='string'||typeof v.key!=='string'||!/^\/works\/OL\d+W$/.test(v.key))return[]
   const subjects=Array.isArray(v.subject)?v.subject.join(' '):''
   const comic=visual||/comics|graphic novels?|bandes dessinées|comic books|manga/i.test(subjects)
   if(kind==='livre'&&comic)return[]
   const url='https://openlibrary.org'+v.key
   const readable=v.public_scan_b===true&&v.ebook_access==='public'
   return[{key:'ol:'+v.key,title:v.title,authors:Array.isArray(v.author_name)?v.author_name.filter((x:unknown)=>typeof x==='string'):[],cover:Number.isInteger(v.cover_i)?'https://covers.openlibrary.org/b/id/'+v.cover_i+'-M.jpg?default=false':null,source:'Open Library',rights:readable?'Lecture publique signalée par Open Library ; disponibilité à confirmer sur la source.':'Notice bibliographique ; aucun fichier direct vérifié.',kind:comic?'bd':'livre',files:[],referenceUrl:url,...(readable?{readUrl:url}:{})}]
  })
  const seen=new Set<string>();return{books:[...refs,...historicalBooks].filter(b=>{const key=norm(b.title)+'|'+norm(b.authors[0]||'');if(seen.has(key))return false;seen.add(key);return true}),nextPage:page*48<Number(d.numFound||0)&&page<100?page+1:null,partial:false}
 }catch{return{books:historicalBooks,nextPage:null,partial:true}}
}
