// Owner-fenced private JSON. This module contains no app content or global cache.
export const operationId=()=>crypto.randomUUID().replace(/-/g,'');
export function createSystemClient(F,{prefix='/api/system/',ownerHeader='X-Inflite-Owner',responseLimit=512*1024}={}){
 const owner=(F.session.view?.user?.id||F.session.user?.id);
 const live=()=>!!owner&&!F.signal.aborted&&(F.session.view?.user?.id||F.session.user?.id)===owner;
 const check=lease=>{if(!live()||lease?.signal?.aborted||lease?.current?.()===false)throw new DOMException('Released','AbortError')};
 async function request(action,{method='GET',body,query,approval,...lease}={}){
  check(lease);const params=new URLSearchParams();for(const[k,v]of Object.entries(query||{}))if(v!=null&&v!=='')params.set(k,String(v));
  const signal=AbortSignal.any([F.signal,...(lease.signal?[lease.signal]:[]),AbortSignal.timeout(12000)]);
  const response=await fetch(prefix+action+(params.size?'?'+params:''),{method,signal,credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',headers:{[ownerHeader]:owner,...(approval?{'X-Inflite-Security':approval}:{}),...(method==='GET'?{}:{'X-Inflite':'1','Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});check(lease);if(response.status===401)Promise.resolve(F.session.lost?.()).catch(()=>{});
  const reader=response.body?.getReader(),chunks=[];let n=0;
  if(reader)try{for(;;){const part=await reader.read();check(lease);if(part.done)break;n+=part.value.byteLength;if(n>responseLimit)throw Error('The account response was too large.');chunks.push(part.value)}}catch(error){await reader.cancel().catch(()=>{});throw error}finally{reader.releaseLock()}
  const content=await new Blob(chunks).text();check(lease);let value;try{value=JSON.parse(content)}catch(_){throw Error('The account response could not be read.')}
  if(!response.ok){const error=Error(typeof value.error==='string'?value.error:'Please try again.');error.status=response.status;error.field=value.field;throw error}return value;
 }
 return {request,live,owner};
}

export async function planCalendarDraft(F, organiseStore, current, { title, description = '', start = Date.now() + 3600000, end = start + 3600000, timezone, links = [] }) {
    if (F.signal.aborted || !current()) return false;
    const calendar = await organiseStore('calendar');
    if (F.signal.aborted || !current()) return false;
    const id = operationId();
    await calendar.keepForm(id, { title, description, allDay: false, start, end,
      timezone: timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', links }, 0);
    if (F.signal.aborted || !current()) return false;
    F.nav.go('/calendar/#item=' + id);
    return true;
  }
