const enc=new TextEncoder(),dec=new TextDecoder();
const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a)));
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export class CredentialSetupError extends Error{
 constructor(code){super(code);this.name="CredentialSetupError";this.code=code;}
}
export function credentialKeyBytes(env){
 try{
  if(typeof env.HIVE_ENCRYPTION_KEY!=="string")throw Error();
  const raw=bytes(env.HIVE_ENCRYPTION_KEY);
  if(raw.length!==32)throw Error();
  return raw;
 }catch{throw new CredentialSetupError("provider_encryption_invalid");}
}
async function key(env){
 const raw=credentialKeyBytes(env);
 try{return await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt","decrypt"]);}
 catch{throw new CredentialSetupError("provider_encryption_failed");}
}
// Integration secrets (project brief draft destinations) use their own
// authenticated domain.
// The caller owns storage and never receives the raw encryption key.
export async function encryptIntegration(env,owner,kind,secret){
 if(typeof owner!=="string"||!owner||typeof kind!=="string"||!kind||typeof secret!=="string"||!secret)throw new CredentialSetupError("integration_secret_invalid");
 const k=await key(env);
 try{
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(JSON.stringify(["integration",owner,kind]))},k,enc.encode(secret));
  return {iv:b64(iv),ciphertext:b64(ciphertext)};
 }catch{throw new CredentialSetupError("provider_encryption_failed");}
}
export async function decryptIntegration(env,owner,kind,record){
 const k=await key(env);
 try{return dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(record.iv),additionalData:enc.encode(JSON.stringify(["integration",owner,kind]))},k,bytes(record.ciphertext)));}
 catch{throw new CredentialSetupError("integration_secret_unreadable");}
}
