'use client'
import {useEffect,useRef,useState} from 'react'
import {readLocal,saveLocal,parseLocal,findLocal} from '../lib/vkomic-local'
import type {Entry} from '../lib/vkomic-index'
type Book={key:string;title:string;authors:string[];cover:string|null;source:string;rights:string;kind:'bd'|'livre';files:{format:'PDF'|'EPUB'|'CBZ';url:string;label?:string}[];referenceUrl?:string;readUrl?:string;volumes?:number|null;genres?:string[];status?:string|null;titles?:string[]}
export default function BooksPanel({query}:{query:string}){
 const[books,setBooks]=useState<Book[]>([]);const[kind,setKind]=useState('vk');const[vkStatus,setVkStatus]=useState('checking');const[detailState,setDetailState]=useState('');const[error,setError]=useState('');const[loading,setLoading]=useState(false);const[next,setNext]=useState(false);const[partial,setPartial]=useState(false);const[selected,setSelected]=useState<Book|null>(null);const[paused,setPaused]=useState(false)
 const[local,setLocal]=useState<Entry[]>([]);const[localCount,setLocalCount]=useState(32);const[importState,setImportState]=useState('');const[hydrated,setHydrated]=useState(false);const input=useRef<HTMLInputElement|null>(null)
 const localMatches=kind==='vk'?findLocal(local,query):[]
 const displayed:Book[]=kind==='vk'&&local.length?localMatches.slice(0,localCount):books
 useEffect(()=>{let active=true;void readLocal().then(data=>{if(active)setLocal(data)}).catch(()=>{}).finally(()=>{if(active)setHydrated(true)});return()=>{active=false}},[])
 useEffect(()=>{setLocalCount(32);setSelected(null)},[query,kind])
 async function importCatalogue(file:File){try{setImportState('Import en cours…');if(file.size>12_000_000)throw Error('Fichier trop volumineux (12 Mo maximum).');const entries=parseLocal(JSON.parse(await file.text()));await saveLocal(entries);setLocal(entries);setLocalCount(32);setSelected(null);setImportState(entries.length+' séries importées sur cet appareil.')}catch(e){setImportState(e instanceof Error?e.message:'Import impossible.')}}
 type Lane='bnr'|'public'|'vk'|'references'
 const dialog=useRef<HTMLDialogElement|null>(null);const sentinel=useRef<HTMLDivElement|null>(null);const inFlight=useRef(false);const seq=useRef(0);const controller=useRef<AbortController|null>(null)
 const pages=useRef(new Map<Lane,number>());const failures=useRef(new Map<Lane,number>());const partials=useRef(new Map<Lane,boolean>());const emptyRounds=useRef(0)
 async function load(retry=false){
  if(inFlight.current||kind==='vk'&&local.length)return
  const queue=[...(retry?failures.current:pages.current).entries()]
  if(!queue.length)return
  inFlight.current=true;const c=new AbortController();controller.current=c;const id=seq.current
  setLoading(true);setError('');let received=0
  await Promise.all(queue.map(async([source,page])=>{
   try{
    const r=await fetch('/api/books?'+new URLSearchParams({q:query.trim(),kind:kind==='vk'?'bd':kind,view:source==='vk'||source==='references'?'catalogue':'direct',source,page:String(page)}),{signal:c.signal})
    const d=await r.json();if(!r.ok)throw Error(d.error||'Catalogue indisponible')
    if(c.signal.aborted||seq.current!==id)return
    if(source==='vk')setVkStatus(d.vkStatus||'partial')
    const items:Book[]=(Array.isArray(d.books)?d.books:[]).filter((b:Book)=>b.files?.length||b.referenceUrl)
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
  pages.current=new Map<Lane,number>(kind==='vk'?[['vk',1]]:[['bnr',1],['public',1],['references',1]])
  failures.current.clear();partials.current.clear();emptyRounds.current=0
  if(!hydrated||kind==='vk'&&local.length){setLoading(false);return}
  const t=setTimeout(()=>void load(),300)
  return()=>{clearTimeout(t);seq.current++;controller.current?.abort();inFlight.current=false}
 },[query,kind,hydrated,local.length])
 useEffect(()=>{
  const el=sentinel.current;if(!el||!next||loading||selected||paused)return
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&!inFlight.current)void load()},{rootMargin:'650px 0px'})
  observer.observe(el);return()=>observer.disconnect()
 },[next,loading,selected,query,kind,paused])
 useEffect(()=>{
  setDetailState('')
  if(!selected?.key.startsWith('vk:')||selected.files.length)return
  const key=selected.key;const c=new AbortController();setDetailState('Chargement des tomes…')
  void fetch('/api/books/detail?'+new URLSearchParams({key}),{signal:c.signal}).then(async r=>{if(!r.ok)throw Error('Tomes indisponibles');const d=await r.json();if(c.signal.aborted)return;const files=Array.isArray(d.files)?d.files:[];setSelected(prev=>prev?.key===key?{...prev,files,volumes:files.length}:prev);setDetailState(d.partial?'Certains documents sont indisponibles.':files.length?'':'Aucun fichier autorisé et vérifié trouvé.')}).catch(()=>{if(!c.signal.aborted)setDetailState('Tomes momentanément indisponibles.')})
  return()=>c.abort()
 },[selected?.key])
 useEffect(()=>{const el=dialog.current;if(selected&&el&&!el.open)el.showModal();else if(!selected&&el?.open)el.close()},[selected]);
 return <section className="booksWrap">
 <div className="booksHead"><div><strong>BOOK</strong><small>{kind==='vk'?'Catalogue VK · séries et tomes':'Livres et BD · accès disponibles'}</small></div><div className="bookFilters"><select aria-label="Type de publication" value={kind} onChange={e=>setKind(e.target.value)}><option value="vk">BD VK</option><option value="bd">BD</option><option value="livre">Livres</option><option value="all">BD + Livres</option></select></div></div>
 {kind==='vk'&&!local.length&&['published-empty','published-unavailable','not-configured'].includes(vkStatus)&&<p className="booksNotice">{vkStatus==='published-empty'?'Aucune discussion VK récupérée automatiquement ; le catalogue Web Vkomic est vide.':'Le catalogue Web Vkomic est actuellement inaccessible.'} <a href="https://github.com/G-kylexy/vkomic" target="_blank" rel="noopener noreferrer">Source Vkomic ↗</a> · <a href="https://vk.ru/board203785966" target="_blank" rel="noopener noreferrer">Ouvrir les discussions VK ↗</a></p>}
 {kind==='vk'&&<div className="bookActions"><input ref={input} type="file" accept=".json,application/json" hidden onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void importCatalogue(f)}}/><button className="booksMore" onClick={()=>input.current?.click()}>{local.length?'Actualiser le catalogue local':'Importer mon catalogue Vkomic'}</button>{local.length>0&&<button className="booksMore" onClick={()=>void saveLocal([]).then(()=>{setLocal([]);setImportState('Catalogue local supprimé.')}).catch(()=>setImportState('Suppression impossible.'))}>Supprimer l’import</button>}{importState&&<small role="status">{importState}</small>}{local.length>0&&<small>{localMatches.length} séries · données conservées sur cet appareil</small>}</div>}
 {partial&&<p className="booksNotice">Certains catalogues sont temporairement indisponibles.</p>}
 {error&&<p className="error">{error} <button className="booksMore" onClick={()=>void load(true)}>Réessayer</button></p>}
 <div className="bookGrid coverGrid">{displayed.map(b=><article className="bookTile" key={b.key}><button type="button" className="bookCoverButton" onClick={()=>setSelected(b)} aria-label={b.title+(b.authors.length?' — '+b.authors.join(', '):'')}>
 <Cover book={b}/>
 <div className="bookOverlay"><strong>{b.title}</strong>{b.authors.length>0&&<span>{b.authors.join(', ')}</span>}</div>
 <div className="bookFormats" aria-hidden="true">{[...new Set(b.files.map(f=>f.format))].map(format=><span key={format}>{format}</span>)}{!b.files.length&&<span>{(b.key.startsWith('vk:')||b.key.startsWith('vk-web:')||b.key.startsWith('vkomic:')||b.key.startsWith('local-vkomic:'))?'VK':b.readUrl?'LIRE':'RÉF.'}</span>}</div>
 </button></article>)}</div>
 {kind==='vk'&&local.length>0&&localMatches.length>localCount&&<button className="booksMore" onClick={()=>setLocalCount(n=>n+32)}>Plus de séries</button>}{(next||loading)&&!(kind==='vk'&&local.length)&&<div ref={sentinel} className={'booksSentinel'+(loading?' loading':'')} role="status" aria-live="polite">{loading&&<><span/><small>Chargement…</small></>}{!loading&&next&&paused&&<button className="booksMore" onClick={()=>{emptyRounds.current=0;setPaused(false);void load()}}>Plus de résultats</button>}</div>}{!loading&&!error&&!displayed.length&&!next&&<p className="booksEmpty">{kind==='vk'&&!local.length&&['published-empty','published-unavailable','not-configured'].includes(vkStatus)?'Aucun catalogue VK publié disponible.':'Aucun résultat trouvé.'}</p>}
 <dialog ref={dialog} className="bookDialog" onClose={()=>setSelected(null)} onClick={e=>{if(e.target===e.currentTarget)setSelected(null)}} aria-labelledby="bookDialogTitle">
 {selected&&<div className="bookDialogContent"><button className="bookDialogClose" type="button" aria-label="Fermer" onClick={()=>setSelected(null)}>×</button><div className="bookDialogCover"><Cover book={selected}/></div><h2 id="bookDialogTitle">{selected.title}</h2>{selected.authors.length>0&&<p>{selected.authors.join(', ')}</p>}{selected.volumes!=null&&<p>{selected.volumes} {(selected.key.startsWith('vkomic:')||selected.key.startsWith('local-vkomic:'))?'documents indexés':selected.source==='Catalogue VK public'?'fichiers disponibles':'tomes dans l’ancien catalogue'}</p>}{selected.genres?.length? <p>{selected.genres.join(" · ")}</p>:null}{selected.titles?.length?<details><summary>Tomes indexés ({selected.titles.length})</summary><ul>{selected.titles.map(t=><li key={t}>{t}</li>)}</ul></details>:null}{detailState&&<p role="status">{detailState}</p>}<div className="bookActions">{selected.readUrl&&<a className="fileAction" href={selected.readUrl} target="_blank" rel="noopener noreferrer">Lire sur la source ↗</a>}{selected.referenceUrl&&<a className="fileAction" href={selected.referenceUrl} target="_blank" rel="noopener noreferrer">{(selected.key.startsWith('vk:')||selected.key.startsWith('vk-web:')||selected.key.startsWith('vkomic:')||selected.key.startsWith('local-vkomic:'))?'Discussion VK':'Notice bibliographique'} ↗</a>}{selected.files.map(f=><a className="fileAction" key={f.url} href={f.url} target="_blank" rel="noopener noreferrer">{f.label?`${f.label} (${f.format})`:`Ouvrir ${f.format}`} ↗</a>)}</div><details><summary>Source et droits</summary><p>{selected.source}</p><p>{selected.rights}</p></details></div>}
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
