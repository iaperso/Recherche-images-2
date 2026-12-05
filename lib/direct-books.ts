type Obj=Record<string,any>
type Book={key:string;title:string;authors:string[];cover:string|null;source:string;rights:string;kind:'bd'|'livre';genres?:string[];files:{format:'PDF'|'EPUB';url:string}[]}
async function json(url:string){const r=await fetch(url,{headers:{Accept:'application/json','User-Agent':'VisualSearch2/1.0 (public catalog reader)'},signal:AbortSignal.timeout(6500),next:{revalidate:1800}});if(!r.ok)throw Error('Catalogue unavailable');return r.json()}
function list(v:any):string[]{return(Array.isArray(v)?v:[v]).filter(x=>typeof x==='string')}
function license(v:any){return list(v).find(s=>/^https?:\/\/creativecommons\.org\/(?:publicdomain\/(?:mark|zero)\/1\.0|licenses\/(?:by|by-sa|by-nc|by-nc-sa|by-nd|by-nc-nd)\/[1-4]\.0)\/?$/i.test(s))||null}
function safeGutenberg(v:any){try{const u=new URL(String(v));return u.protocol==='https:'&&['www.gutenberg.org','gutenberg.org'].includes(u.hostname)&&!u.username&&!u.password?u.href:null}catch{return null}}
function bd(v:any){return /\b(comics?|comic strips?|graphic novels?|bandes? dessinées?|albums? illustrés?)\b/i.test(list(v).join(' '))}
async function gutenberg(q:string,page:number,kind:string):Promise<{books:Book[];more:boolean}>{
 const u=new URL('https://gutendex.com/books/');u.searchParams.set('copyright','false');u.searchParams.set('languages','fr');u.searchParams.set('page',String(page));if(q)u.searchParams.set('search',q);if(kind==='bd')u.searchParams.set('topic','comics');
 const d=await json(u.href);if(!Array.isArray(d.results))throw Error('Invalid catalog');
 const books:Book[]=d.results.flatMap((x:Obj)=>{if(x.copyright!==false||!Array.isArray(x.authors)||!x.authors.length||x.authors.some((a:Obj)=>!Number.isInteger(a.death_year)||a.death_year>1955))return[];const isBd=bd([...list(x.subjects),...list(x.bookshelves)]);if(kind==='bd'&&!isBd||kind==='livre'&&isBd)return[];const epub=safeGutenberg(x.formats?.['application/epub+zip']);const pdf=safeGutenberg(x.formats?.['application/pdf']);const files:Book['files']=[];if(pdf)files.push({format:'PDF',url:pdf});if(epub)files.push({format:'EPUB',url:epub});if(!files.length)return[];return[{key:'pg:'+x.id,title:String(x.title||''),authors:x.authors.map((a:Obj)=>String(a.name||'')),cover:safeGutenberg(x.formats?.['image/jpeg']),source:'Project Gutenberg',rights:'Domaine public selon le catalogue ; durée de protection locale à vérifier',kind:isBd?'bd':'livre',genres:[...list(x.subjects),...list(x.bookshelves)].slice(0,20),files}]});return{books,more:!!d.next}
}
async function comics(q:string,page:number):Promise<{books:Book[];more:boolean}>{
 const words=q.normalize('NFKC').match(/[\p{L}\p{N}]+/gu)?.slice(0,8)||[];
 const u=new URL('https://archive.org/advancedsearch.php');
 u.searchParams.set('q','mediatype:texts AND collection:comicbooks AND (licenseurl:*creativecommons.org* OR licenseurl:*publicdomain*) AND -access-restricted-item:true'+(words.length?' AND ('+words.map(w=>'"'+w+'"').join(' AND ')+')':''));
 u.searchParams.set('rows','16');u.searchParams.set('page',String(page));u.searchParams.set('output','json');u.searchParams.append('fl[]','identifier');u.searchParams.append('sort[]','downloads desc');
 const d=await json(u.href);if(!Array.isArray(d.response?.docs))throw Error('Invalid archive catalog');
 const results=await Promise.allSettled(d.response.docs.map(async(x:Obj):Promise<Book|null>=>{
 const id=String(x.identifier||'');if(!/^[a-zA-Z0-9._-]{1,150}$/.test(id))return null;
 const key=encodeURIComponent(id);const detail=await json('https://archive.org/metadata/'+key);const m=detail.metadata||{};const rights=license(m.licenseurl);if(!rights||m['access-restricted-item']===true||String(m['access-restricted-item']).toLowerCase()==='true'||m['is_dark']||detail.is_dark||!Array.isArray(detail.files))return null;
 const files:Book['files']=[];for(const format of ['PDF','EPUB'] as const){const f=detail.files.find((f:Obj)=>typeof f.name==='string'&&f.name.toLowerCase().endsWith('.'+format.toLowerCase())&&!f.private&&!f.restricted&&!/encrypted|\bdrm\b/i.test(f.name+' '+f.format)&&Number(f.size)>0);if(f)files.push({format,url:'https://archive.org/download/'+key+'/'+f.name.split('/').map(encodeURIComponent).join('/')})}
 if(!files.length)return null;return{key:'ia:'+id,title:list(m.title)[0]||id,authors:list(m.creator),cover:'https://archive.org/services/img/'+key,source:'Internet Archive',rights,kind:'bd',genres:list(m.subject).slice(0,20),files}
 }));
 return{books:results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]),more:page*16<Number(d.response.numFound||0)}
}


