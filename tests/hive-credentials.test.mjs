import test from "node:test";
import assert from "node:assert/strict";
import {encryptIntegration,decryptIntegration,credentialKeyBytes,CredentialSetupError} from "../today/src/hive-credentials.js";
test("integration secrets are encrypted, round trip and bound to their owner and kind",async()=>{
 const env={HIVE_ENCRYPTION_KEY:btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))};
 const record=await encryptIntegration(env,"owner","drafts","private-destination-secret");
 assert.ok(!JSON.stringify(record).includes("private-destination-secret"));
 assert.equal(await decryptIntegration(env,"owner","drafts",record),"private-destination-secret");
 await assert.rejects(()=>decryptIntegration(env,"other","drafts",record),{code:"integration_secret_unreadable"});
 await assert.rejects(()=>decryptIntegration(env,"owner","other",record),{code:"integration_secret_unreadable"});
 await assert.rejects(()=>decryptIntegration({HIVE_ENCRYPTION_KEY:""},"owner","drafts",record),{code:"provider_encryption_invalid"});
 await assert.rejects(()=>encryptIntegration(env,"owner","drafts",""),{code:"integration_secret_invalid"});
});
test("encryption failures are classified safely without leaking the secret",async t=>{
 const secret="private-destination-secret",detail="private-crypto-detail";
 const env={HIVE_ENCRYPTION_KEY:btoa("k".repeat(32))};
 t.mock.method(crypto.subtle,"encrypt",async()=>{throw Error(detail+secret);});
 await assert.rejects(()=>encryptIntegration(env,"owner","drafts",secret),error=>{
  assert.ok(error instanceof CredentialSetupError);
  assert.equal(error.code,"provider_encryption_failed");
  assert.ok(!String(error).includes(secret));assert.ok(!String(error).includes(detail));return true;
 });
});
test("the saved OpenAI key store is gone",async()=>{
 const credentials=await import("../today/src/hive-credentials.js");
 assert.equal("saveCredential" in credentials,false);assert.equal("loadCredential" in credentials,false);
});
test("encryption configuration validates decoded bytes rather than the visible string length",()=>{
 const raw=new Uint8Array(32).fill(201),encoded=btoa(String.fromCharCode(...raw));
 assert.deepEqual(credentialKeyBytes({HIVE_ENCRYPTION_KEY:encoded}),raw);
 for(const value of [undefined,"","%".repeat(44),"ab".repeat(32),btoa("x".repeat(31)),btoa("x".repeat(33))]){
  assert.throws(()=>credentialKeyBytes({HIVE_ENCRYPTION_KEY:value}),error=>error instanceof CredentialSetupError&&error.code==="provider_encryption_invalid");
 }
});
