// A single, short-lived checkpoint in this tab. IndexedDB holds only a
// non-extractable browser key. Authenticate the account on every read.
const slot = "ifl:hive:resume:v1";
const lifetime = 30 * 60 * 1000;
const encoder = new TextEncoder();

export async function browserKey() {
  const candidate = await crypto.subtle.generateKey({ name:"AES-GCM", length:256 }, false, ["encrypt","decrypt"]);
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(slot, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("key");
    open.onblocked = open.onerror = () => reject(Error("Storage unavailable"));
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("key", "readwrite");
        const store = tx.objectStore("key");
        const read = store.get("device");
        read.onsuccess = () => { if (!read.result) store.put(candidate, "device"); };
        tx.oncomplete = () => resolve(read.result || candidate);
        tx.onabort = () => reject(tx.error);
      } catch (error) { reject(error); }
      finally { db.close(); }
    };
  });
}

export function localRecovery() {
  let key, revision = 0, expiry, pending;
  function clear() {
    revision++;
    clearTimeout(expiry);
    pending = null;
    try { sessionStorage.removeItem(slot); } catch {}
  }
  function deviceKey() {
    // Private browsing, storage pressure or a suspended tab must never
    // prevent someone from using Hive.
    if (!key) key = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("Storage timeout")), 1200);
      browserKey().then(resolve, reject).finally(() => clearTimeout(timer));
    });
    return key;
  }
  function params(owner, iv) {
    return { name:"AES-GCM", additionalData:encoder.encode(slot + "/" + owner), iv };
  }
  async function read(owner) {
    const current = revision;
    try {
      const saved = owner && sessionStorage.getItem(slot);
      if (!saved) return;
      if (saved.length > 300000) throw Error("Invalid checkpoint");
      const bytes = Uint8Array.from(atob(saved), c => c.charCodeAt(0));
      const plain = await crypto.subtle.decrypt(params(owner, bytes.subarray(0,12)), await deviceKey(), bytes.subarray(12));
      if (current !== revision) return;
      const { until, value } = JSON.parse(new TextDecoder().decode(plain));
      const left = until - Date.now();
      if (left > 0 && left <= lifetime) {
        expiry = setTimeout(clear, left);
        return value;
      }
    } catch {}
    if (current === revision) clear();
  }
  function save(owner, value) {
    if (!owner || !value) return clear();
    const current = ++revision;
    clearTimeout(expiry);
    pending = (async () => {
      const key = await deviceKey();
      if (current !== revision) return;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = encoder.encode(JSON.stringify({ until:Date.now()+lifetime, value }));
      const cipher = await crypto.subtle.encrypt(params(owner, iv), key, data);
      if (current !== revision) return;
      const bytes = new Uint8Array(12 + cipher.byteLength);
      bytes.set(iv);
      bytes.set(new Uint8Array(cipher), 12);
      let binary = "";
      for (let i=0; i<bytes.length; i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
      sessionStorage.setItem(slot, btoa(binary));
      expiry = setTimeout(clear, lifetime);
    })().catch(() => { if (current === revision) clear(); })
      .finally(() => { if (current === revision) pending = null; });
    return pending;
  }
  return { read, save, clear, prepare() { void deviceKey().catch(() => {}); }, get pending() { return pending; } };
}
