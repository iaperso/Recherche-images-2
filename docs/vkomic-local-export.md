# Export personnel depuis Vkomic Android / desktop

Vkomic 1.5.1 conserve la synchronisation dans IndexedDB (base vkomic, magasin kv, clé vk_synced_data).
Aucun export de catalogue n'a été trouvé dans l'application actuelle.
Le bouton d'import de Visual Search 2 accepte un tableau VkNode ou un objet {schemaVersion:1,items:[...]}.
Il ne peut pas accéder au stockage privé d'une autre application Android.

## Ajout à une copie du code source de Vkomic

Dans un fork personnel autorisé du dépôt Vkomic, créer utils/exportCatalog.ts :

    import {idbGet} from './storage'

    export async function exportCatalog(){
      const items=await idbGet<unknown[]>('vk_synced_data')
      if(!Array.isArray(items)||!items.length)throw Error('Synchronisez le catalogue complet avant export.')
      let count=0
      function clean(nodes:unknown[], depth=0):unknown[]{
        if(depth>12)return []
        return nodes.flatMap(raw=>{
          if(++count>100000||!raw||typeof raw!=='object')return []
          const n=raw as Record<string,unknown>
          const out:Record<string,unknown>={}
          for(const k of ['type','title','vkGroupId','vkTopicId','extension','unavailable'])
            if(typeof n[k]==='string'||typeof n[k]==='boolean')out[k]=n[k]
          if(Array.isArray(n.children))out.children=clean(n.children,depth+1)
          return [out]
        })
      }
      const payload=JSON.stringify({schemaVersion:1,generatedAt:new Date().toISOString(),items:clean(items)})
      const file=new File([payload],'vkomic-catalogue.json',{type:'application/json'})
      if(navigator.canShare?.({files:[file]})){
        await navigator.share({files:[file],title:'Catalogue Vkomic'})
        return
      }
      const url=URL.createObjectURL(file)
      const a=document.createElement('a')
      a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove()
      setTimeout(()=>URL.revokeObjectURL(url),60000)
    }

Importer exportCatalog dans App.tsx et ajouter un bouton après la synchronisation complète :
    
    <button onClick={()=>void exportCatalog().catch(e=>alert(String(e)))}>
      Exporter mon catalogue
    </button>

La voie Web Share / Blob est à vérifier sur l'APK Android réel. Si le WebView ne permet pas l'enregistrement ou le partage de fichier, implémenter la boîte de dialogue Android ACTION_CREATE_DOCUMENT via une commande Tauri native. Ne pas demander d'accès aux données d'une autre application, ni récupérer les paramètres d'authentification.

## Utilisation

1. Synchroniser le catalogue depuis une installation Vkomic autorisée.
2. Exporter uniquement les métadonnées via une version modifiée/testée de Vkomic.
3. Dans Visual Search 2 > BOOK > BD VK, choisir Importer mon catalogue Vkomic.
4. Le navigateur stocke les métadonnées localement ; les discussions VK s'ouvrent sur leur source.
5. Les documents ne sont pas inclus dans le JSON. Les droits et l'autorisation de lecture restent gérés par VK.

Cette proposition d'export n'a pas été compilée ni testée sur Android. La version officielle actuelle n'est pas modifiée.
