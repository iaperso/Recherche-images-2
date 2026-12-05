'use client'
import {useEffect,useMemo,useRef,useState} from 'react'
type Book={key:string;title:string;authors:string[];cover:string|null;source:string;rights:string;kind:'bd'|'livre';files:{format:'PDF'|'EPUB'|'CBZ';url:string;label?:string}[];referenceUrl?:string;readUrl?:string;volumes?:number|null;genres?:string[];status?:string|null;titles?:string[]}
type Category='all'|'bd'|'manga'|'comics'|'livre'
function categoryOf(b:Book):Exclude<Category,'all'>{
 if(b.kind==='livre')return 'livre'
 const tags=(b.genres||[]).join(' ')
 if(/\b(manga|mangas|manhwa|manhua)\b/i.test(tags))return 'manga'
 if(/\b(comic|comics|superhero|super-héros)\b/i.test(tags))return 'comics'
 return 'bd'
}
const collator=new Intl.Collator('fr',{numeric:true,sensitivity:'base'})
export default function BooksPanel({query}:{query:string}){
 const[books,setBooks]=useState<Book[]>([]);const[kind,setKind]=useState('bd');const[vkStatus,setVkStatus]=useState('checking');const[error,setError]=useState('');const[loading,setLoading]=useState(false);const[next,setNext]=useState(false);const[partial,setPartial]=useState(false);const[selected,setSelected]=useState<Book|null>(null);const[paused,setPaused]=useState(false)
 const[category,setCategory]=useState<Category>('all')
 const[sort,setSort]=useState('recent')
 const[density,setDensity]=useState('large')
 const visible=useMemo(()=>{
  const items=books.filter(b=>category==='all'||categoryOf(b)===category)
  if(sort==='title')items.sort((a,b)=>collator.compare(a.title,b.title))
  if(sort==='author')items.sort((a,b)=>collator.compare(a.authors[0]||'\uffff',b.authors[0]||'\uffff')||collator.compare(a.title,b.title))
  return items
 },[books,category,sort])
 const[onlyFiles,setOnlyFiles]=useState(false);const[sort,setSort]=useState('relevance');
 const visible=useMemo(()=>{const items=onlyFiles?books.filter(b=>b.files.length):books.slice();if(sort==='title')items.sort((a,b)=>a.title.localeCompare(b.title,'fr',{numeric:true,sensitivity:'base'}));if(sort==='author')items.sort((a,b)=>(a.authors[0]||'\uffff').localeCompare(b.authors[0]||'\uffff','fr')||a.title.localeCompare(b.title,'fr',{numeric:true}));return items},[books,onlyFiles,sort]);
 type Lane='bnr'|'public'|'vk'|'references'
 const dialog=useRef<HTMLDialogElement|null>(null);const sentinel=useRef<HTMLDivElement|null>(null);const inFlight=useRef(false);const seq=useRef(0);const controller=useRef<AbortController|null>(null)
 const pages=useRef(new Map<Lane,number>());const failures=useRef(new Map<Lane,number>());const partials=useRef(new Map<Lane,boolean>());const emptyRounds=useRef(0)
 async function load(retry=false){
  if(inFlight.current)return
  const queue=[...(retry?failures.current:pages.current).entries()]
  if(!queue.length)return
  inFlight.current=true;const c=new AbortController();controller.current=c;const id=seq.current
  setLoading(true);setError('');let received=0
  await Promise.all(queue.map(async([source,page])=>{
   try{
    const r=await fetch('/api/books?'+new URLSearchParams({q:query.trim(),kind:kind==='vk'?'bd':kind,view:source==='references'?'catalogue':'direct',source,page:String(page)}),{signal:c.signal})
    const d=await r.json();if(!r.ok)throw Error(d.error||'Catalogue indisponible')
    if(c.signal.aborted||seq.current!==id)return
    if(source==='vk')setVkStatus(d.vkStatus||'partial')
    const items:Book[]=(Array.isArray(d.books)?d.books:[]).filter((b:Book)=>b.files?.length||source==='references'&&b.referenceUrl)
    received+=items.length
    setBooks(prev=>[...new Map([...prev,...items].map(b=>[b.key,b])).values()])
    failures.current.delete(source);partials.current.set(source,!!d.partial)
    if(typeof d.nextPage==='number'&&d.nextPage>page&&d.nextPage<=100)pages.current.set(source,d.nextPage);else pages.current.delete(source)
   }catch{if(!c.signal.aborted&&seq.current===id){failures.current.set(source,page);pages.current.delete(source)}}
  }))
  if(c.signal.aborted||seq.current!==id)return
  inFlight.current=false;setLoading(false);setNext(pages.current.size>0)
  setPartial([...partials.current.values()].some(Boolean)||failures.current.size>0)
  setError(failures.current.size?'Une source est momentanément indisponible.':'')
  emptyRounds.current=received?0:emptyRounds.current+1
  setPaused(emptyRounds.current>=3)
 }
 useEffect(()=>{
  setSelected(null);setVkStatus('checking');seq.current++;controller.current?.abort();inFlight.current=false;setBooks([]);setNext(false);setPartial(false);setError('');setPaused(false);setLoading(true)
  pages.current=new Map<Lane,number>(kind==='vk'?[['vk',1]]:['manga','comics'].includes(kind)?[['references',1]]:[['bnr',1],['public',1],['references',1]])
  failures.current.clear();partials.current.clear();emptyRounds.current=0
  const t=setTimeout(()=>void load(),300)
  return()=>{clearTimeout(t);seq.current++;controller.current?.abort();inFlight.current=false}
 },[query,kind])
 useEffect(()=>{
  const el=sentinel.current;if(!el||!next||loading||selected||paused)return
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&!inFlight.current)void load()},{rootMargin:'650px 0px'})
  observer.observe(el);return()=>observer.disconnect()
 },[next,loading,selected,query,kind,paused])
 useEffect(()=>{const el=dialog.current;if(selected&&el&&!el.open)el.showModal();else if(!selected&&el?.open)el.close()},[selected]);
 return <section className="booksWrap">
 <div className="bookLibraryHeader">
  <div className="bookLibraryEyebrow"><span className="bookLibraryMark"/> BOOK <span className="bookLibraryDivider"/> BIBLIOTHÈQUE</div>
  <div className="bookLibraryTitle"><div><h1>À lire</h1><p>{kind==='vk'?'Catalogue VK':'Catalogues de lecture libre'} · {query.trim()?'Recherche : '+query.trim():'Explorer les albums'}</p></div><span className="bookLibraryCount">{books.length}<small>documents</small></span></div>
  <div className="bookSourceSwitch" role="group" aria-label="Source des livres">{[{id:'vk',label:'VK'},{id:'bd',label:'BD libres'},{id:'all',label:'Tous les livres'}].map(item=><button type="button" key={item.id} aria-pressed={kind===item.id} onClick={()=>{setCategory('all');setKind(item.id)}}>{item.label}</button>)}</div>
 </div>
 <div className="bookLibraryToolbar">
 <div className="bookCategoryChips" role="group" aria-label="Catégorie">{([['all','Tout'],['bd','BD'],['manga','Mangas'],['comics','Comics'],['livre','Livres']] as [Category,string][]).filter(([id])=>id!=='livre'||kind==='all').map(([id,label])=><button key={id} type="button" aria-pressed={category===id} onClick={()=>setCategory(id)}>{label}</button>)}</div>
 <div className="bookViewControls"><label><span>Trier</span><select aria-label="Tri des albums" value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">Ordre des résultats</option><option value="title">Titre / tome A–Z</option><option value="author">Auteur A–Z</option></select></label><div className="bookDensity" role="group" aria-label="Taille des couvertures"><button type="button" aria-label="Grandes couvertures" aria-pressed={density==='large'} onClick={()=>setDensity('large')}><svg viewBox="0 0 20 20" fill="none" stroke="currentColor"><rect x="2" y="2" width="7" height="7" rx="1"/><rect x="11" y="2" width="7" height="7" rx="1"/><rect x="2" y="11" width="7" height="7" rx="1"/><rect x="11" y="11" width="7" height="7" rx="1"/></svg></button><button type="button" aria-label="Galerie compacte" aria-pressed={density==='compact'} onClick={()=>setDensity('compact')}><svg viewBox="0 0 20 20" fill="currentColor">{Array.from({length:9},(_,i)=><rect key={i} x={2+i%3*6} y={2+Math.floor(i/3)*6} width="4" height="4" rx=".7"/>)}</svg></button></div></div>
 </div>
 <div className="bookResultLine" aria-live="polite">{loading?'Recherche en cours…':visible.length+' résultat'+(visible.length===1?'':'s')}{category!=='all'&&' · parmi les documents chargés'}</div>
 {partial&&<p className="booksNotice">Certains catalogues sont temporairement indisponibles.</p>}
 {error&&<p className="error">{error} <button className="booksMore" onClick={()=>void load(true)}>Réessayer</button></p>}
 <div className={"bookGrid coverGrid bookLibraryGrid "+density}>{visible.map(b=><article className="bookTile" key={b.key}><button type="button" className="bookCoverButton" onClick={()=>{if(b.files.length===1){window.open(b.files[0].url,'_blank','noopener,noreferrer')}else setSelected(b)}} aria-label={b.title+(b.authors.length?' — '+b.authors.join(', '):'')}>
 <Cover book={b}/>
 
 <div className="bookFormats" aria-hidden="true">{!b.files.length&&<span className="referenceTag">{b.readUrl?'LIRE':'NOTICE'}</span>}{[...new Set(b.files.map(f=>f.format))].map(format=><span key={format}>{format}</span>)}</div>
 </button><div className="bookLibraryCaption"><strong title={b.title}>{b.title}</strong><span>{b.authors.join(', ')||b.source}</span></div></article>)}</div>
 {(next||loading)&&<div ref={sentinel} className={'booksSentinel'+(loading?' loading':'')} role="status" aria-live="polite">{loading&&<><span/><small>Chargement…</small></>}{!loading&&next&&paused&&<button className="booksMore" onClick={()=>{emptyRounds.current=0;setPaused(false);void load()}}>Plus de résultats</button>}</div>}{loading&&!books.length&&<div className={"bookGrid coverGrid bookLibraryGrid "+density} aria-hidden="true">{Array.from({length:6},(_,i)=><div className="bookSkeleton" key={i}><div/><span/><span/></div>)}</div>}{!loading&&!error&&!visible.length&&!next&&<div className="bookLibraryEmpty"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M24 12C18 8 10 8 5 10v27c6-2 13-1 19 3 6-4 13-5 19-3V10c-5-2-13-2-19 2Zm0 0v28"/></svg><h2>{kind==='vk'&&vkStatus==='no-direct-files'?'Catalogue VK non connecté':'Aucun album trouvé'}</h2><p>{kind==='vk'&&vkStatus==='no-direct-files'?'Aucun fichier direct disponible actuellement. Tu peux explorer les autres catalogues sans quitter BOOK.':'Essaie une autre recherche ou une autre catégorie.'}</p>{kind==='vk'&&<button type="button" onClick={()=>{setCategory('all');setKind('bd')}}>Explorer les BD libres</button>}{category!=='all'&&<button type="button" onClick={()=>setCategory('all')}>Toutes les catégories</button>}</div>}
 <dialog ref={dialog} className="bookDialog" onClose={()=>setSelected(null)} onClick={e=>{if(e.target===e.currentTarget)setSelected(null)}} aria-labelledby="bookDialogTitle">
 {selected&&<div className="bookDialogContent"><button className="bookDialogClose" type="button" aria-label="Fermer" onClick={()=>setSelected(null)}>×</button><div className="bookDialogCover"><Cover book={selected}/></div><h2 id="bookDialogTitle">{selected.title}</h2>{selected.authors.length>0&&<p>{selected.authors.join(', ')}</p>}{selected.volumes!=null&&<p>{selected.volumes} {(selected.key.startsWith('vkomic:')||selected.key.startsWith('local-vkomic:'))?'documents indexés':selected.source==='Catalogue VK public'?'fichiers disponibles':'tomes dans l’ancien catalogue'}</p>}{selected.genres?.length? <p>{selected.genres.join(" · ")}</p>:null}<div className="bookActions">{!selected.files.length&&<p>Notice bibliographique — aucun fichier direct disponible.</p>}{!selected.files.length&&selected.referenceUrl&&<a className="fileAction" href={selected.readUrl||selected.referenceUrl} target="_blank" rel="noopener noreferrer">{selected.readUrl?'Lire sur la source':'Voir la notice'} ↗</a>}{selected.files.map(f=><a className="fileAction" key={f.url} href={f.url} target="_blank" rel="noopener noreferrer">{f.label?`${f.label} (${f.format})`:`Ouvrir ${f.format}`} ↗</a>)}</div><details><summary>Source et droits</summary><p>{selected.source}</p><p>{selected.rights}</p></details></div>}
 </dialog>
 </section>
}
// Enrich only visible reference cards, using the existing bibliographic endpoint.
// A single queue avoids bursts to Open Library; no new persistent storage.
const coverCache=new Map<string,Promise<string|null>>()
let coverQueue=Promise.resolve()
let coverPending=0
function lookupCover(title:string):Promise<string|null>{
 const key=title.trim().toLowerCase()
 const cached=coverCache.get(key);if(cached)return cached
 if(coverPending>=12)return Promise.resolve(null)
 coverPending++
 const job=coverQueue.then(async()=>{
  try{
   const r=await fetch('/api/books/meta?'+new URLSearchParams({title}),{signal:AbortSignal.timeout(7000)})
   if(!r.ok)return null
   const d=await r.json();const url=d.meta?.coverUrl
   return typeof url==='string'&&/^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-[MLS]\.jpg(?:\?default=false)?$/.test(url)?url:null
  }catch{return null}
  finally{coverPending--;await new Promise<void>(resolve=>setTimeout(resolve,1000))}
 })
 coverQueue=job.then(()=>{},()=>{})
 if(coverCache.size>=128){const oldest=coverCache.keys().next().value;if(oldest)coverCache.delete(oldest)}
 coverCache.set(key,job)
 return job
}
function Cover({book}:{book:Book}){
 const[failed,setFailed]=useState(false);const[extra,setExtra]=useState<string|null>(null);const placeholder=useRef<HTMLDivElement|null>(null)
 useEffect(()=>{setFailed(false);setExtra(null)},[book.key,book.cover])
 useEffect(()=>{
  if(book.cover&&!failed||extra||!book.key.startsWith('historical:')&&!book.key.startsWith('vk:')&&!book.key.startsWith('vkomic:')&&!book.key.startsWith('vk-web:'))return
  const el=placeholder.current;if(!el)return;let active=true
  const io=new IntersectionObserver(entries=>{
   if(!entries.some(e=>e.isIntersecting))return
   io.disconnect();void lookupCover(book.title).then(url=>{if(active&&url){setExtra(url);setFailed(false)}})
  })
  io.observe(el);return()=>{active=false;io.disconnect()}
 },[book.key,book.title,book.cover,failed,extra])
 const url=extra||book.cover
 return <>{url&&!failed?<img className="bookCoverImage" src={url} alt="" loading="lazy" decoding="async" onError={()=>setFailed(true)}/>:<div ref={placeholder} className="bookCoverFallback" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M24 12C18 8 10 8 5 10v27c6-2 13-1 19 3 6-4 13-5 19-3V10c-5-2-13-2-19 2Zm0 0v28"/></svg><span>{book.kind==='bd'?'BD':'LIVRE'}</span></div>}</>
} <div className="libraryHeader"><div className="libraryEyebrow">VISUAL SEARCH / BOOK</div><h1>Bibliothèque</h1><p>Explore les albums par leurs couvertures.</p></div>
 <div className="libraryTabs" aria-label="Catégories">{[['bd','BD'],['manga','Mangas'],['comics','Comics'],['livre','Livres'],['all','Tout'],['vk','BD VK']].map(([value,label])=><button type="button" key={value} aria-pressed={kind===value} className={kind===value?'active':''} onClick={()=>setKind(value)}>{label}</button>)}</div>
 <div className="libraryToolbar"><span role="status">{visible.length} {visible.length===1?'résultat':'résultats'}{next?' · chargement progressif':''}</span><div className="libraryControls"><label className="librarySwitch"><input type="checkbox" checked={onlyFiles} onChange={e=>setOnlyFiles(e.target.checked)}/> Fichiers seuls</label><select aria-label="Trier les albums chargés" value={sort} onChange={e=>setSort(e.target.value)}><option value="relevance">Pertinence</option><option value="title">Titre / tome (A–Z)</option><option value="author">Auteur (A–Z)</option></select></div></div>
 {kind==='vk'&&vkStatus==='no-direct-files'&&<div className="libraryEmpty"><strong>Les fichiers VK ne sont pas encore disponibles.</strong><p>La galerie ne contient aucun lien fictif. Explore le catalogue BD en attendant.</p><button className="booksMore" onClick={()=>setKind('bd')}>Explorer les BD</button></div>}
 {partial&&<p className="booksNotice">Certains catalogues sont temporairement indisponibles.</p>}
 {error&&<p className="error">{error} <button className="booksMore" onClick={()=>void load(true)}>Réessayer</button></p>}
 <div className={"bookGrid coverGrid bookLibraryGrid "+density}>{visible.map(b=><article className="bookTile" key={b.key}><button type="button" className="bookCoverButton" onClick={()=>{if(b.files.length===1){window.open(b.files[0].url,'_blank','noopener,noreferrer')}else setSelected(b)}} aria-label={b.title+(b.authors.length?' — '+b.authors.join(', '):'')}>
 <Cover book={b}/>
 
 <div className="bookFormats" aria-hidden="true">{[...new Set(b.files.map(f=>f.format))].map(format=><span key={format}>{format}</span>)}</div>
 </button><div className="bookLibraryCaption"><strong title={b.title}>{b.title}</strong><span>{b.authors.join(', ')||b.source}</span></div></article>)}</div>
 {(next||loading)&&<div ref={sentinel} className={'booksSentinel'+(loading?' loading':'')} role="status" aria-live="polite">{loading&&<><span/><small>Chargement…</small></>}{!loading&&next&&paused&&<button className="booksMore" onClick={()=>{emptyRounds.current=0;setPaused(false);void load()}}>Plus de résultats</button>}</div>}{loading&&!books.length&&<div className={"bookGrid coverGrid bookLibraryGrid "+density} aria-hidden="true">{Array.from({length:6},(_,i)=><div className="bookSkeleton" key={i}><div/><span/><span/></div>)}</div>}{!loading&&!error&&!visible.length&&!next&&<div className="bookLibraryEmpty"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M24 12C18 8 10 8 5 10v27c6-2 13-1 19 3 6-4 13-5 19-3V10c-5-2-13-2-19 2Zm0 0v28"/></svg><h2>{kind==='vk'&&vkStatus==='no-direct-files'?'Catalogue VK non connecté':'Aucun album trouvé'}</h2><p>{kind==='vk'&&vkStatus==='no-direct-files'?'Aucun fichier direct disponible actuellement. Tu peux explorer les autres catalogues sans quitter BOOK.':'Essaie une autre recherche ou une autre catégorie.'}</p>{kind==='vk'&&<button type="button" onClick={()=>{setCategory('all');setKind('bd')}}>Explorer les BD libres</button>}{category!=='all'&&<button type="button" onClick={()=>setCategory('all')}>Toutes les catégories</button>}</div>}
 <dialog ref={dialog} className="bookDialog" onClose={()=>setSelected(null)} onClick={e=>{if(e.target===e.currentTarget)setSelected(null)}} aria-labelledby="bookDialogTitle">
 {selected&&<div className="bookDialogContent"><button className="bookDialogClose" type="button" aria-label="Fermer" onClick={()=>setSelected(null)}>×</button><div className="bookDialogCover"><Cover book={selected}/></div><h2 id="bookDialogTitle">{selected.title}</h2>{selected.authors.length>0&&<p>{selected.authors.join(', ')}</p>}{selected.volumes!=null&&<p>{selected.volumes} {(selected.key.startsWith('vkomic:')||selected.key.startsWith('local-vkomic:'))?'documents indexés':selected.source==='Catalogue VK public'?'fichiers disponibles':'tomes dans l’ancien catalogue'}</p>}{selected.genres?.length? <p>{selected.genres.join(" · ")}</p>:null}<div className="bookActions">{selected.files.map(f=><a className="fileAction" key={f.url} href={f.url} target="_blank" rel="noopener noreferrer">{f.label?`${f.label} (${f.format})`:`Ouvrir ${f.format}`} ↗</a>)}</div><details><summary>Source et droits</summary><p>{selected.source}</p><p>{selected.rights}</p></details></div>}
 </dialog>
 </section>
}
// Enrich only visible reference cards, using the existing bibliographic endpoint.
// A single queue avoids bursts to Open Library; no new persistent storage.
const coverCache=new Map<string,Promise<string|null>>()
let coverQueue=Promise.resolve()
let coverPending=0
function lookupCover(title:string):Promise<string|null>{
 const key=title.trim().toLowerCase()
 const cached=coverCache.get(key);if(cached)return cached
 if(coverPending>=12)return Promise.resolve(null)
 coverPending++
 const job=coverQueue.then(async()=>{
  try{
   const r=await fetch('/api/books/meta?'+new URLSearchParams({title}),{signal:AbortSignal.timeout(7000)})
   if(!r.ok)return null
   const d=await r.json();const url=d.meta?.coverUrl
   return typeof url==='string'&&/^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-[MLS]\.jpg(?:\?default=false)?$/.test(url)?url:null
  }catch{return null}
  finally{coverPending--;await new Promise<void>(resolve=>setTimeout(resolve,1000))}
 })
 coverQueue=job.then(()=>{},()=>{})
 if(coverCache.size>=128){const oldest=coverCache.keys().next().value;if(oldest)coverCache.delete(oldest)}
 coverCache.set(key,job)
 return job
}
function Cover({book}:{book:Book}){
 const[failed,setFailed]=useState(false);const[extra,setExtra]=useState<string|null>(null);const placeholder=useRef<HTMLDivElement|null>(null)
 useEffect(()=>{setFailed(false);setExtra(null)},[book.key,book.cover])
 useEffect(()=>{
  if(book.cover&&!failed||extra||!book.key.startsWith('historical:')&&!book.key.startsWith('vk:')&&!book.key.startsWith('vkomic:')&&!book.key.startsWith('vk-web:'))return
  const el=placeholder.current;if(!el)return;let active=true
  const io=new IntersectionObserver(entries=>{
   if(!entries.some(e=>e.isIntersecting))return
   io.disconnect();void lookupCover(book.title).then(url=>{if(active&&url){setExtra(url);setFailed(false)}})
  })
  io.observe(el);return()=>{active=false;io.disconnect()}
 },[book.key,book.title,book.cover,failed,extra])
 const url=extra||book.cover
 return <>{url&&!failed?<img className="bookCoverImage" src={url} alt="" loading="lazy" decoding="async" onError={()=>setFailed(true)}/>:<div ref={placeholder} className="bookCoverFallback" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M24 12C18 8 10 8 5 10v27c6-2 13-1 19 3 6-4 13-5 19-3V10c-5-2-13-2-19 2Zm0 0v28"/></svg><span>{book.kind==='bd'?'BD':'LIVRE'}</span></div>}</>
}