function xmlText(s:string){return s.replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&apos;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&rsquo;/g,'’').replace(/&lsquo;/g,'‘').replace(/&ndash;/g,'–').replace(/&mdash;/g,'—').replace(/&nbsp;/g,' ').replace(/&#(x[0-9a-f]+|[0-9]+);/gi,(all,v)=>{const n=v[0].toLowerCase()==='x'?parseInt(v.slice(1),16):Number(v);return n>0&&n<=0x10ffff?String.fromCodePoint(n):all}).replace(/\s+/g,' ').trim()}
function dc(s:string,name:string){return [...s.matchAll(new RegExp('<dc:'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)</dc:'+name+'>','gi'))].map(m=>xmlText(m[1]))}
async function gallica(q:string,page:number,kind:string):Promise<{books:Book[];more:boolean}>{
 const words=q.normalize('NFKC').match(/[\p{L}\p{N}]+/gu)?.slice(0,8).join(' ')||'';
 const u=new URL('https://gallica.bnf.fr/SRU');u.searchParams.set('operation','searchRetrieve');u.searchParams.set('version','1.2');u.searchParams.set('maximumRecords','20');u.searchParams.set('startRecord',String((page-1)*20+1));
 const clause=kind==='bd'?'(dc.subject all "bandes dessinées" or dc.subject all "histoires en images")':'dc.type all "monographie"';
 u.searchParams.set('query',clause+' and dc.rights all "public domain"'+(words?' and gallica all "'+words+'"':kind==='livre'?' and dc.formatspecific all "epub"':''));
 const r=await fetch(u.href,{headers:{Accept:'application/xml'},signal:AbortSignal.timeout(7000),next:{revalidate:1800}});if(!r.ok)throw Error('Gallica unavailable');const xml=await r.text();
 const total=Number(xml.match(/<(?:\w+:)?numberOfRecords[^>]*>(\d+)</i)?.[1]||0);
 const records=[...xml.matchAll(/<(?:\w+:)?recordData\b[^>]*>([\s\S]*?)<\/(?:\w+:)?recordData>/gi)];
 const books:Book[]=records.flatMap(m=>{const s=m[1];const rights=dc(s,'rights');if(!rights.some(x=>/^(?:public domain|domaine public)$/i.test(x)))return[];const id=dc(s,'identifier').map(x=>x.match(/^https?:\/\/gallica\.bnf\.fr\/ark:\/12148\/([a-z0-9]+)$/i)?.[1]).find(Boolean);const title=dc(s,'title')[0];if(!id||!title)return[];const base='https://gallica.bnf.fr/ark:/12148/'+id;const formats=dc(s,'format').join(' ');const files:Book['files']=[{format:'PDF',url:base+'.pdf'}];if(/epub/i.test(formats)||kind==='livre')files.push({format:'EPUB',url:base+'.epub'});return[{key:'bnf:'+id,title,authors:dc(s,'creator'),cover:'https://gallica.bnf.fr/ark:/12148/'+id+'/f1.thumbnail',source:'Gallica / Bibliothèque nationale de France',rights:'Domaine public selon Gallica · Source gallica.bnf.fr / BnF · réutilisation selon les conditions de la BnF',kind:kind==='bd'?'bd':'livre',genres:dc(s,'subject').slice(0,20),files}]});return{books,more:page*20<total}
}


function attr(tag:string,name:string){return xmlText(tag.match(new RegExp('(?:^|\\s)'+name+'=["\']([^"\']*)["\']','i'))?.[1]||'')}
function element(s:string,name:string){return xmlText(s.match(new RegExp('<(?:\\w+:)?'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?'+name+'>','i'))?.[1]||'')}
function norm(s:string){return s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()}
async function bnr(q:string,page:number,kind:string):Promise<{books:Book[];more:boolean}>{
 const base='https://ebooks-bnr.com';const url=new URL(kind==='bd'?'/category/bande-dessinee/':'/',base);if(page>1&&kind==='bd')url.pathname+='page/'+page+'/';if(q)url.searchParams.set('s',q);if(page>1&&kind!=='bd')url.searchParams.set('paged',String(page));
 const r=await fetch(url.href,{headers:{Accept:'text/html'},signal:AbortSignal.timeout(7000),next:{revalidate:1800}});if(!r.ok)throw Error('BNR unavailable');const html=await r.text();
 const blocks=[...html.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)];
 const books:Book[]=blocks.flatMap((m,i)=>{const s=m[1];const title=xmlText(s.match(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i)?.[1]||'');if(!title)return[];const isBd=/bande-dessinee|bande dessinée/i.test(s);if(kind==='bd'&&!isBd||kind==='livre'&&isBd)return[];
 const files:Book['files']=[];for(const match of s.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){try{const u=new URL(xmlText(match[1]),base);if(u.origin!==base)continue;const path=decodeURIComponent(u.pathname+' '+u.search);const label=xmlText(match[2]);const format=/\.epub(?:$|[&?#])/i.test(path)?'EPUB':/\.pdf(?:$|[&?#])/i.test(path)?'PDF':null;if(!format||!/^epub$|^pdf$/i.test(label)||files.some(f=>f.format===format))continue;files.push({format,url:u.href})}catch{}}
 if(!files.length)return[];const cover=s.match(/<img\b[^>]*src=["']([^"']+)["']/i)?.[1];let image:string|null=null;try{const u=new URL(cover||'',base);if(u.origin===base&&cover)image=u.href}catch{}
 const parts=title.match(/^(.+?)\s+[–—]\s+(.+)$/);return[{key:'bnr:'+files[0].url,title:parts?parts[2]:title,authors:parts?[parts[1]]:[],cover:image,source:'Bibliothèque numérique romande',rights:'Téléchargement libre pour usage non commercial selon la BNR',kind:isBd?'bd':'livre',files}]
 });return{books,more:blocks.length>0&&/next page-numbers|nav-next|rel=["']next/i.test(html)}
}

async function directFile(file:Book['files'][number]):Promise<boolean>{
 try{
 let url=new URL(file.url);
 for(let i=0;i<4;i++){
 if(url.protocol!=='https:'||url.username||url.password||!(/^(?:[a-z0-9-]+\.)*archive\.org$/i.test(url.hostname)||['www.gutenberg.org','gutenberg.org','gallica.bnf.fr','ebooks-bnr.com','www.ebooks-bnr.com'].includes(url.hostname)))return false;
 const r=await fetch(url.href,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(3500),next:{revalidate:1800}});
 if(r.status>=300&&r.status<400){const location=r.headers.get('location');if(!location)return false;url=new URL(location,url);continue}
 if(!r.ok)return false;
 const mime=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
 return file.format==='PDF'?mime==='application/pdf':mime==='application/epub+zip';
 }return false;
 }catch{return false}
}
async function verified(books:Book[]):Promise<Book[]>{
 const results=await Promise.all(books.map(async b=>{const checks=await Promise.all(b.files.map(directFile));return {...b,files:b.files.filter((_,i)=>checks[i])}}));
 return results.filter(b=>b.files.length>0)
}

export async function searchBooks(q:string,page:number,kind:string,source='all'){const jobs:Promise<{books:Book[];more:boolean}>[]=[];if(source==='bnr'||source==='all')jobs.push(bnr(q,page,kind));if(source!=='bnr'){jobs.push(gutenberg(q,page,kind),gallica(q,page,kind==='all'?'bd':kind));if(kind!=='livre')jobs.push(comics(q,page))}const res=await Promise.allSettled(jobs);if(!res.some(r=>r.status==='fulfilled'))throw Error('Catalogues indisponibles');const good=res.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);return{books:await verified(good.flatMap(x=>x.books)),nextPage:good.some(x=>x.more)&&page<100?page+1:null,partial:res.some(x=>x.status==='rejected')}}
