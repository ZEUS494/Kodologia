const config = {"salt":"kodologia-hub-9a9c87a6147c864ca6d70f9f872e2213","iterations":600000,"name":"assets/portal-368363427c4c9d20c1f7.bin"};
// The build prepends public config (salt, iterations and payload filename).
const form = document.querySelector("#login");
const input = document.querySelector("#pass");
const reveal = document.querySelector("#reveal");
const feedback = document.querySelector("#feedback");
const submit = document.querySelector("#submit");
const remember = document.querySelector("#remember");
const scope = "kodologia:" + new URL(".", location.href).pathname;
const lifetime = 30 * 24 * 60 * 60 * 1000;
let payload;
let unlocked = false;
let expires = 0;

function device(action, value) {
  return new Promise((resolve,reject) => {
    const open = indexedDB.open(scope,1);
    open.onerror = () => reject(open.error);
    open.onupgradeneeded = () => open.result.createObjectStore("device");
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("device", action === "get" ? "readonly" : "readwrite");
      const store = tx.objectStore("device");
      const request = action === "put" ? store.put(value,"session") : store[action]("session");
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
async function derive(password) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({
    name:"PBKDF2",hash:"SHA-256",iterations:config.iterations,salt:enc.encode(config.salt)
  },base,{name:"AES-GCM",length:256},false,["decrypt"]);
}
async function decrypt(key) {
  if (!payload) {
    const res = await fetch(config.name);
    if (!res.ok) throw Error("load");
    payload = new Uint8Array(await res.arrayBuffer());
  }
  const bytes = await crypto.subtle.decrypt({name:"AES-GCM",iv:payload.slice(0,12)},key,payload.subarray(12));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}
function launch(source,deadline) {
  input.value = "";
  expires = deadline;
  unlocked = true;
  const script = document.createElement("script");
  script.type = "module";
  script.textContent = source;
  document.body.append(script);
  script.remove();
}
function clearHistory(){
  try {
    for(const k of Object.keys(localStorage)) {
      if(["stars","recent","pins"].includes(k) || k.startsWith("pdf:") || k.startsWith("lastFile:")) localStorage.removeItem(k);
    }
  } catch {}
}
async function logout(){
  if(!unlocked)return;
  unlocked=false;
  document.body.hidden=true;
  clearHistory();
  try {await device("delete");} finally {
    try {localStorage.setItem(scope+":logout",String(Date.now()));} catch {}
    location.reload();
  }
}
window.addEventListener("portal:logout",logout);
window.addEventListener("storage",e=>{
  if(unlocked && e.key===scope+":logout"){
    document.body.hidden=true;
    location.reload();
  }
});
function checkExpiry(){
  if(expires && Date.now()>=expires) void logout();
}
setInterval(checkExpiry,30000);
document.addEventListener("visibilitychange",checkExpiry);
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
reveal.onclick=()=>{
  const visible=input.type==="password";
  input.type=visible?"text":"password";
  reveal.setAttribute("aria-label",visible?"Скрыть пароль":"Показать пароль");
  reveal.setAttribute("aria-pressed",String(visible));
  document.querySelector("#slash").setAttribute("visibility",visible?"visible":"hidden");
};
function ready(message=""){
  submit.disabled=false;
  submit.textContent="Войти";
  feedback.textContent=message;
}
form.onsubmit=async e=>{
  e.preventDefault();
  if(submit.disabled)return;
  submit.disabled=true;
  submit.textContent="Открываем портал…";
  feedback.textContent="";
  try{
    const key=await derive(input.value);
    const source=await decrypt(key);
    let deadline=0;
    if(remember.checked){
      const until=Date.now()+lifetime;
      try{
        await device("put",{key,expires:until});
        deadline=until;
      }catch{window.alert("Браузер не разрешил запомнить вход. После обновления страницы потребуется пароль.");}
    }
    launch(source,deadline);
  }catch(err){
    ready(err.name==="OperationError"?"Неверный пароль. Попробуйте ещё раз.":"Не удалось открыть портал. Обновите страницу и проверьте соединение.");
    input.focus();
    input.select();
  }
};
async function start(){
  if(!crypto.subtle || !window.DecompressionStream){
    feedback.textContent="Откройте портал по HTTPS в современном браузере.";
    return;
  }
  const session=await device("get").catch(()=>null);
  if(session){
    if(session.expires>Date.now()){
      try{
        launch(await decrypt(session.key),session.expires);
        return;
      }catch{}
    }
    await device("delete").catch(()=>{});
    clearHistory();
  }
  ready();
}
window.addEventListener("beforeinstallprompt",event=>{
  event.preventDefault();
  window.portalInstall=event;
  window.dispatchEvent(new Event("install-ready"));
});
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
start();
