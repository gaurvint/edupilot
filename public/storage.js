// One transaction saves notes, grades and settings together in this browser.
let db
function openDB(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('edupilot',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('workspace')
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}
export async function read(){
  db=await openDB()
  return new Promise((resolve,reject)=>{
    const req=db.transaction('workspace').objectStore('workspace').get('current')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
export function write(value){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('workspace','readwrite')
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error)
    tx.objectStore('workspace').put(value,'current')
  })
}
