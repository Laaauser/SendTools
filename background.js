async function alternarPainelNaAba(tabId) {
  if (typeof tabId !== 'number') return;
  const [state] = await chrome.scripting.executeScript({target:{tabId},func:()=>Boolean(window.__bibliotecaMensagensFloatingPanel && document.getElementById('biblioteca-mensagens-painel-flutuante'))});
  if (state && state.result) {
    await chrome.scripting.executeScript({target:{tabId},func:()=>window.__bibliotecaMensagensFloatingPanel.alternar()});
  } else {
    await chrome.scripting.executeScript({target:{tabId}, files:['insert-content.js']});
    await chrome.scripting.executeScript({target:{tabId}, files:['floating-panel.js']});
  }
  await chrome.scripting.executeScript({
    target:{tabId}, args:[tabId],
    func:id=>{
      const host=document.getElementById('biblioteca-mensagens-painel-flutuante');
      const iframe=host&&host.shadowRoot&&host.shadowRoot.querySelector('iframe');
      if(!iframe) return;
      const url=new URL(iframe.src);
      if(url.searchParams.get('tabId')!==String(id)){
        url.searchParams.set('tabId',String(id));
        iframe.src=url.toString();
      }
    }
  });
}
chrome.action.onClicked.addListener(tab=>alternarPainelNaAba(tab.id).catch(error=>console.warn('SendTools indisponível nesta página.',error)));
chrome.commands.onCommand.addListener(async command=>{
  if(command!=='toggle-sendtools-panel')return;
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(tab)alternarPainelNaAba(tab.id).catch(error=>console.warn('SendTools indisponível nesta página.',error));
});

chrome.runtime.onMessage.addListener((message,sender,respond)=>{if(!message||!['sendtools-inserir-texto','sendtools-desfazer'].includes(message.tipo))return;let id=NaN;try{id=Number(new URL(sender.url||'').searchParams.get('tabId'));}catch{}if(!Number.isInteger(id)){respond({ok:false});return;}chrome.tabs.sendMessage(id,message,result=>{if(chrome.runtime.lastError)respond({ok:false});else respond(result||{ok:false});});return true;});
