// Loaded with PDF.js after a person opens a PDF. The shell keeps its image
// viewer independent of the PDF engine, page canvases and password prompts.
import * as engine from '../roof/vendor/pdfjs/pdf.mjs';

export function openDocument({ blob, ui, sheet, current, close, stage, controls, status }) {
  const {el,btn}=ui;
  let loading, document, rendering, passwordSheet, disposed=false, generation=0, page=1, zoom=1;
  const live=()=>!disposed&&current();
  const button=(label,run)=>btn(label,{small:true,run});
  const previous=button('Previous page',()=>{if(page>1){page--;draw()}});
  const next=button('Next page',()=>{if(page<document.numPages){page++;draw()}});

  async function draw() {
    if(!live()||!document)return;
    const mine=++generation, number=page;
    rendering?.cancel();rendering=null;
    previous.disabled=number<=1;next.disabled=number>=document.numPages;
    stage.replaceChildren();status.textContent='Rendering page '+number+'…';
    try{
      const source=await document.getPage(number);if(!live()||mine!==generation)return;
      const natural=source.getViewport({scale:1});
      const width=Math.max(240,Math.min(stage.clientWidth||800,1200));
      const scale=Math.min(width/natural.width*zoom,Math.sqrt(4000000/(natural.width*natural.height)));
      const viewport=source.getViewport({scale});
      const canvas=el('canvas',{'aria-label':'PDF page '+number});
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);stage.append(canvas);
      rendering=source.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport});
      await rendering.promise;
      if(!live()||mine!==generation)return;
      rendering=null;source.cleanup();status.textContent='Page '+number+' of '+document.numPages;
    }catch(error){
      if(!live()||mine!==generation)return;
      rendering=null;status.textContent=error.message||'This page could not be displayed.';
      stage.replaceChildren(button('Retry',draw));
    }
  }

  async function start() {
    const data=new Uint8Array(await blob.arrayBuffer());if(!live())return;
    engine.GlobalWorkerOptions.workerSrc='/roof/vendor/pdfjs/pdf.worker.mjs';
    loading=engine.getDocument({data,isEvalSupported:false,enableXfa:false,useWasm:false,disableFontFace:true,useWorkerFetch:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false,maxImageSize:4000000});
    loading.onPassword=(setPassword,reason)=>{
      if(!live())return;
      const input=el('input',{type:'password','aria-label':'PDF password',autocomplete:'off'}), body=el('div',{},input);
      if(reason===engine.PasswordResponses.INCORRECT_PASSWORD){
        input.setAttribute('aria-invalid','true');body.prepend(el('p',{role:'status',text:'Incorrect password. Try again.'}));
      }
      let submitted=false;
      passwordSheet=sheet({sheet:'pdf-password',title:'PDF password',body,focus:input,acts:[{label:'Open',primary:true,run:()=>{
        if(!live())return;submitted=true;const password=input.value;passwordSheet.now();setPassword(password);
      }}],onClose(){input.value='';passwordSheet=null;if(!submitted&&live())close();}});
    };
    document=await loading.promise;if(!live())return;
    controls.replaceChildren(previous,next,button('Zoom out',()=>{zoom=Math.max(1,zoom-.25);draw()}),button('Zoom in',()=>{zoom=Math.min(3,zoom+.25);draw()}));
    await draw();
  }
  return {ready:start(),destroy(){
    disposed=true;generation++;passwordSheet?.now();rendering?.cancel();
    Promise.resolve(loading?.destroy()).catch(()=>{});
  }};
}

// Text layer only. Keep the same restricted PDF engine as Files. Never
// render embedded forms, external links, attachments or document scripts.
export async function readPdfText(file, maxPages, signal) {
  const data=new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  engine.GlobalWorkerOptions.workerSrc='/roof/vendor/pdfjs/pdf.worker.mjs';
  const job=engine.getDocument({data,isEvalSupported:false,enableXfa:false,useWasm:false,disableFontFace:true,
    useWorkerFetch:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false,maxImageSize:4000000});
  const stop=()=>{void job.destroy().catch(()=>{});};
  job.onPassword=stop;
  signal.addEventListener("abort",stop,{once:true});
  try {
    const pdf=await job.promise;
    let text="";
    for(let i=1;i<=Math.min(maxPages,pdf.numPages);i++) {
      signal.throwIfAborted();
      const page=await pdf.getPage(i);
      const stream=page.streamTextContent().getReader();
      try {
        while (text.length<30000) {
          const chunk=await stream.read();
          if (chunk.done) break;
          for (const item of chunk.value.items) {
            if (item.str) text+=item.str+(item.hasEOL?"\n":" ");
            if (text.length>=30000) break;
          }
        }
      } finally {await stream.cancel().catch(()=>{});page.cleanup();}
      if (text.length>=30000) return {text:text.slice(0,30000),partial:true};
      text+="\n";
    }
    return {text,partial:pdf.numPages>maxPages};
  } finally {signal.removeEventListener("abort",stop);stop();}
}
