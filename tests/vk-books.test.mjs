import test from 'node:test'
import assert from 'node:assert/strict'
import {searchVkBooks} from '../lib/vk-books.ts'

test('VK BOOK: configuration, catalogue, document validation and fallback',async()=>{
 const originalFetch=globalThis.fetch
 const originalGroup=process.env.VK_BOOKS_PUBLIC_GROUP_ID
 const originalToken=process.env.VK_BOOKS_ACCESS_TOKEN
 const setConfig=(group,token)=>{if(group===undefined)delete process.env.VK_BOOKS_PUBLIC_GROUP_ID;else process.env.VK_BOOKS_PUBLIC_GROUP_ID=group;if(token===undefined)delete process.env.VK_BOOKS_ACCESS_TOKEN;else process.env.VK_BOOKS_ACCESS_TOKEN=token}
 try{
  setConfig(undefined,undefined)
  globalThis.fetch=async()=>{throw Error('Network must not be used without configuration')}
  assert.deepEqual(await searchVkBooks('',1,'bd','direct'),{books:[],nextPage:null,partial:false})
  setConfig('123',undefined)
  assert.equal((await searchVkBooks('',1,'bd','direct')).partial,true)
  setConfig('123','test-token-not-a-real-credential')
  const calls=[]
  globalThis.fetch=async(url,options)=>{
   const u=new URL(String(url));calls.push({host:u.hostname,path:u.pathname,method:options?.method})
   if(u.hostname==='api.vk.ru'){
    assert.equal(options.method,'POST')
    assert.equal(options.body.get('group_id'),'123')
    assert.equal(options.body.get('access_token'),'test-token-not-a-real-credential')
    if(u.pathname.endsWith('board.getTopics'))return Response.json({response:{count:2,items:[{id:1,title:'Étoiles en voyage'},{id:2,title:'Forêt illustrée'}]}})
    if(u.pathname.endsWith('board.getComments')){
     assert.equal(options.body.get('topic_id'),'1')
     const doc=(id,ext,url,title)=>({type:'doc',doc:{id,owner_id:-123,title,ext,url}})
     return Response.json({response:{count:1,items:[{attachments:[
      doc(1,'pdf','https://vk.com/doc-123_1','Tome 1'),
      doc(2,'cbz','https://vk.com/doc-123_2','Tome 2'),
      doc(3,'epub','https://vk.com/doc-123_3','HTML error'),
      doc(4,'pdf','https://example.invalid/blocked.pdf','External host'),
      doc(5,'exe','https://vk.com/doc-123_5','Executable'),
      doc(6,'pdf','https://vk.com/doc-123_6','Bad redirect'),
     ]}]}})
    }
   }
   assert.equal(options.method,'HEAD')
   if(u.pathname.endsWith('_1'))return new Response(null,{status:200,headers:{'content-type':'application/pdf'}})
   if(u.pathname.endsWith('_2'))return new Response(null,{status:200,headers:{'content-type':'application/zip'}})
   if(u.pathname.endsWith('_6'))return new Response(null,{status:302,headers:{location:'https://example.invalid/bad.pdf'}})
   return new Response(null,{status:200,headers:{'content-type':'text/html'}})
  }
  const catalogue=await searchVkBooks('etoiles voyage',1,'bd','catalogue')
  assert.equal(catalogue.books.length,1)
  assert.equal(catalogue.books[0].title,'Étoiles en voyage')
  assert.deepEqual(catalogue.books[0].files,[])
  assert.equal(calls.length,1,'Catalogue must not fetch document bodies')
  const direct=await searchVkBooks('etoiles',1,'bd','direct')
  assert.equal(direct.books.length,1)
  assert.deepEqual(direct.books[0].files.map(f=>[f.format,f.label]),[['PDF','Tome 1'],['CBZ','Tome 2']])
  assert.equal(direct.books[0].volumes,2)
  assert.ok(calls.every(c=>c.host==='api.vk.ru'||c.host==='vk.com'),'Never request untrusted redirect or executable')
  assert.equal((await searchVkBooks('missing',1,'bd','catalogue')).books.length,0)
  assert.deepEqual(await searchVkBooks('',1,'livre','direct'),{books:[],nextPage:null,partial:false})
  setConfig('456','test-token-not-a-real-credential')
  globalThis.fetch=async()=>Response.json({error:{error_code:5,error_msg:'Authorization failed'}})
  assert.deepEqual(await searchVkBooks('',1,'bd','catalogue'),{books:[],nextPage:null,partial:true})
 }finally{globalThis.fetch=originalFetch;setConfig(originalGroup,originalToken)}
})


import {parsePublishedCatalog} from '../lib/vkomic-catalog.ts'
test('Published Vkomic index: no credentials, no private links, empty state',()=>{
 assert.equal(parsePublishedCatalog({schemaVersion:1,items:[]}).status,'empty')
 assert.equal(parsePublishedCatalog({schemaVersion:2,items:[]}).status,'unavailable')
 const node={type:'series',title:'Série de test',vkGroupId:'123',vkTopicId:'456',children:[{type:'file',title:'Tome 1',extension:'PDF',url:'https://example.invalid/private',vkAccessKey:'test-secret'}]}
 const d=parsePublishedCatalog({schemaVersion:1,items:[{type:'category',title:'BD',children:[node,node,{...node,vkTopicId:'789',unavailable:true}]}]})
 assert.equal(d.status,'published')
 assert.equal(d.entries.length,1)
 assert.equal(d.entries[0].volumes,1)
 assert.deepEqual(d.entries[0].titles,['Tome 1'])
 assert.deepEqual(d.entries[0].genres,['BD'])
 assert.deepEqual(d.entries[0].files,[])
 assert.equal(d.entries[0].referenceUrl,'https://vk.ru/topic-123_456')
 assert.ok(!JSON.stringify(d).includes('test-secret'))
 assert.ok(!JSON.stringify(d).includes('example.invalid'))
})


import {parsePublicTopics} from '../lib/vk-public-board.ts'
test('Public board: extract only named discussions of the selected community',()=>{
 const topics=parsePublicTopics('<a href="/topic-203785966_123"><strong>Série &amp; albums</strong></a><a href="/topic-203785966_123">Duplicate</a><a href="https://example.invalid/topic-203785966_456">External</a><a href="/topic-999_456">Other group</a>')
 assert.equal(topics.length,1)
 assert.equal(topics[0].title,'Série & albums')
 assert.equal(topics[0].referenceUrl,'https://vk.ru/topic-203785966_123')
 assert.deepEqual(topics[0].files,[])
})


import {findPublicPdfUrls} from '../lib/vk-public-board.ts'
test('PDF detection: literal public CDN URLs only, never infer from filenames',()=>{
 const html='<a href="https://psv4.vkuserphoto.ru/test/Album.pdf">Album.pdf</a><a href="https://psv4.vkuserphoto.ru/test/Album.pdf">duplicate</a><a href="https://example.invalid/Album.pdf">external</a><a href="https://psv4.vkuserphoto.ru/test/private.pdf?access_key=hidden">restricted</a> autre.pdf'
 assert.deepEqual(findPublicPdfUrls(html),['https://psv4.vkuserphoto.ru/test/Album.pdf'])
})
