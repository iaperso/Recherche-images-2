'use client'
import {useEffect,useRef,useState} from 'react'
type Book={key:string;title:string;authors:string[];cover:string|null;source:string;rights:string;kind:'bd'|'livre';files:{format:'PDF'|'EPUB';url:string}[]}
export default function BooksPanel({query}:{query:string}){
 const[books,setBooks]=useState<Book[]>([]);const[kind,setKind]=useState('bd');const[error,setError]=useState('');const[loading,setLoading]=useState(false);const[next,setNext]=useState<number|null>(null);const[partial,setPartial]=useState(false);const[selected,setSelected]=useState<Book|null>(null);const dialog=useRef<HTMLDialogElement|null>(null);const seq=useRef(0);const controller=useRef<AbortController|null>(null);
 async function load(page:number,append:boolean){controller.current?.abort();const c=new AbortController();controller.current=c;const id=++seq.current;setLoading(true);setError('');try{const r=await fetch('/api/books?'+new URLSearchParams({q:query,kind,page:String(page)}),{signal:c.signal});const d=await r.json();if(!r.ok)throw Error(d.error||'Catalogue indisponible');if(seq.current!==id)return;const items:Book[]=(d.books||[]).filter((b:Book)=>b.files?.length);setBooks(prev=>[...new Map((append?[...prev,...items]:items).map(b=>[b.key,b])).values()]);setNext(d.nextPage);setPartial(!!d.partial)}catch(e){if(!c.signal.aborted&&seq.current===id)setError(e instanceof Error?e.message:'Catalogue indisponible')}finally{if(!c.signal.aborted&&seq.current===id)setLoading(false)}}
 useEffect(()=>{setSelected(null);seq.current++;controller.current?.abort();setBooks([]);setNext(null);setPartial(false);setError('');setLoading(true);const t=setTimeout(()=>void load(1,false),350);return()=>{clearTimeout(t);controller.current?.abort()}},[query,kind]);
 useEffect(()=>{const el=dialog.current;if(selected&&el&&!el.open)el.showModal();else if(!selected&&el?.open)el.close()},[selected]);
 return <section className="booksWrap">
 <div className="booksHead"><div><strong>BOOK</strong><small>PDF / EPUB · accès direct sans compte</small></div><div className="bookFilters"><select aria-label="Type de publication" value={kind} onChange={e=>setKind(e.target.value)}><option value="bd">BD</option><option value="livre">Livres</option><option value="all">BD + Livres</option></select></div></div>
 {partial&&<p className="booksNotice">Certains catalogues sont temporairement indisponibles.</p>}
 {error&&<p className="error">{error} <button className="booksMore" onClick={()=>void load(next||1,!!next)}>Réessayer</button></p>}
 <div className="bookGrid coverGrid">{books.map(b=><article className="bookTile" key={b.key}><button type="button" className="bookCoverButton" onClick={()=>setSelected(b)} aria-label={b.title+(b.authors.length?' — '+b.authors.join(', '):'')}>
 <Cover book={b}/>
 <div className="bookOverlay"><strong>{b.title}</strong>{b.authors.length>0&&<span>{b.authors.join(', ')}</span>}</div>
 <div className="bookFormats" aria-hidden="true">{b.files.map(f=><span key={f.format}>{f.format}</span>)}</div>
 </button></article>)}</div>
 {loading&&<p className="booksLoading">Chargement…</p>}{!loading&&!error&&!books.length&&<p className="booksEmpty">Aucun fichier direct trouvé pour cette page.</p>}{next&&!loading&&<button className="booksMore" onClick={()=>void load(next,true)}>MORE</button>}
 <dialog ref={dialog} className="bookDialog" onClose={()=>setSelected(null)} onClick={e=>{if(e.target===e.currentTarget)setSelected(null)}} aria-labelledby="bookDialogTitle">
 {selected&&<div className="bookDialogContent"><button className="bookDialogClose" type="button" aria-label="Fermer" onClick={()=>setSelected(null)}>×</button><div className="bookDialogCover"><Cover book={selected}/></div><h2 id="bookDialogTitle">{selected.title}</h2>{selected.authors.length>0&&<p>{selected.authors.join(', ')}</p>}<div className="bookActions">{selected.files.map(f=><a className="fileAction" key={f.format} href={f.url} target="_blank" rel="noopener noreferrer">Ouvrir {f.format} ↗</a>)}</div><details><summary>Source et droits</summary><p>{selected.source}</p><p>{selected.rights}</p></details></div>}
 </dialog>
 </section>
}
function Cover({book}:{book:Book}){const[failed,setFailed]=useState(false);useEffect(()=>setFailed(false),[book.cover]);return <>{book.cover&&!failed?<img className="bookCoverImage" src={book.cover} alt="" loading="lazy" onError={()=>setFailed(true)}/>:<div className="bookCoverFallback" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M24 12C18 8 10 8 5 10v27c6-2 13-1 19 3 6-4 13-5 19-3V10c-5-2-13-2-19 2Zm0 0v28"/></svg><span>{book.kind==='bd'?'BD':'LIVRE'}</span></div>}</>}
