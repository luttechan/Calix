// The portable avatar is a bounded PNG used by the engine and by older clients.
// Only the last saved, cropped portrait is cached at display resolution on this
// device. It has no filename, EXIF, path, nickname, account or cloud field.
export type Portrait = {avatar:string; large: Blob|null};
const name="calix-lock-portrait";
type Cached={key:string;image:Blob};
const current="active";

async function tag(avatar:string){
  if(!avatar)return "";
  const bytes=new TextEncoder().encode(avatar);
  const id=await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(id),b=>b.toString(16).padStart(2,"0")).join("");
}

function transact<T>(mode:IDBTransactionMode,access:(s:IDBObjectStore)=>IDBRequest<T>){
  return new Promise<T>((resolve,reject)=>{
    const open=indexedDB.open(name,1);
    open.onupgradeneeded=()=>open.result.createObjectStore("portrait");
    open.onerror=()=>reject(open.error);
    open.onblocked=()=>reject(Error("Portrait busy"));
    open.onsuccess=()=>{
      const db=open.result;
      try{
        const tx=db.transaction("portrait",mode);
        const result=access(tx.objectStore("portrait"));
        tx.oncomplete=()=>resolve(result.result);
        tx.onabort=()=>reject(tx.error);
      }catch(e){reject(e)}
      finally{db.close()}
    };
  });
}

// Serialising ensures a quick replacement or removal wins over an earlier
// load. A missing or full cache must never block unlock or profile updates.
let work=Promise.resolve();
export function storePortrait(saved:Portrait){
  work=work.then(async()=>{
    if(saved.large&&saved.avatar){
      const key=await tag(saved.avatar);
      await transact("readwrite",store=>store.put({key,image:saved.large},current));
    }else await transact("readwrite",store=>store.delete(current));
  }).catch(()=>{});
  return work;
}

export function discardOtherPortrait(avatar:string){
  work=work.then(async()=>{
    const key=await tag(avatar);
    await transact("readwrite",store=>{
      const r=store.get(current);
      r.onsuccess=()=>{if(r.result&&r.result.key!==key)store.delete(current)};
      return r;
    });
  }).catch(()=>{});
}

// Never use a previous account's portrait as an interim or fallback image.
export async function fetchPortrait(avatar:string):Promise<Blob|undefined>{
  if(!avatar)return;
  try{
    await work;
    const key=await tag(avatar);
    const entry:Cached|undefined=await transact("readonly",store=>store.get(current));
    const photo=entry?.image;
    if (entry?.key===key && photo instanceof Blob && photo.size>0 && photo.size<=2400000 &&
        (photo.type==="image/webp"||photo.type==="image/png"))return photo;
  }catch{/* Use the portable PNG. */}
}
