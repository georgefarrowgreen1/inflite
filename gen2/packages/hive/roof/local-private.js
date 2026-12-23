import { browserKey } from "./local-recovery.js";
import { commitments } from "./local-intelligence.js";

const day=86400000;
const encode=text=>new TextEncoder().encode(text);
export function memoryVault(owner,current,keyFor,storage) {
  return encryptedRows("ifl:hive:memory:1:",owner,current,keyFor,storage);
}

export function encryptedRows(prefix,owner,current,keyFor=browserKey,storage=globalThis.localStorage) {
  const scope=async()=>{
    if (!owner || !current()) throw Error("session");
    const digest=await crypto.subtle.digest("SHA-256",encode(prefix+owner));
    return prefix+btoa(String.fromCharCode(...new Uint8Array(digest)));
  };
  const edit=async(change)=>{
    const name=await scope();
    const work=async()=>{
      if (!current()) throw Error("session");
      const saved=storage.getItem(name);
      if (change?.clear) { storage.removeItem(name); return []; }
      if (!saved && !change) return [];
      const key=await keyFor();
      const settings=iv=>({name:"AES-GCM",additionalData:encode(name),iv});
      let rows=[];
      if (saved) {
        if (saved.length>64000) throw Error("storage");
        const bytes=Uint8Array.from(atob(saved),c=>c.charCodeAt(0));
        const plain=await crypto.subtle.decrypt(settings(bytes.slice(0,12)),key,bytes.slice(12));
        rows=JSON.parse(new TextDecoder().decode(plain));
      }
      if (!current()) throw Error("session");
      const now=Date.now();
      let keep=rows.filter(r=>r.until>now && r.id!==change?.remove);
      if (change?.mutate) keep=change.mutate(keep,now);
      if (change?.add) {
        const fact=change.add.trim();
        if (!fact || fact.length>280 || ![1,7,30,90].includes(change.days)) throw Error("invalid");
        keep=keep.filter(r=>r.text!==fact);
        if (keep.length>=24) throw Error("full");
        keep.unshift({id:crypto.randomUUID(),text:fact,until:now+change.days*day});
      }
      if (change || rows.length!==keep.length) {
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const cipher=await crypto.subtle.encrypt(settings(iv),key,encode(JSON.stringify(keep)));
        if (!current() || storage.getItem(name)!==saved) throw Error("changed");
        if (cipher.byteLength>47000) throw Error("full");
        if (keep.length) storage.setItem(name,btoa(String.fromCharCode(...iv,...new Uint8Array(cipher))));
        else storage.removeItem(name);
      }
      return keep;
    };
    return globalThis.navigator?.locks ? navigator.locks.request(name,work) : work();
  };
  return {edit};
}

const clean=line=>line.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g," ").trim();
export function analyseDocument(text) {
  const lines=text.split(/\r?\n|(?<=[.!?])\s+/).map(clean).filter(Boolean);
  if (!lines.length) throw Error("noText");
  const evidence=[];
  for (const [name,re] of [
    ["Invoice",/\b(?:invoice|reference)(?:\s+(?:no\.?|number|id))?\s*[:#-]?\s*([A-Z\d_-]*\d[A-Z\d_\/-]*)/i],
    ["Due",/\b(?:payment due|due(?: date)?|pay by)\s*[:\-]?\s*(\d{1,4}[-/.]\d\d?[-/.]\d{1,4}|\d\d? [a-z]+ \d{4})\b/i],
    ["Total",/\b(?:grand total|total(?: due)?|amount due|balance due)\s*[:\-]?\s*((?:GBP|USD|EUR|[$£€])\s*[\d,.]+|[\d,.]+\s*(?:GBP|USD|EUR))\b/i],
  ]) {
    const matches=lines.map(line=>line.match(re)?.[1]).filter(Boolean);
    if (matches.length) evidence.push(name+" · "+[...new Set(matches)].slice(0,3).join(" / "));
  }
  const important=lines.filter(s=>/\b(?:change|due|deadline|must|cancel|decision|renew|total|recommend|summary|payment|notice|agreed|will)\b/i.test(s));
  const key=[...new Set([lines[0],...important,...lines])].slice(0,4).map(s=>s.slice(0,260));
  return {lines,evidence,key,actions:commitments(text)};
}
export function compareDocuments(a,b) {
  const diff=(x,y)=>{
    const known=new Set(y.lines.map(s=>s.toLowerCase()));
    return x.lines.filter(s=>!known.has(s.toLowerCase())).slice(0,4).map(s=>s.slice(0,220));
  };
  return [diff(a,b),diff(b,a)];
}

export async function readDocument(file,limits,signal,readPdfText) {
  if (!file.size || file.size>limits.bytes) throw Error("size");
  signal.throwIfAborted();
  if (/\.(txt|md|csv)$/i.test(file.name)) {
    const text=await file.slice(0,120000).text();
    signal.throwIfAborted();
    if (text.includes("\u0000")) throw Error("noText");
    return {text:text.slice(0,30000),partial:file.size>120000||text.length>30000};
  }
  if (!/\.pdf$/i.test(file.name)) throw Error("format");
  if (!readPdfText) throw Error("format");
  return readPdfText(file,limits.pages,signal);
}

// The browser must explicitly support local recognition. Never fall through
// to a network recogniser or a remote system voice.
export async function dictate(scope,show,accept,done,api=globalThis) {
  const Engine=api.SpeechRecognition || api.webkitSpeechRecognition;
  if (!Engine?.available || !("processLocally" in Engine.prototype)) throw Error("voice");
  const lang="en-GB";
  if (await Engine.available({langs:[lang],processLocally:true})!=="available") throw Error("voice");
  scope.throwIfAborted();
  const mic=new Engine();
  mic.lang=lang;
  mic.processLocally=true;
  if (mic.processLocally!==true) throw Error("voice");
  mic.continuous=false;
  mic.interimResults=false;
  mic.onresult=event=>{
    const result=event.results[event.resultIndex];
    if (!scope.aborted && result?.isFinal) accept(result[0].transcript.trim());
  };
  mic.onerror=()=>{if(!scope.aborted) show("Dictation stopped. Type your message or use keyboard dictation.");};
  mic.onend=done;
  scope.addEventListener("abort",()=>mic.abort(),{once:true});
  mic.start();
}
export function speak(text,scope,api=globalThis) {
  const voice=api.speechSynthesis?.getVoices().find(v=>v.localService===true && /^en[-_]/i.test(v.lang));
  if (!voice || !api.SpeechSynthesisUtterance) return false;
  const message=new api.SpeechSynthesisUtterance(text.slice(0,3000));
  message.lang=voice.lang; message.voice=voice;
  scope.throwIfAborted();
  scope.addEventListener("abort",()=>api.speechSynthesis.cancel(),{once:true});
  message.onend=message.onerror=()=>scope.dispatchEvent(new Event("finished"));
  api.speechSynthesis.speak(message);
  return true;
}
