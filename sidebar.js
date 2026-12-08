let pastaAberta = null;
let modoVisualizacao = "grid";
let mensagemEmArrasto = null;
let pastaEmArrasto = null;
let indiceEdicao = null;
let modoEscuro = false;
let mensagensExpandidas = new Set();
let checklistVisivel = false;
const ALTURA_MINIMA_TEXTAREA = 40;

const textarea = document.getElementById('campo-texto');
const campoTitulo = document.getElementById('campo-titulo');
const campoBusca = document.getElementById('busca-mensagens');
const campoBuscaPastas = document.getElementById('busca-pastas');
const campoAtalho = document.getElementById('campo-atalho');
const parametrosPagina = new URLSearchParams(location.search);
const siteDaPagina = parametrosPagina.get('site') || '';
const tabIdAtual = Number(parametrosPagina.get('tabId'));
const origemSite = (() => { try { const url = new URL(siteDaPagina); return ['http:', 'https:'].includes(url.protocol) ? url : null; } catch { return null; } })();
const padraoPermissaoSite = origemSite ? `${origemSite.protocol}//${origemSite.hostname}/*` : null;
const dialogRapida = document.getElementById('dialog-rapida');
const dialogCopiar = document.getElementById('dialog-copiar');

// Mensagens antigas eram strings. Normalizar na leitura permite misturar versões
// antigas e novas sem perder os textos já salvos.
function stNovoIdMensagem() { return typeof crypto !== 'undefined' && crypto.randomUUID ? `msg-${crypto.randomUUID()}` : `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`; }

function stInterpretarMarcador(bruto,indice){const c=String(bruto||'').trim();if(['hoje','hora'].includes(c.toLowerCase()))return{tipo:'auto',nome:c.toLowerCase(),chave:`auto_${indice}`};const parts=c.split('|');if(parts.length>1)return{tipo:'opcoes',nome:parts[0].trim().replace(/\?$/,''),opcoes:parts.slice(1).map(x=>x.trim()).filter(Boolean),obrigatorio:!parts[0].trim().endsWith('?'),chave:`campo_${indice}`};const optional=c.endsWith('?'),base=optional?c.slice(0,-1).trim():c,eq=base.indexOf('=');return{tipo:'texto',nome:(eq<0?base:base.slice(0,eq)).trim(),valorPadrao:eq<0?'':base.slice(eq+1).trim(),obrigatorio:!optional,chave:`campo_${indice}`};}
function stResolverMarcador(n,v){const c=String(n||'').trim().toLowerCase();if(c==='hoje')return new Date().toLocaleDateString();if(c==='hora')return new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});return v==null?'':String(v);}

function normalizarMensagem(mensagem) {
  if (typeof mensagem === 'string') return { id: stNovoIdMensagem(), titulo: "", texto: mensagem };
  if (mensagem && typeof mensagem === 'object') {
    return { ...mensagem, id: typeof mensagem.id === 'string' && mensagem.id ? mensagem.id : stNovoIdMensagem(), titulo: typeof mensagem.titulo === 'string' ? mensagem.titulo : "", texto: typeof mensagem.texto === 'string' ? mensagem.texto : "", atalho: typeof mensagem.atalho === 'string' ? mensagem.atalho : "", etiquetas: Array.isArray(mensagem.etiquetas) ? mensagem.etiquetas : [], etapas: Array.isArray(mensagem.etapas) ? mensagem.etapas : [] };
  }
  return { titulo: "", texto: "" };
}

function normalizarPastas(pastas) {
  const resultado = {};
  Object.keys(pastas || {}).forEach(nome => {
    resultado[nome] = Array.isArray(pastas[nome])
      ? pastas[nome].map(normalizarMensagem)
      : [];
  });
  return resultado;
}

function obterOrdemPastas(pastas, ordemSalva) {
  const nomes = Object.keys(pastas);
  const ordemValida = Array.isArray(ordemSalva) ? ordemSalva.filter(nome => nomes.includes(nome)) : [];
  nomes.forEach(nome => {
    if (!ordemValida.includes(nome)) ordemValida.push(nome);
  });
  return ordemValida;
}


const SENDTOOLS_META_KEY = 'sendtoolsBibliotecaMetaV1';
let sendtoolsFiltroAtivo = 'all';
let sendtoolsTagAtiva = '';
let sendtoolsPastasCompactas = false;
function stMetaPadrao() { return { favoritos: [], recentes: [], tamanhos: {}, historico: {}, usos: {} }; }
function stCarregarMeta(callback) {
  chrome.storage.local.get({ [SENDTOOLS_META_KEY]: null }, data => {
    const raw = data[SENDTOOLS_META_KEY] || {};
    callback({ ...stMetaPadrao(), ...raw, favoritos: Array.isArray(raw.favoritos) ? raw.favoritos : [], recentes: Array.isArray(raw.recentes) ? raw.recentes : [], tamanhos: raw.tamanhos && typeof raw.tamanhos === 'object' ? raw.tamanhos : {}, historico: raw.historico && typeof raw.historico === 'object' ? raw.historico : {}, usos: raw.usos && typeof raw.usos === 'object' ? raw.usos : {} });
  });
}
function stSalvarMeta(meta, callback) { chrome.storage.local.set({ [SENDTOOLS_META_KEY]: meta }, callback); }
function stIdMensagem(pasta, mensagem) { return `${pasta}::${mensagem.id || mensagem.atalho || `${mensagem.titulo || ''}::${mensagem.texto || ''}`}`; }
function stTemMarcador(lista, id) { return lista.includes(id); }
function stEtiquetas(mensagem) { return Array.isArray(mensagem.etiquetas) ? mensagem.etiquetas : []; }
function stFiltrarMensagem(pasta, mensagem, meta) {
  const id = stIdMensagem(pasta, mensagem);
  if (sendtoolsFiltroAtivo === 'favorites' && !stTemMarcador(meta.favoritos, id)) return false;
  if (sendtoolsFiltroAtivo === 'recent' && !stTemMarcador(meta.recentes, id)) return false;
  if (sendtoolsTagAtiva && !stEtiquetas(mensagem).includes(sendtoolsTagAtiva)) return false;
  return true;
}
function stRegistrarUso(id){stCarregarMeta(meta=>{meta.usos[id]=(meta.usos[id]||0)+1;stSalvarMeta(meta);});}
function stAlternarTamanho(card,id){stCarregarMeta(meta=>{const next=meta.tamanhos[id]==='normal'?'largo':meta.tamanhos[id]==='largo'?'compacto':'normal';meta.tamanhos[id]=next;stSalvarMeta(meta,()=>{card.classList.toggle('st-compact-card',next==='compacto');card.classList.toggle('st-wide-card',next==='largo');});});}
function stClonarMensagem(pasta,index,mensagem){chrome.storage.local.get({estruturaPastas:{},ordemPastas:[]},data=>{const pastas=normalizarPastas(data.estruturaPastas||{});if(!pastas[pasta]||!pastas[pasta][index])return;const clone={...mensajeCopy(mensagem),id:stNovoIdMensagem(),titulo:`${mensajeCopy(mensagem).titulo||obterResumo(mensagem)||'Mensagem'} (cópia)`,atalho:'',etiquetas:[...stEtiquetas(mensagem)],etapas:Array.isArray(mensagem.etapas)?[...mensagem.etapas]:[]};pastas[pasta].splice(index+1,0,clone);salvarDados(pastas,obterOrdemPastas(pastas,data.ordemPastas),()=>{stToast('Mensagem duplicada sem atalho');if(pasta===pastaAberta)renderizarConteudoDaPasta();else listarPastasNaTela();});});}
function mensajeCopy(m){return {...m};}
function stRegistrarRecente(id) { stCarregarMeta(meta => { meta.recentes=[id,...meta.recentes.filter(item=>item!==id)].slice(0,30); meta.usos[id]=(meta.usos[id]||0)+1; stSalvarMeta(meta); }); }
function stToast(texto) {
  let el = document.getElementById('st-toast');
  if (!el) { el = document.createElement('div'); el.id = 'st-toast'; el.className = 'st-toast'; document.body.appendChild(el); }
  el.textContent = texto; clearTimeout(el.timer); el.timer = setTimeout(() => el.remove(), 1700);
}
function stRegistrarEdicao(id, mensagem) {
  stCarregarMeta(meta => { const historial = meta.historico[id] || []; historial.unshift({ timestamp: Date.now(), titulo: mensagem.titulo || '', texto: mensagem.texto || '', atalho: mensagem.atalho || '', etiquetas: stEtiquetas(mensagem), etapas: mensajeStages(mensagem) }); meta.historico[id] = historial.slice(0, 10); stSalvarMeta(meta); });
}
function stRenderizarEtiquetas(pastas) {
  const alvo = document.getElementById('st-tag-filters'); if (!alvo) return; alvo.replaceChildren();
  const etiquetas = [...new Set(Object.values(pastas).flat().flatMap(stEtiquetas))].sort((a,b) => a.localeCompare(b));
  etiquetas.forEach(etiqueta => { const b = document.createElement('button'); b.type = 'button'; b.className = 'st-tag-filter' + (sendtoolsTagAtiva === etiqueta ? ' active' : ''); b.textContent = etiqueta; b.addEventListener('click', () => { sendtoolsTagAtiva = sendtoolsTagAtiva === etiqueta ? '' : etiqueta; listarPastasNaTela(); }); alvo.appendChild(b); });
}
function mensajeStages(m){return Array.isArray(m.etapas)?m.etapas.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()):[];}
function stAdicionarAcao(card, pasta, mensagem, index, container) {
  stCarregarMeta(meta => {
    if (!card.isConnected) return;
    const id = stIdMensagem(pasta, mensagem);
    const actions = document.createElement('div'); actions.className = 'st-card-actions';
    const favorite = document.createElement('button'); favorite.type='button'; favorite.className='st-star' + (stTemMarcador(meta.favoritos,id) ? ' active' : ''); favorite.textContent=stTemMarcador(meta.favoritos,id)?'★':'☆'; favorite.title='Favoritar mensagem'; favorite.setAttribute('aria-label','Alternar favorita');
    favorite.addEventListener('click',event=>{event.stopPropagation();const isFav=stTemMarcador(meta.favoritos,id);meta.favoritos=isFav?meta.favoritos.filter(x=>x!==id):[...meta.favoritos,id];stSalvarMeta(meta,()=>{favorite.classList.toggle('active',!isFav);favorite.textContent=isFav?'☆':'★';favorite.title=isFav?'Favoritar mensagem':'Remover dos favoritos';});});
    const edit=document.createElement('button');edit.type='button';edit.textContent='Editar rápido'; edit.addEventListener('click',event=>{event.stopPropagation();stMostrarEditor(card,pasta,mensagem,index,container);});
    const history=document.createElement('button');history.type='button';history.textContent='Histórico';history.addEventListener('click',event=>{event.stopPropagation();stMostrarHistorico(id,pasta,index,container);});
    const undo=document.createElement('button');undo.type='button';undo.textContent='Desfazer edição';undo.title='Restaurar a última versão salva';undo.addEventListener('click',event=>{event.stopPropagation();stRestaurarUltimaEdicao(id,pasta,index);});
    const clone=document.createElement('button');clone.type='button';clone.textContent='Duplicar';clone.addEventListener('click',event=>{event.stopPropagation();stClonarMensagem(pasta,index,mensagem);});
    const size=document.createElement('select');size.className='st-size-select';size.title='Tamanho do cartão';size.setAttribute('aria-label','Tamanho do cartão');[['normal','Padrão'],['compacto','Compacto'],['largo','Largo']].forEach(([value,label])=>{const o=document.createElement('option');o.value=value;o.textContent=label;size.appendChild(o);});size.value=meta.tamanhos[id]||'normal';size.addEventListener('change',event=>{event.stopPropagation();const value=size.value;stCarregarMeta(current=>{current.tamanhos[id]=value;stSalvarMeta(current,()=>{card.classList.toggle('st-compact-card',value==='compacto');card.classList.toggle('st-wide-card',value==='largo');});});});
    const uses=document.createElement('span');uses.className='st-usage';uses.textContent=`${meta.usos[id]||0} usos`;uses.title='Quantidade de vezes que esta mensagem foi inserida';
    actions.append(favorite,edit,clone,history,undo,size,uses);card.appendChild(actions);
    stEtiquetas(mensagem).forEach(tag=>{const chip=document.createElement('span');chip.className='st-tag-filter';chip.textContent=tag;card.appendChild(chip);});
    if(Array.isArray(mensagem.etapas)&&mensagem.etapas.length){const runner=document.createElement('div');runner.className='st-stage-runner';let n=0;const step=document.createElement('button');step.type='button';step.className='st-step-button';const progress=document.createElement('span');progress.className='st-stage-progress';const insert=document.createElement('button');insert.type='button';insert.className='st-insert-stage';insert.textContent='Inserir etapa';const draw=()=>{step.textContent=n<mensajeStages(mensagem).length?`Próxima: ${mensajeStages(mensagem)[n]}`:'Etapas concluídas';progress.textContent=`Etapa ${Math.min(n+1,mensajeStages(mensagem).length)} de ${mensajeStages(mensagem).length}`;insert.disabled=n>=mensajeStages(mensagem).length;};step.addEventListener('click',()=>{if(n<mensajeStages(mensagem).length)n++;draw();});insert.addEventListener('click',()=>{const items=mensajeStages(mensagem);if(n>=items.length)return;stRegistrarRecente(id);prepararCopiaMensagem(items[n],card,insert);n++;draw();});draw();runner.append(step,progress,insert);card.appendChild(runner);}
  });
}
function stMostrarEditor(card,pasta,mensagem,index,container){
 if(card.querySelector('.st-inline-edit'))return;
 const editor=document.createElement('div');editor.className='st-inline-edit';const title=document.createElement('input');title.value=mensagem.titulo||'';title.placeholder='Título da mensagem';const shortcut=document.createElement('input');shortcut.value=mensagem.atalho||'';shortcut.placeholder='Atalho (opcional)';const text=document.createElement('textarea');text.value=mensajeText(mensagem);text.placeholder='Texto da mensagem';const tags=document.createElement('input');tags.value=stEtiquetas(mensagem).join(', ');tags.placeholder='Etiquetas separadas por vírgula';const stages=document.createElement('textarea');stages.value=mensajeStages(mensagem).join('\n');stages.placeholder='Etapas opcionais — uma por linha';const previewButton=document.createElement('button');previewButton.type='button';previewButton.textContent='Pré-visualizar';const preview=document.createElement('pre');preview.className='st-message-preview';preview.hidden=true;const previewStatus=document.createElement('span');previewStatus.className='st-preview-status';previewButton.addEventListener('click',()=>stMostrarPrevia(text,preview,previewStatus));text.addEventListener('input',()=>{if(!preview.hidden)stMostrarPrevia(text,preview,previewStatus);});const buttons=document.createElement('div');buttons.className='st-editor-actions';const save=document.createElement('button');save.type='button';save.className='st-editor-save';save.textContent='Salvar';const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancelar';
 save.addEventListener('click',()=>{if(!text.value.trim()){text.focus();stToast('O texto da mensagem não pode ficar vazio');return;}const novoAtalho=normalizarAtalho(shortcut.value);isAtalhoUnico(pasta,index,novoAtalho,unico=>{if(!unico){shortcut.focus();alert('Esse atalho já está sendo usado.');return;}chrome.storage.local.get({estruturaPastas:{}},data=>{const all=normalizarPastas(data.estruturaPastas||{});const list=all[pasta]||[];const current=list[index];if(!current)return;stRegistrarEdicao(stIdMensagem(pasta,current),current);list[index]={...current,titulo:title.value.trim(),atalho:novoAtalho,texto:text.value.trim(),etiquetas:tags.value.split(',').map(x=>x.trim()).filter(Boolean),etapas:stages.value.split('\n').map(x=>x.trim()).filter(Boolean)};salvarDados(all,null,()=>{stToast('Mensagem atualizada');if(pasta===pastaAberta)renderizarConteudoDaPasta();else listarPastasNaTela();});});});});
 cancel.addEventListener('click',()=>editor.remove());buttons.append(previewButton,save,cancel);editor.append(title,shortcut,text,tags,stages,buttons,preview,previewStatus);card.appendChild(editor);text.focus();
}

function mensajeText(m){return m.texto||'';}
function isAtalhoUnico(pasta,indice,atalho,callback){chrome.storage.local.get({estruturaPastas:{}},data=>{const todas=normalizarPastas(data.estruturaPastas||{});const conflito=Object.entries(todas).some(([nome,lista])=>lista.some((item,i)=>!(nome===pasta&&i===indice)&&item.atalho&&normalizarAtalho(item.atalho).toLocaleLowerCase()===atalho.toLocaleLowerCase()));callback(!conflito);});}

function stRestaurarUltimaEdicao(id,pasta,index){stCarregarMeta(meta=>{const entries=meta.historico[id]||[];if(!entries.length){stToast('Não há edição anterior para desfazer');return;}chrome.storage.local.get({estruturaPastas:{}},data=>{const all=normalizarPastas(data.estruturaPastas||{}),list=all[pasta];if(!list||!list[index])return;const current=list[index],previous=entries[0];meta.historico[id]=[{timestamp:Date.now(),titulo:current.titulo||'',texto:current.texto||'',atalho:current.atalho||'',etiquetas:stEtiquetas(current),etapas:mensajeStages(current)},...entries.slice(1)].slice(0,10);list[index]={...current,...previous,id:current.id};stSalvarMeta(meta,()=>salvarDados(all,null,()=>{stToast('Última edição desfeita');if(pasta===pastaAberta)renderizarConteudoDaPasta();else listarPastasNaTela();}));});});}

function stMostrarHistorico(id,pasta,index,container){
  stCarregarMeta(meta=>{const dialog=document.getElementById('st-history');let d=dialog;if(!d){d=document.createElement('dialog');d.id='st-history';d.className='st-history';d.innerHTML='<form method="dialog"><h3>Histórico de edições</h3><select aria-label="Versão"></select><pre></pre><button value="cancel">Fechar</button><button type="button" class="st-restore">Restaurar</button></form>';document.body.appendChild(d);}
   const versions=meta.historico[id]||[];const select=d.querySelector('select');select.replaceChildren();versions.forEach((v,i)=>{const o=document.createElement('option');o.value=i;o.textContent=new Date(v.timestamp).toLocaleString();select.appendChild(o);});const show=()=>{d.querySelector('pre').textContent=versions[Number(select.value)]?`${versions[Number(select.value)].titulo}\n${versions[Number(select.value)].texto}`:'Ainda não há versões anteriores.';};select.onchange=show;show();d.querySelector('.st-restore').onclick=()=>{const v=versions[Number(select.value)];if(!v)return;chrome.storage.local.get({estruturaPastas:{}},data=>{const all=normalizarPastas(data.estruturaPastas||{});if(!all[pasta]||!all[pasta][index])return;const current=all[pasta][index];stRegistrarEdicao(stIdMensagem(pasta,current),current);all[pasta][index]={...current,...v,id:current.id};salvarDados(all,null,()=>{d.close();renderizarConteudoDaPasta();});});};d.showModal();});
}


const ST_BACKUP_VERSION = 1;
function stExportarBackup() {
  chrome.storage.local.get(null, data => {
    const backup = { app: 'SendTools', backupVersion: ST_BACKUP_VERSION, createdAt: new Date().toISOString(), data: { estruturaPastas: data.estruturaPastas || {}, ordemPastas: data.ordemPastas || [], checklistGlobal: data.checklistGlobal || null, formatoLayout: data.formatoLayout || 'grid', modoEscuro: Boolean(data.modoEscuro), temaSendTools: data.temaSendTools || 'light', paletaSendTools: 'saipos', bibliotecaPainelGeometria: data.bibliotecaPainelGeometria || null, sendtoolsBibliotecaMetaV1: data.sendtoolsBibliotecaMetaV1 || stMetaPadrao(), gatilhoExpansao: data.gatilhoExpansao || ' ', sendtoolsFonte: data.sendtoolsFonte || 14 } };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = `sendtools-backup-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    stToast('Backup exportado');
  });
}
function stImportarBackup(arquivo) {
  if (!arquivo) return;
  const reader = new FileReader();
  reader.onload = () => {
    let parsed;
    try { parsed = JSON.parse(String(reader.result || '')); } catch { return alert('O arquivo não é um JSON válido.'); }
    const data = parsed && parsed.data && parsed.app === 'SendTools' ? parsed.data : parsed;
    if (!data || typeof data !== 'object' || Array.isArray(data) || !data.estruturaPastas || typeof data.estruturaPastas !== 'object' || Array.isArray(data.estruturaPastas)) return alert('Este arquivo não parece ser um backup válido do SendTools.');
    const confirmacao = confirm('Importar este backup vai substituir as pastas e mensagens atuais do SendTools neste perfil. Deseja continuar?');
    if (!confirmacao) return;
    const pastas = normalizarPastas(data.estruturaPastas);
    const ordemPastas = obterOrdemPastas(pastas, data.ordemPastas);
    const permitidos = ['light','dark','navy','lime','berries'];
    const tema = permitidos.includes(data.temaSendTools) ? data.temaSendTools : (data.modoEscuro ? 'dark' : 'light');
    const paleta = 'saipos';
    const itens = { estruturaPastas: pastas, ordemPastas, temaSendTools: tema === 'lime' ? 'light' : tema, paletaSendTools: paleta, modoEscuro: tema === 'dark', formatoLayout: data.formatoLayout === 'lista' ? 'lista' : 'grid', sendtoolsFonte: Math.max(12,Math.min(20,Number(data.sendtoolsFonte)||14)) };
    if (data.checklistGlobal && typeof data.checklistGlobal === 'object') itens.checklistGlobal = normalizarChecklist(data.checklistGlobal);
    if (data.bibliotecaPainelGeometria && typeof data.bibliotecaPainelGeometria === 'object') itens.bibliotecaPainelGeometria = data.bibliotecaPainelGeometria;
    if (data.sendtoolsBibliotecaMetaV1 && typeof data.sendtoolsBibliotecaMetaV1 === 'object') itens.sendtoolsBibliotecaMetaV1 = data.sendtoolsBibliotecaMetaV1;
    if ([' ','Tab','Enter'].includes(data.gatilhoExpansao)) itens.gatilhoExpansao = data.gatilhoExpansao;
    chrome.storage.local.set(itens, () => { aplicarPreferenciasVisuais(tema === 'dark' ? 'dark' : 'light', paleta, false); if (dialogConfiguracoes.open) dialogConfiguracoes.close(); pastaAberta = null; renderizarTelaPrincipal(); stToast('Backup importado'); });
  };
  reader.onerror = () => alert('Não foi possível ler o arquivo selecionado.');
  reader.readAsText(arquivo);
}

function salvarDados(pastas, ordemPastas, callback) {
  const dados = { estruturaPastas: pastas };
  // Operações que só alteram mensagens não devem apagar a ordem das pastas.
  if (Array.isArray(ordemPastas)) dados.ordemPastas = ordemPastas;
  chrome.storage.local.set(dados, callback);
}

function gerarIdChecklist() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `item-${crypto.randomUUID()}`;
  }
  return `item-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function normalizarChecklist(checklist) {
  const itens = Array.isArray(checklist && checklist.itens) ? checklist.itens : [];
  return {
    titulo: checklist && typeof checklist.titulo === 'string' ? checklist.titulo : 'Nao Esquecer',
    itens: itens.map((item, indice) => ({
      id: item && typeof item.id === 'string' && item.id ? item.id : `item-${indice + 1}`,
      texto: item && typeof item.texto === 'string' ? item.texto : '',
      feito: Boolean(item && item.feito)
    }))
  };
}

function obterChecklist(callback) {
  chrome.storage.local.get({ checklistGlobal: null }, data => {
    if (data.checklistGlobal && data.checklistGlobal.itens) {
      callback(normalizarChecklist(data.checklistGlobal));
    } else {
      const padrao = { titulo: 'Nao Esquecer', itens: [] };
      chrome.storage.local.set({ checklistGlobal: padrao }, () => callback(padrao));
    }
  });
}

function salvarChecklist(checklist, callback) {
  chrome.storage.local.set({ checklistGlobal: normalizarChecklist(checklist) }, callback);
}

function editarTituloChecklist() {
  const tituloEl = document.getElementById('checklist-titulo');
  if (!tituloEl || tituloEl.dataset.edicaoConfigurada === 'true') return;
  tituloEl.dataset.edicaoConfigurada = 'true';
  tituloEl.addEventListener('click', () => {
    if (tituloEl.contentEditable === 'true') return;
    const valorAntigo = tituloEl.textContent.trim() || 'Nao Esquecer';
    tituloEl.contentEditable = 'true';
    tituloEl.classList.add('editando');
    tituloEl.focus();

    const range = document.createRange();
    range.selectNodeContents(tituloEl);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);

    let finalizado = false;
    const finalizar = () => {
      if (finalizado) return;
      finalizado = true;
      tituloEl.contentEditable = 'false';
      tituloEl.classList.remove('editando');
      const novoTitulo = tituloEl.textContent.trim() || valorAntigo;
      tituloEl.textContent = novoTitulo;
      obterChecklist(checklist => {
        checklist.titulo = novoTitulo;
        salvarChecklist(checklist);
      });
    };

    tituloEl.addEventListener('blur', finalizar, { once: true });
    tituloEl.addEventListener('keydown', evento => {
      if (evento.key === 'Enter') {
        evento.preventDefault();
        tituloEl.blur();
      }
    }, { once: true });
  });
  tituloEl.addEventListener('keydown', evento => {
    if ((evento.key === 'Enter' || evento.key === ' ') && tituloEl.contentEditable !== 'true') {
      evento.preventDefault();
      tituloEl.click();
    }
  });
}

function ativarEdicaoItemChecklist(elementoTexto, item, indice) {
  if (!elementoTexto.isConnected) return;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'item-input-editar';
  input.value = item.texto;
  input.setAttribute('aria-label', 'Texto do item');
  elementoTexto.replaceWith(input);
  input.focus();
  input.select();

  let finalizado = false;
  const finalizar = () => {
    if (finalizado) return;
    finalizado = true;
    const novoTexto = input.value.trim();
    obterChecklist(checklist => {
      if (!checklist.itens[indice]) return;
      checklist.itens[indice].texto = novoTexto || checklist.itens[indice].texto;
      salvarChecklist(checklist, renderizarChecklist);
    });
  };
  input.addEventListener('blur', finalizar, { once: true });
  input.addEventListener('keydown', evento => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      input.blur();
    }
  });
}

function renderizarChecklist() {
  const container = document.getElementById('checklist-itens');
  const botaoToggle = document.getElementById('btn-toggle-checklist');
  const conteudo = document.getElementById('checklist-conteudo');
  const tituloEl = document.getElementById('checklist-titulo');
  if (!container || !botaoToggle || !conteudo || !tituloEl || pastaAberta !== null) return;

  botaoToggle.textContent = checklistVisivel ? 'Ocultar' : 'Mostrar';
  conteudo.style.display = checklistVisivel ? 'block' : 'none';
  container.innerHTML = '';

  obterChecklist(checklist => {
    if (pastaAberta !== null) return;
    tituloEl.textContent = checklist.titulo || 'Nao Esquecer';
    if (!checklistVisivel) return;

    checklist.itens.forEach((item, index) => {
      const div = document.createElement('div');
      div.className = `item-checklist${item.feito ? ' feito' : ''}`;
      div.dataset.index = String(index);

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'item-checkbox';
      checkbox.checked = Boolean(item.feito);
      checkbox.setAttribute('aria-label', `Marcar item ${index + 1} como feito`);
      checkbox.addEventListener('change', () => {
        obterChecklist(checklistAtual => {
          if (!checklistAtual.itens[index]) return;
          checklistAtual.itens[index].feito = checkbox.checked;
          salvarChecklist(checklistAtual, renderizarChecklist);
        });
      });
      div.appendChild(checkbox);

      const texto = document.createElement('span');
      texto.className = 'item-texto';
      texto.textContent = item.texto;
      texto.title = 'Clique para editar';
      texto.addEventListener('click', () => ativarEdicaoItemChecklist(texto, item, index));
      div.appendChild(texto);

      const btnDel = document.createElement('button');
      btnDel.className = 'item-deletar';
      btnDel.type = 'button';
      btnDel.textContent = 'X';
      btnDel.title = 'Excluir item';
      btnDel.setAttribute('aria-label', `Excluir item ${index + 1}`);
      btnDel.addEventListener('click', evento => {
        evento.stopPropagation();
        obterChecklist(checklistAtual => {
          checklistAtual.itens.splice(index, 1);
          salvarChecklist(checklistAtual, renderizarChecklist);
        });
      });
      div.appendChild(btnDel);
      container.appendChild(div);
    });
  });
}

function ajustarAlturaTextarea() {
  // Resetar para a altura mínima antes de medir evita que a altura antiga fique presa.
  textarea.style.height = `${ALTURA_MINIMA_TEXTAREA}px`;
  if (textarea.value.trim().length === 0) return;
  textarea.style.height = 'auto';
  textarea.style.height = `${Math.max(textarea.scrollHeight, ALTURA_MINIMA_TEXTAREA)}px`;
}

function limparBusca() {
  campoBusca.value = '';
}

function cancelarEdicao() {
  indiceEdicao = null;
  campoTitulo.value = '';
  campoAtalho.value = '';
  textarea.value = '';
  ajustarAlturaTextarea();
  document.getElementById('btn-salvar-mensagem').innerText = 'Salvar Nesta Pasta';
}

let temaSendTools = 'light';
function aplicarPreferenciasVisuais(aparencia, _paleta = null, persistir = true) {
  temaSendTools = aparencia === 'dark' ? 'dark' : 'light';
  document.body.dataset.sendtoolsAppearance = temaSendTools;
  document.body.classList.toggle('modo-escuro', temaSendTools === 'dark');
  document.body.style.colorScheme = temaSendTools === 'dark' ? 'dark' : 'light';
  const modo = document.getElementById('aparencia-sendtools');
  if (modo) modo.value = temaSendTools;
  modoEscuro = temaSendTools === 'dark';
  if (persistir) chrome.storage.local.set({ temaSendTools, modoEscuro });
}
function aplicarTemaSendTools(tema, persistir = true) { aplicarPreferenciasVisuais(tema, null, persistir); }

function aplicarModoEscuro(ativado) {
  modoEscuro = Boolean(ativado);
  document.body.classList.toggle('modo-escuro', modoEscuro);
  const botao = document.getElementById('btn-modo-escuro');
  botao.textContent = modoEscuro ? 'Claro' : 'Escuro';
  botao.setAttribute('aria-label', modoEscuro ? 'Voltar ao modo claro' : 'Ativar modo escuro');
  botao.title = modoEscuro ? 'Voltar ao modo claro' : 'Ativar modo escuro';
}

function mostrarAbaBiblioteca() {
  document.body.classList.remove('mostrar-atualizacoes');
  document.getElementById('aba-biblioteca').classList.add('ativa');
  document.getElementById('aba-biblioteca').setAttribute('aria-selected', 'true');
  document.getElementById('aba-atualizacoes').classList.remove('ativa');
  document.getElementById('aba-atualizacoes').setAttribute('aria-selected', 'false');
}

function mostrarAbaAtualizacoes() {
  document.body.classList.add('mostrar-atualizacoes');
  document.getElementById('aba-biblioteca').classList.remove('ativa');
  document.getElementById('aba-biblioteca').setAttribute('aria-selected', 'false');
  document.getElementById('aba-atualizacoes').classList.add('ativa');
  document.getElementById('aba-atualizacoes').setAttribute('aria-selected', 'true');
}

const stGuiaPassos=[
 {titulo:'Organize suas mensagens',descricao:'A Biblioteca é o ponto de partida. Crie uma pasta para separar mensagens por assunto e use a busca quando precisar encontrar uma.',alvo:'#nome-pasta',acao:'Na Biblioteca, use <strong>+ Pasta</strong> para criar uma pasta. Depois clique nela para abrir.',dica:'Você pode arrastar as pastas para reorganizar. A busca global no topo procura em todas as pastas.'},
 {titulo:'Crie sua primeira mensagem',descricao:'Cadastre o texto que você usa com frequência. O atalho é opcional para mensagens inseridas pelo painel.',alvo:'#btn-mensagem-rapida',acao:'Clique em <strong>+ Rápida</strong>, escolha a pasta, escreva título e mensagem e salve.',dica:'Exemplo de atalho: <code>/saudacao</code>. Você pode adicionar campos como <code>{{nome}}</code> e pré-visualizar.'},
 {titulo:'Insira pelo painel',descricao:'Para inserir uma mensagem pronta, primeiro coloque o cursor no campo de texto do site.',alvo:'.card',acao:'Abra um cartão e clique em <strong>Inserir mensagem</strong>. Se a mensagem tiver campos, preencha-os e confirme.',dica:'O botão − recolhe o painel no círculo; × fecha. O painel pode ser movido e redimensionado.'},
 {titulo:'Ative atalhos só nos sites desejados',descricao:'A expansão automática requer permissão por domínio. Você controla cada site e pode revogar depois.',alvo:'#btn-ativar-site',acao:'Na Biblioteca, clique em <strong>Ativar neste site</strong> e confirme a permissão do Chrome.',dica:'Depois digite o atalho no campo do site e use o gatilho configurado. A expansão pode ser desfeita pelo aviso temporário.'},
 {titulo:'Ajuste os atalhos',descricao:'Escolha qual tecla confirma a expansão e confira conflitos antes de salvar novos atalhos.',alvo:'#st-abrir-atalhos',acao:'Clique em <strong>⌨ Preferências de atalhos</strong> para escolher Espaço, Tab ou Enter e testar um atalho.',dica:'O indicador de conflito aparece enquanto você edita uma mensagem.'},
 {titulo:'Personalize aparência e proteja seus dados',descricao:'Escolha entre claro off-white e escuro azul. Faça backups antes de importar dados.',alvo:'#st-abrir-config',acao:'Abra <strong>⚙ Configurações</strong> e, em Aparência, selecione Claro ou Escuro. O tema é salvo automaticamente.',dica:'Use Exportar backup para salvar uma cópia JSON; Importar substitui os dados atuais após confirmação.'}
];
let stGuiaIndice=0;
function stGuiaLimparDestaque(){document.querySelectorAll('.st-guide-highlight').forEach(el=>el.classList.remove('st-guide-highlight'));}
function stGuiaRenderizar(){const d=document.getElementById('dialog-tutorial');if(!d)return;const step=stGuiaPassos[stGuiaIndice];document.getElementById('st-guide-step-label').textContent=`Passo ${stGuiaIndice+1} de ${stGuiaPassos.length}`;document.getElementById('st-guide-progress-fill').style.width=`${((stGuiaIndice+1)/stGuiaPassos.length)*100}%`;document.getElementById('titulo-tutorial').textContent=step.titulo;document.getElementById('st-guide-description').textContent=step.descricao;document.getElementById('st-guide-action').innerHTML=step.acao;document.getElementById('st-guide-tip').innerHTML=step.dica;document.getElementById('st-guide-back').disabled=stGuiaIndice===0;document.getElementById('st-guide-next').textContent=stGuiaIndice===stGuiaPassos.length-1?'Concluir':'Próximo';stGuiaLimparDestaque();const target=document.querySelector(step.alvo);if(target){target.classList.add('st-guide-highlight');target.scrollIntoView({block:'nearest',behavior:'smooth'});}}
function abrirTutorial(){const d=document.getElementById('dialog-tutorial');stGuiaIndice=0;stGuiaRenderizar();if(d&&!d.open)d.showModal();}
function concluirTutorial(){const d=document.getElementById('dialog-tutorial');if(d&&d.open)d.close();stGuiaLimparDestaque();chrome.storage.local.set({tutorialInicialConcluido:true});}

function configurarBotoesLayout() {
  const btnGrid = document.getElementById('visualizar-grid');
  const btnLista = document.getElementById('visualizar-lista');
  const container = document.getElementById('container-pastas');
  btnGrid.classList.toggle('ativo', modoVisualizacao === "grid");
  btnLista.classList.toggle('ativo', modoVisualizacao === "lista");
  container.className = `container-pastas-dinamico modo-${modoVisualizacao}`;
}

function mudarLayout(tipo) {
  modoVisualizacao = tipo;
  chrome.storage.local.set({ formatoLayout: tipo }, () => {
    configurarBotoesLayout();
    listarPastasNaTela();
  });
}

function removerFeedbackDrag() {
  document.querySelectorAll('.arrastando, .destino-arrasto').forEach(elemento => {
    elemento.classList.remove('arrastando', 'destino-arrasto');
  });
}

function configurarDragMensagem(card, indice) {
  const alca = card.querySelector('.alca-arrasto');
  alca.addEventListener('dragstart', evento => {
    mensagemEmArrasto = indice;
    evento.dataTransfer.effectAllowed = 'move';
    evento.dataTransfer.setData('text/plain', String(indice));
    card.classList.add('arrastando');
  });
  alca.addEventListener('dragend', () => {
    mensagemEmArrasto = null;
    removerFeedbackDrag();
  });

  card.addEventListener('dragover', evento => {
    if (mensagemEmArrasto === null) return;
    evento.preventDefault();
    evento.dataTransfer.dropEffect = 'move';
    card.classList.add('destino-arrasto');
  });
  card.addEventListener('dragleave', evento => {
    if (!card.contains(evento.relatedTarget)) card.classList.remove('destino-arrasto');
  });
  card.addEventListener('drop', evento => {
    evento.preventDefault();
    card.classList.remove('destino-arrasto');
    const indiceDestino = Number(card.dataset.index);
    if (Number.isInteger(mensagemEmArrasto) && Number.isInteger(indiceDestino)) {
      reordenarMensagem(mensagemEmArrasto, indiceDestino, evento.clientY, card);
    }
    mensagemEmArrasto = null;
    removerFeedbackDrag();
  });
}

function reordenarMensagem(indiceOrigem, indiceDestino, posicaoY, cardDestino) {
  if (indiceOrigem === indiceDestino) return;
  chrome.storage.local.get({ estruturaPastas: {} }, data => {
    const pastas = normalizarPastas(data.estruturaPastas || {});
    if (!pastas[pastaAberta]) return;
    const mensagens = pastas[pastaAberta];
    const destinoDepois = posicaoY > cardDestino.getBoundingClientRect().top + cardDestino.offsetHeight / 2;
    let indiceInsercao = indiceDestino + (destinoDepois ? 1 : 0);
    const ordemIndices = mensagens.map((_, indice) => indice);
    const [mensagem] = mensagens.splice(indiceOrigem, 1);
    ordemIndices.splice(indiceOrigem, 1);
    if (indiceOrigem < indiceInsercao) indiceInsercao -= 1;
    indiceInsercao = Math.max(0, Math.min(indiceInsercao, mensagens.length));
    mensagens.splice(indiceInsercao, 0, mensagem);
    ordemIndices.splice(indiceInsercao, 0, indiceOrigem);
    mensagensExpandidas = new Set(
      [...mensagensExpandidas]
        .map(indice => ordemIndices.indexOf(indice))
        .filter(indice => indice >= 0)
    );
    salvarDados(pastas, null, () => renderizarConteudoDaPasta());
  });
}

function configurarDragPasta(box, nomePasta) {
  const alca = box.querySelector('.pasta-arrasto');
  alca.addEventListener('dragstart', evento => {
    pastaEmArrasto = nomePasta;
    evento.dataTransfer.effectAllowed = 'move';
    evento.dataTransfer.setData('text/plain', nomePasta);
    box.classList.add('arrastando');
  });
  alca.addEventListener('dragend', () => {
    pastaEmArrasto = null;
    removerFeedbackDrag();
  });

  box.addEventListener('dragover', evento => {
    if (pastaEmArrasto === null || pastaEmArrasto === nomePasta) return;
    evento.preventDefault();
    evento.dataTransfer.dropEffect = 'move';
    box.classList.add('destino-arrasto');
  });
  box.addEventListener('dragleave', evento => {
    if (!box.contains(evento.relatedTarget)) box.classList.remove('destino-arrasto');
  });
  box.addEventListener('drop', evento => {
    evento.preventDefault();
    box.classList.remove('destino-arrasto');
    if (pastaEmArrasto !== null && pastaEmArrasto !== nomePasta) {
      reordenarPasta(pastaEmArrasto, nomePasta, evento.clientY, box);
    }
    pastaEmArrasto = null;
    removerFeedbackDrag();
  });
}

function reordenarPasta(nomeOrigem, nomeDestino, posicaoY, boxDestino) {
  chrome.storage.local.get({ estruturaPastas: {}, ordemPastas: [] }, data => {
    const pastas = normalizarPastas(data.estruturaPastas || {});
    const ordem = obterOrdemPastas(pastas, data.ordemPastas);
    const origem = ordem.indexOf(nomeOrigem);
    const destino = ordem.indexOf(nomeDestino);
    if (origem < 0 || destino < 0) return;

    const inserirDepois = posicaoY > boxDestino.getBoundingClientRect().top + boxDestino.offsetHeight / 2;
    let indiceInsercao = destino + (inserirDepois ? 1 : 0);
    const [pasta] = ordem.splice(origem, 1);
    if (origem < indiceInsercao) indiceInsercao -= 1;
    ordem.splice(Math.max(0, Math.min(indiceInsercao, ordem.length)), 0, pasta);
    salvarDados(pastas, ordem, listarPastasNaTela);
  });
}

function normalizarAtalho(valor) {
  const texto = String(valor || '').trim();
  if (!texto) return '';
  const atalho = texto.startsWith('/') ? texto : `/${texto}`;
  return /^\/[a-z0-9_-]+$/i.test(atalho) ? atalho : '';
}

function idRegistroSite() {
  return `atalhos-${padraoPermissaoSite.replace(/[^a-z0-9_-]/gi, '-')}`;
}

let sendtoolsAtalhoAtivoNestaAba = false;

async function atualizarEstadoAtalhosSite() {
  const botao=document.getElementById('btn-ativar-site');
  const rotulo=document.getElementById('site-atual');
  if(!origemSite||!padraoPermissaoSite||!Number.isInteger(tabIdAtual)){
    rotulo.textContent='Abra SendTools pelo ícone dentro do site para ativar atalhos.';
    botao.disabled=true;botao.textContent='Indisponível';return;
  }
  rotulo.textContent=`Atalhos em: ${origemSite.hostname}`;
  try{
    const id=idRegistroSite();
    const granted=await chrome.permissions.contains({origins:[padraoPermissaoSite]});
    const registrations=granted?await chrome.scripting.getRegisteredContentScripts({ids:[id]}):[];
    const enabled=granted&&(registrations.length>0||sendtoolsAtalhoAtivoNestaAba);
    botao.disabled=false;botao.setAttribute('aria-pressed',String(enabled));
    botao.textContent=enabled?(registrations.length?'Desativar atalhos':'Ativos nesta aba'):'Ativar neste site';
    botao.title=enabled?`Atalhos habilitados em ${origemSite.hostname}`:`Solicitar permissão para ${origemSite.hostname}`;
  }catch(error){console.warn('SendTools: erro ao consultar permissão/registro',error);botao.disabled=false;botao.textContent=sendtoolsAtalhoAtivoNestaAba?'Ativos nesta aba':'Ativar neste site';botao.setAttribute('aria-pressed',String(sendtoolsAtalhoAtivoNestaAba));}
}

async function alternarAtalhosSite() {
  if(!origemSite||!padraoPermissaoSite||!Number.isInteger(tabIdAtual)){
    alert('Abra SendTools pelo ícone da extensão dentro da página do site que deseja configurar.');return;
  }
  const botao=document.getElementById('btn-ativar-site');
  const enabled=botao.getAttribute('aria-pressed')==='true';
  botao.disabled=true;
  if(!enabled){
    // Request optional host permission directly in response to this button click.
    let granted=false;
    try{granted=await chrome.permissions.request({origins:[padraoPermissaoSite]});}
    catch(error){botao.disabled=false;alert(`O Chrome não conseguiu abrir a permissão para ${origemSite.hostname}: ${error.message||error}`);return;}
    if(!granted){botao.disabled=false;stToast(`Permissão não concedida para ${origemSite.hostname}`);return;}
    let registrationError=null;
    const id=idRegistroSite();
    try{
      const old=await chrome.scripting.getRegisteredContentScripts({ids:[id]});
      if(old.length)await chrome.scripting.unregisterContentScripts({ids:[id]});
      await chrome.scripting.registerContentScripts([{id,matches:[padraoPermissaoSite],js:['shortcut-content.js'],runAt:'document_idle',persistAcrossSessions:true}]);
    }catch(error){registrationError=error;console.warn('SendTools: registro persistente indisponível; tentando apenas a aba atual.',error);}
    try{
      // Inject into the currently opened page immediately; do not leave the user with only a registered future script.
      await chrome.scripting.executeScript({target:{tabId:tabIdAtual},files:['shortcut-content.js']});
      sendtoolsAtalhoAtivoNestaAba=true;
      if(registrationError){botao.disabled=false;botao.setAttribute('aria-pressed','true');botao.textContent='Ativos nesta aba';stToast('Atalhos ativos nesta aba. Recarregue para usar em novas páginas.');return;}
      stToast(`Atalhos ativados em ${origemSite.hostname}`);
    }catch(error){
      sendtoolsAtalhoAtivoNestaAba=false;
      try{await chrome.permissions.remove({origins:[padraoPermissaoSite]});}catch{}
      botao.disabled=false;
      const detail=error&&error.message?error.message:String(error);
      alert(`Permissão concedida, mas o Chrome não conseguiu instalar os atalhos em ${origemSite.hostname}: ${detail}`);
      return;
    }
  }else{
    try{await chrome.tabs.sendMessage(tabIdAtual,{tipo:'desativar-atalhos'});}catch{}
    const id=idRegistroSite();
    try{const registrations=await chrome.scripting.getRegisteredContentScripts({ids:[id]});if(registrations.length)await chrome.scripting.unregisterContentScripts({ids:[id]});}catch(error){console.warn('SendTools: falha removendo registro persistente',error);}
    try{await chrome.permissions.remove({origins:[padraoPermissaoSite]});}catch(error){console.warn('SendTools: falha removendo permissão',error);}
    sendtoolsAtalhoAtivoNestaAba=false;
    stToast(`Atalhos desativados em ${origemSite.hostname}`);
  }
  botao.disabled=false;await atualizarEstadoAtalhosSite();
}

function renderizarTelaPrincipal() {
  const btnVoltar = document.getElementById('btn-voltar');
  const titulo = document.getElementById('titulo-pagina');
  const telaPastas = document.getElementById('tela-pastas');
  const telaInterna = document.getElementById('tela-interna-pasta');

  if (pastaAberta === null) {
    limparBusca();
    campoBuscaPastas.value = '';
    btnVoltar.style.display = "none";
    titulo.innerText = "Minhas Pastas";
    telaPastas.style.display = "block";
    telaInterna.style.display = "none";
    listarPastasNaTela();
    // A checklist existe apenas na tela principal; a lista de pastas e a checklist
    // são renderizadas em paralelo para manter a atualização independente.
    renderizarChecklist();
  } else {
    limparBusca();
    campoBuscaPastas.value = '';
    btnVoltar.style.display = "block";
    titulo.innerText = `Pasta: ${pastaAberta}`;
    telaPastas.style.display = "none";
    telaInterna.style.display = "block";
    document.querySelector('.bloco-criar-mensagem').style.display = "block";
    document.getElementById('container-mensagens').style.display = "flex";
    renderizarConteudoDaPasta();
  }
}

function listarPastasNaTela() {
  chrome.storage.local.get({ estruturaPastas: null, ordemPastas: [] }, data => {
    let pastas = data.estruturaPastas;
    if (!pastas || Object.keys(pastas).length === 0) {
      pastas = { "Geral": [], "Boas-vindas": [], "Cadastro": [] };
    }
    pastas = normalizarPastas(pastas);
    const ordem = obterOrdemPastas(pastas, data.ordemPastas);
    const dadosPrecisamSerSalvos = JSON.stringify(pastas) !== JSON.stringify(data.estruturaPastas) || JSON.stringify(ordem) !== JSON.stringify(data.ordemPastas);
    if (dadosPrecisamSerSalvos) salvarDados(pastas, ordem);

    const container = document.getElementById('container-pastas');
    const termoBusca = campoBuscaPastas.value.trim().toLocaleLowerCase();
    stRenderizarEtiquetas(pastas);
    document.body.classList.toggle('pastas-compactas', sendtoolsPastasCompactas);
    if (termoBusca || sendtoolsFiltroAtivo !== 'all' || sendtoolsTagAtiva) {
      container.className = 'container-pastas-dinamico modo-grid';
      container.replaceChildren();
      const status = document.createElement('div'); status.className = 'st-quick-view'; status.textContent = termoBusca ? 'Resultados da busca em todas as mensagens' : sendtoolsFiltroAtivo === 'favorites' ? 'Mensagens favoritas' : sendtoolsFiltroAtivo === 'recent' ? 'Mensagens recentes' : 'Mensagens por etiqueta'; container.appendChild(status);
      const host=document.createElement('div'); host.className='container-pastas-dinamico resultados-busca'; host.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:5px'; container.appendChild(host);
      stCarregarMeta(meta=>{const resultados=[];ordem.forEach(nome=>(pastas[nome]||[]).forEach((m,i)=>{const q=`${m.titulo||''} ${m.texto||''} ${m.atalho||''}`.toLocaleLowerCase();if((!termoBusca||q.includes(termoBusca))&&stFiltrarMensagem(nome,m,meta))resultados.push({nome,m,i});}));
        if(!resultados.length){const vazio=document.createElement('div');vazio.className='st-empty';vazio.textContent='Nenhuma mensagem encontrada.';host.appendChild(vazio);return;}
        resultados.forEach(({nome,m,i})=>{const c=document.createElement('article');c.className='card resultado-mensagem';const title=document.createElement('strong');title.textContent=m.titulo||obterResumo(m)||'Mensagem sem título';const path=document.createElement('div');path.className='resultado-pasta';path.textContent=nome;const body=document.createElement('div');body.className='texto-layout';body.textContent=m.texto||'';const actions=document.createElement('div');actions.className='acoes-mensagem';const copy=document.createElement('button');copy.type='button';copy.className='btn-copiar';copy.textContent='Inserir mensagem';copy.addEventListener('click',()=>{stRegistrarRecente(stIdMensagem(nome,m));prepararCopiaMensagem(m.texto||'',c,copy);});const edit=document.createElement('button');edit.type='button';edit.textContent='Abrir pasta';edit.addEventListener('click',()=>{pastaAberta=nome;renderizarTelaPrincipal();});actions.append(copy,edit);c.append(title,path,body,actions);host.appendChild(c);stAdicionarAcao(c,nome,m,i,host);});
      });return;
    }
    const pastasFiltradas = ordem.filter(nomePasta => {
      if (!termoBusca) return true;
      // 1. Nome da pasta corresponde
      if (nomePasta.toLocaleLowerCase().includes(termoBusca)) return true;
      // 2. Alguma mensagem dentro da pasta corresponde (título ou texto)
      const mensagens = pastas[nomePasta] || [];
      return mensagens.some(msg => {
        const titulo = (msg.titulo || '').toLocaleLowerCase();
        const texto = (msg.texto || '').toLocaleLowerCase();
        return titulo.includes(termoBusca) || texto.includes(termoBusca);
      });
    });
    container.innerHTML = '';
    configurarBotoesLayout();

    if (termoBusca) {
      container.className = 'container-pastas-dinamico modo-lista resultados-busca';
      container.style.display = 'flex';
      const resultados = [];
      ordem.forEach(nomePasta => {
        (pastas[nomePasta] || []).forEach((mensagem, indice) => {
          const titulo = mensagem.titulo || '';
          const texto = mensagem.texto || '';
          const atalho = mensagem.atalho || '';
          const campos = [...new Set([...texto.matchAll(/\{\{(.*?)\}\}/g)].map(m => m[1].trim()).filter(Boolean))];
          const textoIndexavel = `${titulo}\n${texto.replace(/\{\{(.*?)\}\}/g, '$1')}\n${atalho}`.toLocaleLowerCase();
          if (textoIndexavel.includes(termoBusca)) resultados.push({ nomePasta, mensagem, indice, titulo, texto, atalho, campos });
        });
      });

      const status = document.createElement('div');
      status.className = 'status-busca-global';
      status.textContent = resultados.length === 1 ? '1 mensagem encontrada' : `${resultados.length} mensagens encontradas`;
      container.appendChild(status);

      resultados.forEach(resultado => {
        const card = document.createElement('article');
        card.className = 'card resultado-mensagem';
        const topo = document.createElement('div');
        topo.className = 'resultado-cabecalho';
        const titulo = document.createElement('strong');
        titulo.className = 'resultado-titulo';
        titulo.textContent = resultado.titulo || obterResumo(resultado.mensagem) || 'Mensagem sem título';
        topo.appendChild(titulo);
        if (resultado.atalho) {
          const tag = document.createElement('span');
          tag.className = 'atalho-tag';
          tag.textContent = resultado.atalho;
          topo.appendChild(tag);
        }
        const pasta = document.createElement('span');
        pasta.className = 'resultado-pasta';
        pasta.textContent = resultado.nomePasta;
        const corpo = document.createElement('div');
        corpo.className = 'texto-layout resultado-texto';
        criarCampoTexto(resultado.texto, corpo);
        const acoes = document.createElement('div');
        acoes.className = 'acoes-mensagem';
        const copiar = document.createElement('button');
        copiar.type = 'button';
        copiar.className = 'btn-copiar';
        copiar.textContent = 'Copiar';
        copiar.title = 'Copiar o texto da mensagem para a área de transferência';
        copiar.addEventListener('click', () => stCopiarParaClipboard(resultado.texto, copiar));
        const inserir = document.createElement('button');
        inserir.type = 'button';
        inserir.className = 'btn-inserir';
        inserir.textContent = resultado.campos.length ? 'Preencher e inserir' : 'Inserir';
        inserir.title = 'Inserir no campo de texto ativo';
        inserir.addEventListener('click', () => prepararCopiaMensagem(resultado.texto, card, inserir, 'inserir'));
        const abrir = document.createElement('button');
        abrir.type = 'button';
        abrir.className = 'btn-editar';
        abrir.textContent = 'Abrir pasta';
        abrir.addEventListener('click', () => {
          cancelarEdicao();
          mensagensExpandidas.clear();
          pastaAberta = resultado.nomePasta;
          renderizarTelaPrincipal();
          campoBusca.value = termoBusca;
          renderizarConteudoDaPasta();
        });
        acoes.append(copiar, inserir, abrir);
        card.append(topo, pasta, corpo, acoes);
        container.appendChild(card);
      });
      return;
    }

    container.className = `container-pastas-dinamico modo-${modoVisualizacao}`;
    container.style.display = '';
    document.body.classList.toggle('pastas-compactas', sendtoolsPastasCompactas);
    ordem.forEach(nomePasta => {
      const box = document.createElement('div');
      box.className = 'pasta-visual';
      box.innerHTML = '<span class="pasta-arrasto" draggable="true" title="Arrastar para reordenar" aria-label="Alça para reordenar">⠿</span><span class="nome-pasta-visual"></span><button class="btn-deletar" type="button">X</button>';
      const nomeEl=box.querySelector('.nome-pasta-visual');nomeEl.textContent=sendtoolsPastasCompactas?nomePasta.trim().split(/\s+/).map(x=>x[0]).join('').slice(0,3).toLocaleUpperCase():nomePasta;box.title=nomePasta;box.setAttribute('aria-label',nomePasta);
      configurarDragPasta(box, nomePasta);

      box.addEventListener('click', evento => {
        if (evento.target.closest('.btn-deletar') || evento.target.closest('.pasta-arrasto')) return;
        cancelarEdicao();
        mensagensExpandidas.clear();
        checklistVisivel = false;
        pastaAberta = nomePasta;
        renderizarTelaPrincipal();
      });
      box.querySelector('.btn-deletar').addEventListener('click', () => {
        if (!confirm(`Deseja apagar a pasta "${nomePasta}" e todas as mensagens dela?`)) return;
        const novaOrdem = ordem.filter(nome => nome !== nomePasta);
        delete pastas[nomePasta];
        salvarDados(pastas, novaOrdem, renderizarTelaPrincipal);
      });
      container.appendChild(box);
    });
  });
}

function obterResumo(mensagem) {
  if (mensagem.titulo) return mensagem.titulo;
  const texto = mensagem.texto || '';
  const limpo = texto.replace(/\{\{.*?\}\}/g, '').trim();
  return limpo.length > 60 ? `${limpo.substring(0, 60)}...` : limpo;
}

function criarCampoTexto(texto, container) {
  const fragmento = document.createDocumentFragment();
  const marcador = /\{\{(.*?)\}\}/g;
  let inicio = 0;
  let correspondencia;
  while ((correspondencia = marcador.exec(texto)) !== null) {
    fragmento.appendChild(document.createTextNode(texto.slice(inicio, correspondencia.index)));
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'campo-preencher';
    input.dataset.original = correspondencia[1];
    input.placeholder = correspondencia[1];
    fragmento.appendChild(input);
    inicio = correspondencia.index + correspondencia[0].length;
  }
  fragmento.appendChild(document.createTextNode(texto.slice(inicio)));
  container.appendChild(fragmento);
}

function preencherListaPastasRapida(pastas, ordem) {
  const select = document.getElementById('rapida-pasta');
  select.innerHTML = '';
  ordem.forEach(nome => {
    const opcao = document.createElement('option');
    opcao.value = nome;
    opcao.textContent = nome;
    select.appendChild(opcao);
  });
  if (pastaAberta !== null && ordem.includes(pastaAberta)) select.value = pastaAberta;
}

function abrirDialogoMensagemRapida() {
  chrome.storage.local.get({ estruturaPastas: null, ordemPastas: [] }, data => {
    let pastas = normalizarPastas(data.estruturaPastas || {});
    if (Object.keys(pastas).length === 0) pastas = { 'Geral': [], 'Boas-vindas': [], 'Cadastro': [] };
    const ordem = obterOrdemPastas(pastas, data.ordemPastas);
    preencherListaPastasRapida(pastas, ordem);
    if (JSON.stringify(pastas) !== JSON.stringify(data.estruturaPastas || {})) salvarDados(pastas, ordem);
    document.getElementById('form-rapida').reset();
    preencherListaPastasRapida(pastas, ordem);
    dialogRapida.showModal();
    document.getElementById('rapida-titulo').focus();
  });
}

let stUndoToken=null;
function stInserirNaPaginaAtiva(texto){const tabId=Number(new URLSearchParams(location.search).get('tabId'));if(!Number.isInteger(tabId)){stToast('Abra o SendTools pelo ícone da extensão para inserir');return;}chrome.tabs.sendMessage(tabId,{tipo:'sendtools-inserir-texto',texto},r=>{if(chrome.runtime.lastError||!r||!r.ok){stToast('Clique primeiro no campo de destino');return;}stUndoToken=r.undo;stMostrarDesfazer(r.undo);});}
function stMostrarDesfazer(undo){if(!undo)return;let toast=document.getElementById('st-undo-toast');if(!toast){toast=document.createElement('div');toast.id='st-undo-toast';toast.className='st-undo-toast';const label=document.createElement('span');label.textContent='Mensagem inserida';const button=document.createElement('button');button.type='button';button.textContent='Desfazer';toast.append(label,button);document.body.appendChild(toast);}toast.querySelector('button').onclick=()=>{const tabId=Number(new URLSearchParams(location.search).get('tabId'));chrome.tabs.sendMessage(tabId,{tipo:'sendtools-desfazer',undo},r=>{if(!chrome.runtime.lastError&&r&&r.ok)stToast('Inserção desfeita');else stToast('Não foi possível desfazer: o campo mudou');toast.remove();});};clearTimeout(toast.timer);toast.timer=setTimeout(()=>toast.remove(),10000);}
function stCopiarParaClipboard(texto,botao=null){
  const feedback=()=>{if(!botao)return;const original=botao.textContent;botao.textContent='Copiado';setTimeout(()=>{if(boton.isConnected)boton.textContent=original;},1300);};
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(texto).then(feedback).catch(()=>stCopiarAlternativo(texto,botao));}else stCopiarAlternativo(texto,botao);
}
function stCopiarAlternativo(texto,botao){const area=document.createElement('textarea');area.value=texto;area.style.cssText='position:fixed;left:-9999px;top:0';document.body.appendChild(area);area.select();let ok=false;try{ok=document.execCommand('copy');}catch{}area.remove();if(ok){if(botao){const old=botao.textContent;botao.textContent='Copiado';setTimeout(()=>{if(botao.isConnected)botao.textContent=old;},1300);}}else stToast('Não foi possível copiar a mensagem.');}
function copiarTextoFinal(texto,botao=null){stCopiarParaClipboard(texto,botao);}



function stGerarPreviaTexto(texto){let indice=0;return String(texto||'').replace(/\{\{(.*?)\}\}/g,(all,n)=>{const p=stInterpretarMarcador(n,indice++);if(p.tipo==='auto')return stResolverMarcador(n,'');if(p.tipo==='opcoes')return p.opcoes.length?`⟨${p.opcoes.join(' / ')}⟩`:`⟨${p.nome}⟩`;if(p.valorPadrao)return p.valorPadrao;return p.obrigatorio?`⟨${p.nome}⟩`:'';});}
function stMostrarPrevia(textareaEl,previewEl,statusEl){const raw=textareaEl.value.trim();if(!raw){previewEl.hidden=true;previewEl.textContent='';statusEl.textContent='Digite uma mensagem para visualizar.';return;}previewEl.textContent=stGerarPreviaTexto(raw);previewEl.hidden=false;statusEl.textContent='Prévia aproximada. Campos entre ⟨ ⟩ serão solicitados ao inserir.';}


function stSugestoesCampo(campo,control,scope){
 if(!campo||!control||campo.tipo==='opcoes'||campo.tipo==='auto')return;
 const host=document.createElement('div');host.className='st-field-suggestions';host.setAttribute('aria-label',`Sugestões salvas para ${campo.nome}`);
 const values=new Set();if(campo.valorPadrao)values.add(campo.valorPadrao);
 if(scope){scope.querySelectorAll('.campo-preencher').forEach(el=>{if((el.dataset.original||'').trim().toLowerCase()===campo.nome.toLowerCase()&&el.value.trim())values.add(el.value.trim());});}
 [...values].slice(0,4).forEach(value=>{const b=document.createElement('button');b.type='button';b.textContent=value;b.title='Usar sugestão nesta mensagem';b.addEventListener('mousedown',e=>e.preventDefault());b.addEventListener('click',()=>{control.value=value;control.dispatchEvent(new Event('input',{bubbles:true}));control.focus();});host.appendChild(b);});
 if(host.childElementCount)control.insertAdjacentElement('afterend',host);
}

function prepararCopiaMensagem(texto,card,botaoCopia=null,modo="copiar"){
 const reM=/\{\{(.*?)\}\}/g,marks=[...texto.matchAll(reM)],fields=marks.map((m,i)=>stInterpretarMarcador(m[1],i)).filter(x=>x.tipo!=='auto');
 if(!fields.length){const final=texto.replace(reM,(m,n)=>stResolverMarcador(n,''));if(modo==='inserir')stInserirNaPaginaAtiva(final);else stCopiarParaClipboard(final,botaoCopia||card);return;}
 const wrap=document.getElementById('campos-copiar'),form=document.getElementById('form-copiar'),status=document.getElementById('status-copiar');wrap.replaceChildren();status.textContent='';
 fields.forEach((f,i)=>{const label=document.createElement('label');label.className='dialog-campo';label.textContent=f.nome||'Campo';let el;if(f.tipo==='opcoes'){el=document.createElement('select');const first=document.createElement('option');first.value='';first.textContent=f.obrigatorio?'Selecione uma opção':'Não preencher';el.appendChild(first);f.opcoes.forEach(x=>{const o=document.createElement('option');o.value=x;o.textContent=x;el.appendChild(o);});}else{el=document.createElement('input');el.type='text';el.value=f.valorPadrao||'';el.placeholder=f.valorPadrao?`Padrão: ${f.valorPadrao}`:f.obrigatorio?`Digite ${f.nome}`:'Opcional';}el.dataset.stkey=f.chave;el.autocomplete='off';if(f.obrigatorio)el.required=true;label.appendChild(el);wrap.appendChild(label);stSugestoesCampo(f,el,card);if(i===0)setTimeout(()=>el.focus(),0);});
 if(form.dataset.enterSubmitBound!=='true'){form.dataset.enterSubmitBound='true';form.addEventListener('keydown',event=>{if(event.key!=='Enter'||event.isComposing)return;const field=event.target;if(field instanceof HTMLTextAreaElement&&!event.ctrlKey&&!event.metaKey)return;if(field instanceof HTMLInputElement||field instanceof HTMLSelectElement||field instanceof HTMLTextAreaElement){event.preventDefault();event.stopPropagation();form.requestSubmit();}});}
 form.onsubmit=e=>{e.preventDefault();const vals=new Map([...wrap.querySelectorAll('[data-stkey]')].map(x=>[x.dataset.stkey,x.value.trim()]));let k=0;const result=texto.replace(reM,(all,n)=>{const f=stInterpretarMarcador(n,k++);return f.tipo==='auto'?stResolverMarcador(n,''):vals.get(f.chave)||f.valorPadrao||'';});if(modo==='inserir'){stInserirNaPaginaAtiva(result);status.textContent='Inserindo no campo ativo.';}else{stCopiarParaClipboard(result,botaoCopia||card);status.textContent='Copiado para a área de transferência.';}setTimeout(()=>{if(dialogCopiar.open)dialogCopiar.close();},500);};dialogCopiar.showModal();
}

function renderizarConteudoDaPasta() {
  chrome.storage.local.get({ estruturaPastas: {} }, data => {
    const container = document.getElementById('container-mensagens');
    container.innerHTML = '';
    const pastas = normalizarPastas(data.estruturaPastas || {});
    const mensagensDaPasta = pastas[pastaAberta] || [];
    const termoBusca = campoBusca.value.trim().toLocaleLowerCase();
    stCarregarMeta(meta => {
    mensagensDaPasta.forEach((mensagem, index) => {
      if (!stFiltrarMensagem(pastaAberta, mensagem, meta)) return;
      const titulo = mensagem.titulo || '';
      const texto = mensagem.texto || '';
      const corresponde = !termoBusca || `${titulo}\n${texto}`.toLocaleLowerCase().includes(termoBusca);
      if (!corresponde) return;

      const card = document.createElement('div');
      card.className = 'card';
      card.dataset.index = String(index);
      card.innerHTML = '<span class="alca-arrasto" draggable="true" title="Arrastar para reordenar" aria-label="Alça para reordenar">⠿</span><button class="btn-deletar" type="button">X</button><div class="card-cabecalho" role="button" tabindex="0" aria-expanded="false"><span class="card-seta">></span><span class="card-titulo-resumo"></span><button class="btn-copiar-recolhido" type="button" title="Copiar mensagem">Cop</button></div><div class="card-corpo"><div class="titulo-mensagem"></div><div class="texto-layout"></div><div class="acoes-mensagem"><button class="btn-copiar" type="button" title="Copiar para área de transferência">Copiar</button><button class="btn-inserir" type="button" title="Inserir no campo ativo">Inserir</button><button class="btn-editar" type="button">Editar</button></div></div>';
      card.querySelector('.card-titulo-resumo').textContent = obterResumo(mensagem);
      if (mensagem.atalho) {
        const etiquetaAtalho = document.createElement('span');
        etiquetaAtalho.className = 'atalho-tag';
        etiquetaAtalho.textContent = mensagem.atalho;
        card.querySelector('.card-cabecalho').insertBefore(etiquetaAtalho, card.querySelector('.btn-copiar-recolhido'));
      }
      if (titulo) card.querySelector('.titulo-mensagem').textContent = titulo;
      else card.querySelector('.titulo-mensagem').remove();
      criarCampoTexto(texto, card.querySelector('.texto-layout'));
      if (mensagensExpandidas.has(index)) {
        card.classList.add('expandido');
        card.querySelector('.card-cabecalho').setAttribute('aria-expanded', 'true');
      }
      const tamanho = meta.tamanhos[stIdMensagem(pastaAberta,mensagem)];
      if(tamanho==='compacto') card.classList.add('st-compact-card');
      if(tamanho==='largo') card.classList.add('st-wide-card');
      container.appendChild(card);
      stAdicionarAcao(card,pastaAberta,mensagem,index,container);
      configurarDragMensagem(card, index);

      const alternarExpansao = () => {
        const expandido = card.classList.toggle('expandido');
        const indice = Number(card.dataset.index);
        if (expandido) mensagensExpandidas.add(indice);
        else mensagensExpandidas.delete(indice);
        card.querySelector('.card-cabecalho').setAttribute('aria-expanded', String(expandido));
      };
      const cabecalho = card.querySelector('.card-cabecalho');
      cabecalho.addEventListener('click', (evento) => {
        if (evento.target.closest('button')) return;
        alternarExpansao();
      });
      cabecalho.addEventListener('keydown', evento => {
        if (evento.target.closest('button')) return;
        if (evento.key === 'Enter' || evento.key === ' ') {
          evento.preventDefault();
          alternarExpansao();
        }
      });

      card.querySelector('.btn-copiar').addEventListener('click', evento => { stRegistrarRecente(stIdMensagem(pastaAberta,mensagem)); prepararCopiaMensagem(texto, card, evento.currentTarget, 'copiar'); });
      card.querySelector('.btn-inserir').addEventListener('click',evento=>{stRegistrarRecente(stIdMensagem(pastaAberta,mensagem));prepararCopiaMensagem(texto,card,evento.currentTarget,'inserir');});

      card.querySelector('.btn-copiar-recolhido').addEventListener('click', evento => {
        evento.stopPropagation();
        stRegistrarRecente(stIdMensagem(pastaAberta,mensagem));
        prepararCopiaMensagem(texto, card, evento.currentTarget);
      });

      card.querySelector('.btn-editar').addEventListener('click', () => {
        indiceEdicao = index;
        campoTitulo.value = titulo;
        campoAtalho.value = mensagem.atalho || '';
        textarea.value = texto;
        document.getElementById('btn-salvar-mensagem').innerText = 'Salvar Edicao';
        ajustarAlturaTextarea();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        campoTitulo.focus();
      });

      card.querySelector('.btn-deletar').addEventListener('click', () => {
        chrome.storage.local.get({ estruturaPastas: {} }, dadosAtuais => {
          const pastasAtuais = normalizarPastas(dadosAtuais.estruturaPastas || {});
          if (!pastasAtuais[pastaAberta]) return;
          pastasAtuais[pastaAberta].splice(index, 1);
          mensagensExpandidas = new Set(
            [...mensagensExpandidas]
              .filter(indice => indice !== index)
              .map(indice => indice > index ? indice - 1 : indice)
          );
          salvarDados(pastasAtuais, null, renderizarConteudoDaPasta);
        });
      });
    });
    });
  });
}

// Eventos da interface.
document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.local.get({ formatoLayout: "grid", modoEscuro: false, temaSendTools: null, sendtoolsFonte: 14, tutorialInicialConcluido: false }, data => {
    modoVisualizacao = data.formatoLayout === "lista" ? "lista" : "grid";
    const aparenciaSalva = ['light','dark'].includes(data.temaSendTools) ? data.temaSendTools : (data.modoEscuro ? 'dark' : 'light');
    aplicarPreferenciasVisuais(aparenciaSalva, null, false);
    stAplicarTamanhoFonte(data.sendtoolsFonte,false);
    configurarBotoesLayout();
    renderizarTelaPrincipal();
    renderizarChecklist();
    editarTituloChecklist();
    atualizarEstadoAtalhosSite();
    if (!data.tutorialInicialConcluido) setTimeout(abrirTutorial, 350);
  });
});

document.getElementById('aba-biblioteca').addEventListener('click', mostrarAbaBiblioteca);
document.getElementById('aba-atualizacoes').addEventListener('click', mostrarAbaAtualizacoes);
document.getElementById('btn-abrir-tutorial').addEventListener('click', abrirTutorial);
document.getElementById('st-guide-skip').addEventListener('click',concluirTutorial);
document.getElementById('st-guide-back').addEventListener('click',()=>{if(stGuiaIndice>0){stGuiaIndice--;stGuiaRenderizar();}});
document.getElementById('st-guide-next').addEventListener('click',()=>{if(stGuiaIndice<stGuiaPassos.length-1){stGuiaIndice++;stGuiaRenderizar();}else concluirTutorial();});
document.getElementById('dialog-tutorial').addEventListener('cancel',()=>{stGuiaLimparDestaque();chrome.storage.local.set({tutorialInicialConcluido:true});});
document.getElementById('btn-ativar-site').addEventListener('click', alternarAtalhosSite);

document.getElementById('visualizar-grid').addEventListener('click', () => mudarLayout("grid"));
document.getElementById('visualizar-lista').addEventListener('click', () => mudarLayout("lista"));

const seletorAparencia=document.getElementById('aparencia-sendtools');
let ultimaAparenciaAplicada=null;
function aplicarAparenciaDoSeletor(evento){const valor=evento.currentTarget.value;if(valor===ultimaAparenciaAplicada&&document.body.dataset.sendtoolsAppearance===valor)return;ultimaAparenciaAplicada=valor;aplicarPreferenciasVisuais(valor,'saipos',true);}
seletorAparencia.addEventListener('change',aplicarAparenciaDoSeletor);
seletorAparencia.addEventListener('input',aplicarAparenciaDoSeletor);
document.addEventListener('keydown',e=>{if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return;const header=e.target.closest&&e.target.closest('.card-cabecalho');if(!header)return;if(e.key==='ArrowRight'&&header.getAttribute('aria-expanded')!=='true'){e.preventDefault();header.click();}else if(e.key==='ArrowLeft'&&header.getAttribute('aria-expanded')==='true'){e.preventDefault();header.click();}});
document.getElementById('btn-voltar').addEventListener('click', () => {
  cancelarEdicao();
  mensagensExpandidas.clear();
  checklistVisivel = false;
  pastaAberta = null;
  renderizarTelaPrincipal();
});

document.getElementById('btn-criar-pasta').addEventListener('click', () => {
  const nome = document.getElementById('nome-pasta').value.trim();
  if (!nome) return alert("Digite um nome para a pasta!");
  chrome.storage.local.get({ estruturaPastas: {}, ordemPastas: [] }, data => {
    const pastas = normalizarPastas(data.estruturaPastas || {});
    if (pastas[nome]) return alert("Essa pasta já existe!");
    pastas[nome] = [];
    const ordem = obterOrdemPastas(pastas, data.ordemPastas);
    salvarDados(pastas, ordem, () => {
      document.getElementById('nome-pasta').value = '';
      renderizarTelaPrincipal();
    });
  });
});




const stGlobalInput=document.getElementById('st-busca-global');const stGlobalResults=document.getElementById('st-resultados-globais');const stGlobalClear=document.getElementById('st-limpar-busca');let stGlobalQuerySerial=0;
function stTokenizarBusca(raw){const out=[];const re=/(?:"([^"]+)")|(?:'([^']+)')|(\S+)/g;let m;while((m=re.exec(raw))!==null)out.push((m[1]||m[2]||m[3]||'').trim());return out.filter(Boolean);}
function stBuscaCorresponde(m,folder,tokens){const title=(m.titulo||'').toLocaleLowerCase(),text=(m.texto||'').toLocaleLowerCase(),shortcut=(m.atalho||'').toLocaleLowerCase(),tags=stEtiquetas(m).join(' ').toLocaleLowerCase(),path=folder.toLocaleLowerCase();return tokens.every(token=>{const t=token.toLocaleLowerCase();if(t.startsWith('titulo:'))return title.includes(t.slice(7));if(t.startsWith('texto:'))return text.includes(t.slice(6));if(t.startsWith('atalho:'))return shortcut.includes(t.slice(7));if(t.startsWith('pasta:'))return path.includes(t.slice(6));if(t.startsWith('tag:'))return tags.includes(t.slice(4));return `${title} ${text} ${shortcut} ${path} ${tags}`.includes(t);});}
function stRenderizarBuscaGlobal(raw){const q=raw.trim(),serial=++stGlobalQuerySerial;stGlobalClear.hidden=!q;stGlobalResults.hidden=!q;stGlobalResults.replaceChildren();if(!q)return;const tokens=stTokenizarBusca(q);chrome.storage.local.get({estruturaPastas:{}},data=>{if(serial!==stGlobalQuerySerial||!q)return;const results=[];Object.entries(data.estruturaPastas||{}).forEach(([folder,list])=>(Array.isArray(list)?list:[]).forEach((rawMessage,index)=>{const m=normalizarMensagem(rawMessage);if(stBuscaCorresponde(m,folder,tokens))results.push({folder,m,index});}));const count=document.createElement('div');count.className='st-global-count';count.textContent=results.length===1?'1 resultado':`${results.length} resultados`;stGlobalResults.appendChild(count);if(!results.length){const empty=document.createElement('div');empty.className='st-global-empty';empty.textContent='Nenhuma mensagem encontrada. Tente titulo:, texto:, atalho:, pasta: ou tag:.';stGlobalResults.appendChild(empty);return;}results.slice(0,30).forEach(({folder,m,index})=>{const row=document.createElement('div');row.className='st-global-result';const main=document.createElement('span');main.className='st-global-result-main';const title=document.createElement('span');title.className='st-global-result-title';title.textContent=m.titulo||obterResumo(m)||'Mensagem sem título';const detail=document.createElement('span');detail.className='st-global-result-detail';detail.textContent=`${folder} · ${(m.texto||'').replace(/\s+/g,' ').slice(0,100)}`;main.append(title,detail);row.appendChild(main);if(m.atalho){const sh=document.createElement('span');sh.className='st-global-result-shortcut';sh.textContent=m.atalho;row.appendChild(sh);}const actions=document.createElement('div');actions.className='st-global-actions';const insert=document.createElement('button');insert.type='button';insert.textContent='Inserir';insert.addEventListener('click',e=>{e.stopPropagation();stRegistrarRecente(stIdMensagem(folder,m));prepararCopiaMensagem(m.texto||'',row,insert,'inserir');});const edit=document.createElement('button');edit.type='button';edit.textContent='Editar';edit.addEventListener('click',e=>{e.stopPropagation();stAbrirEdicaoBusca(folder,index,m);});actions.append(insert,edit);row.appendChild(actions);row.tabIndex=0;row.addEventListener('click',()=>{stGlobalResults.hidden=true;stGlobalInput.value='';pastaAberta=folder;renderizarTelaPrincipal();});row.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target===row){e.preventDefault();insert.click();}});stGlobalResults.appendChild(row);});});}
function stAbrirEdicaoBusca(folder,index,m){stGlobalResults.hidden=true;stGlobalInput.value='';stGlobalInput.blur();pastaAberta=folder;renderizarTelaPrincipal();setTimeout(()=>{const c=[...document.querySelectorAll('#container-mensagens .card')].find(x=>Number(x.dataset.index)===index);if(c)stMostrarEditor(c,folder,m,index,document.getElementById('container-mensagens'));},100);}
stGlobalInput.addEventListener('input',()=>stRenderizarBuscaGlobal(stGlobalInput.value));stGlobalClear.addEventListener('click',()=>{stGlobalInput.value='';stRenderizarBuscaGlobal('');stGlobalInput.focus();});stGlobalInput.addEventListener('keydown',e=>{const rows=[...stGlobalResults.querySelectorAll('.st-global-result')];if(e.key==='Escape'){stGlobalInput.value='';stRenderizarBuscaGlobal('');}else if(e.key==='ArrowDown'&&rows.length){e.preventDefault();rows[0].focus();}else if(e.key==='Enter'&&rows.length){e.preventDefault();rows[0].querySelector('.st-global-actions button')?.click();}});
stGlobalResults.addEventListener('keydown',e=>{const rows=[...stGlobalResults.querySelectorAll('.st-global-result')];const current=rows.indexOf(document.activeElement);if(e.key==='ArrowDown'&&rows.length){e.preventDefault();rows[Math.min(current+1,rows.length-1)].focus();}else if(e.key==='ArrowUp'){e.preventDefault();if(current<=0)stGlobalInput.focus();else rows[current-1].focus();}else if(e.key==='Escape'){stGlobalInput.focus();}});document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='f'){e.preventDefault();stGlobalInput.focus();stGlobalInput.select();}});

const stCommandDialog=document.getElementById('st-command-dialog');
const stCommandSearch=document.getElementById('st-command-search');
const stCommandResults=document.getElementById('st-command-results');
function stMostrarResultadosComando(termo=''){
 const query=String(termo||'').trim().toLocaleLowerCase();stCommandResults.replaceChildren();
 chrome.storage.local.get({estruturaPastas:{}},data=>{
  if(!stCommandDialog.open)return;
  const items=[];Object.entries(data.estruturaPastas||{}).forEach(([folder,list])=>(Array.isArray(list)?list:[]).forEach((raw,index)=>{const m=normalizarMensagem(raw);const hay=`${m.titulo} ${m.texto} ${m.atalho} ${folder}`.toLocaleLowerCase();if(!query||hay.includes(query))items.push({folder,m,index});}));
  items.sort((a,b)=>a.m.titulo.localeCompare(b.m.titulo,'pt-BR'));
  if(!items.length){const empty=document.createElement('div');empty.className='st-command-empty';empty.textContent=query?'Nenhuma mensagem encontrada.':'Ainda não há mensagens na biblioteca.';stCommandResults.appendChild(empty);return;}
  items.slice(0,40).forEach(({folder,m,index})=>{const button=document.createElement('button');button.type='button';button.className='st-command-result';button.setAttribute('role','option');const main=document.createElement('span');main.className='st-command-result-main';const title=document.createElement('span');title.className='st-command-result-title';title.textContent=m.titulo||obterResumo(m)||'Mensagem sem título';const preview=document.createElement('span');preview.className='st-command-result-preview';preview.textContent=`${folder} · ${(m.texto||'').replace(/\s+/g,' ').slice(0,100)}`;main.append(title,preview);button.appendChild(main);if(m.atalho){const shortcut=document.createElement('span');shortcut.className='st-command-result-shortcut';shortcut.textContent=m.atalho;button.appendChild(shortcut);}button.addEventListener('click',()=>stEscolherComando(folder,m,index));stCommandResults.appendChild(button);});
 });
}
function stAbrirPaletaComandos(){if(!stCommandDialog.open)stCommandDialog.showModal();stCommandSearch.value='';stMostrarResultadosComando('');requestAnimationFrame(()=>stCommandSearch.focus());}
function stEscolherComando(folder,m,index){stRegistrarRecente(stIdMensagem(folder,m));stCommandDialog.close();setTimeout(()=>prepararCopiaMensagem(m.texto||'',null),40);}
document.getElementById('st-abrir-comandos').addEventListener('click',stAbrirPaletaComandos);
document.getElementById('st-close-commands').addEventListener('click',()=>stCommandDialog.close());
stCommandDialog.addEventListener('click',e=>{if(e.target===stCommandDialog)stCommandDialog.close();});
stCommandSearch.addEventListener('input',()=>stMostrarResultadosComando(stCommandSearch.value));
stCommandSearch.addEventListener('keydown',e=>{const buttons=[...stCommandResults.querySelectorAll('.st-command-result')];if(e.key==='ArrowDown'&&buttons.length){e.preventDefault();buttons[0].focus();}else if(e.key==='Enter'&&buttons.length){e.preventDefault();buttons[0].click();}});
stCommandResults.addEventListener('keydown',e=>{const buttons=[...stCommandResults.querySelectorAll('.st-command-result')];const current=buttons.indexOf(document.activeElement);if(e.key==='ArrowDown'&&buttons.length){e.preventDefault();buttons[Math.min(current+1,buttons.length-1)].focus();}else if(e.key==='ArrowUp'&&buttons.length){e.preventDefault();if(current<=0)stCommandSearch.focus();else buttons[current-1].focus();}else if(e.key==='Home'&&buttons.length){e.preventDefault();buttons[0].focus();}else if(e.key==='End'&&buttons.length){e.preventDefault();buttons[buttons.length-1].focus();}else if(e.key==='Escape'){stCommandSearch.focus();}});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='p'){e.preventDefault();stAbrirPaletaComandos();}});

document.querySelectorAll('.st-filter').forEach(button=>button.addEventListener('click',()=>{sendtoolsFiltroAtivo=button.dataset.view;document.querySelectorAll('.st-filter').forEach(b=>b.classList.toggle('active',b===button));listarPastasNaTela();}));
document.getElementById('st-folders-compact').addEventListener('click',()=>{sendtoolsPastasCompactas=!sendtoolsPastasCompactas;document.body.classList.toggle('pastas-compactas',sendtoolsPastasCompactas);listarPastasNaTela();});

const dialogConfiguracoes = document.getElementById('dialog-configuracoes');

function stAtualizarPermissoesSites(){const out=document.getElementById('st-sites-permission-status');if(!out)return;const origin=new URLSearchParams(location.search).get('site');if(!origin){out.textContent='Abra o SendTools a partir de um site para conferir ou alterar a permissão desse domínio.';return;}let host='';try{host=new URL(origin).hostname;}catch{out.textContent='Não foi possível identificar o domínio desta página.';return;}out.textContent=`Domínio atual: ${host}. Use “Ativar neste site” na barra da página para permitir os atalhos somente aqui.`;}

const dialogAtalhos=document.getElementById('dialog-atalhos');document.getElementById('st-abrir-atalhos').addEventListener('click',()=>{chrome.storage.local.get({gatilhoExpansao:' '},d=>{document.getElementById('st-gatilho').value=d.gatilhoExpansao;stAtualizarPermissoesSites();dialogAtalhos.showModal();});});
document.getElementById('st-abrir-config').addEventListener('click',()=>dialogConfiguracoes.showModal());
function stAplicarTamanhoFonte(valor,persistir=true){const size=Math.max(12,Math.min(20,Number(valor)||14));const rounded=Math.round(size);document.body.dataset.sendtoolsFont=String(rounded);document.body.style.setProperty('--st-user-font',`${rounded}px`);const slider=document.getElementById('st-fonte-slider');if(slider)slider.value=String(rounded);const output=document.getElementById('st-fonte-valor');if(output)output.textContent=`${rounded} px`;if(persistir)chrome.storage.local.set({sendtoolsFonte:rounded});}

const stFontSlider=document.getElementById('st-fonte-slider');stFontSlider.addEventListener('input',e=>stAplicarTamanhoFonte(e.target.value));document.getElementById('st-fonte-diminuir').addEventListener('click',()=>stAplicarTamanhoFonte(Number(stFontSlider.value)-1));document.getElementById('st-fonte-aumentar').addEventListener('click',()=>stAplicarTamanhoFonte(Number(stFontSlider.value)+1));

document.getElementById('st-abrir-tutorial-config').addEventListener('click',()=>{dialogConfiguracoes.close();abrirTutorial();});
document.getElementById('st-gatilho').addEventListener('change',e=>chrome.storage.local.set({gatilhoExpansao:e.target.value}));
document.getElementById('st-testar-atalho').addEventListener('input',e=>{const v=normalizarAtalho(e.target.value);const out=document.getElementById('st-test-result');if(!e.target.value.trim()){out.textContent='';return;}if(!v){out.textContent='Formato inválido. Use / e letras, números, _ ou -.';return;}chrome.storage.local.get({estruturaPastas:{}},data=>{const found=Object.entries(data.estruturaPastas||{}).flatMap(([p,items])=>(Array.isArray(items)?items:[]).map(m=>({p,m}))).find(x=>(x.m.atalho||'').toLowerCase()===v.toLowerCase());out.textContent=found?`Atalho encontrado em “${found.p}”: ${found.m.titulo||obterResumo(found.m)}`:'Nenhuma mensagem usa esse atalho.';});});

document.getElementById('st-exportar').addEventListener('click',stExportarBackup);
document.getElementById('st-importar').addEventListener('click',()=>document.getElementById('st-arquivo-importar').click());
document.getElementById('st-arquivo-importar').addEventListener('change',e=>{stImportarBackup(e.target.files&&e.target.files[0]);e.target.value='';});
document.getElementById('st-preview-quick').addEventListener('click',()=>stMostrarPrevia(document.getElementById('rapida-texto'),document.getElementById('st-quick-preview'),document.getElementById('st-quick-preview-status')));
document.getElementById('rapida-texto').addEventListener('input',()=>{const p=document.getElementById('st-quick-preview');if(!p.hidden)stMostrarPrevia(document.getElementById('rapida-texto'),p,document.getElementById('st-quick-preview-status'));});


function stVerificarAtalhoLive(input,status,pastaAtual=null,indexAtual=null){let timer=null;input.addEventListener('input',()=>{clearTimeout(timer);const raw=input.value.trim(),normalized=normalizarAtalho(raw);if(!raw){status.textContent='Sem atalho: a mensagem não será expandida automaticamente.';status.dataset.state='';return;}if(!normalized){status.textContent='Formato inválido. Use / e letras, números, _ ou -.';status.dataset.state='error';return;}status.textContent='Verificando…';status.dataset.state='';timer=setTimeout(()=>chrome.storage.local.get({estruturaPastas:{}},data=>{const conflict=Object.entries(data.estruturaPastas||{}).some(([folder,list])=>(Array.isArray(list)?list:[]).some((m,i)=>(m.atalho||'').toLowerCase()===normalized.toLowerCase()&&!(folder===pastaAtual&&i===indexAtual)));status.textContent=conflict?`Conflito: ${normalized} já está em uso.`:`${normalized} está disponível.`;status.dataset.state=conflict?'error':'ok';}),180);});}
stVerificarAtalhoLive(campoAtalho,document.getElementById('st-shortcut-status'));
stVerificarAtalhoLive(document.getElementById('rapida-atalho'),document.getElementById('st-quick-shortcut-status'));
const mainChar=document.getElementById('st-main-char-count'),quickChar=document.getElementById('st-quick-char-count');textarea.addEventListener('input',()=>{mainChar.textContent=`${textarea.value.length} caracteres`;});document.getElementById('rapida-texto').addEventListener('input',e=>{quickChar.textContent=`${e.target.value.length} / 5000`;});


function stRendereSuggerimentiAtalho(input,listId,folderGetter,excludeIndexGetter){const box=document.getElementById(listId);if(!box)return;let timer=null;const show=()=>{clearTimeout(timer);const raw=input.value.trim();const query=raw.replace(/^\//,'').toLocaleLowerCase();if(!query){box.hidden=true;box.replaceChildren();return;}timer=setTimeout(()=>chrome.storage.local.get({estruturaPastas:{}},data=>{const folder=folderGetter(),exclude=excludeIndexGetter();const found=[];Object.entries(data.estruturaPastas||{}).forEach(([name,items])=>(Array.isArray(items)?items:[]).forEach((m,i)=>{const shortcut=m.atalho||'';if(!shortcut||name===folder&&i===exclude)return;const hay=`${shortcut} ${m.titulo||''}`.toLocaleLowerCase();if(hay.includes(query))found.push({shortcut,title:m.titulo||shortcut,folder:name});}));box.replaceChildren();if(!found.length){box.hidden=true;return;}const title=document.createElement('div');title.className='st-shortcut-suggestions-title';title.textContent='Atalhos parecidos';box.appendChild(title);found.slice(0,5).forEach(item=>{const b=document.createElement('button');b.type='button';b.className='st-shortcut-suggestion';const label=document.createElement('span');label.textContent=`${item.title} · ${item.folder}`;const code=document.createElement('code');code.textContent=item.shortcut;b.append(label,code);b.addEventListener('mousedown',e=>e.preventDefault());b.addEventListener('click',()=>{input.value=item.shortcut;input.dispatchEvent(new Event('input',{bubbles:true}));box.hidden=true;});box.appendChild(b);});box.hidden=false;}),120);};input.addEventListener('input',show);input.addEventListener('keydown',e=>{if(e.key==='Escape'){box.hidden=true;return;}if(e.key==='ArrowDown'&&!box.hidden){const first=box.querySelector('button');if(first){e.preventDefault();first.focus();}}});box.addEventListener('keydown',e=>{const buttons=[...box.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);if(e.key==='ArrowDown'&&buttons.length){e.preventDefault();buttons[Math.min(i+1,buttons.length-1)].focus();}else if(e.key==='ArrowUp'){e.preventDefault();if(i<=0)input.focus();else buttons[i-1].focus();}});}
stRendereSuggerimentiAtalho(campoAtalho,'st-main-shortcut-suggestions',()=>pastaAberta,()=>indiceEdicao);
stRendereSuggerimentiAtalho(document.getElementById('rapida-atalho'),'st-quick-shortcut-suggestions',()=>document.getElementById('rapida-pasta').value,()=>-1);

document.getElementById('st-preview-main-btn').addEventListener('click',()=>stMostrarPrevia(textarea,document.getElementById('st-preview-main'),document.getElementById('st-preview-main-status')));
textarea.addEventListener('input',()=>{const p=document.getElementById('st-preview-main');if(!p.hidden)stMostrarPrevia(textarea,p,document.getElementById('st-preview-main-status'));});
document.getElementById('btn-mensagem-rapida').addEventListener('click', abrirDialogoMensagemRapida);
document.getElementById('cancelar-rapida').addEventListener('click', () => dialogRapida.close());
document.getElementById('cancelar-copiar').addEventListener('click', () => dialogCopiar.close());

document.getElementById('form-rapida').addEventListener('submit', evento => {
  evento.preventDefault();
  const nomePasta = document.getElementById('rapida-pasta').value;
  const titulo = document.getElementById('rapida-titulo').value.trim();
  const atalho = normalizarAtalho(document.getElementById('rapida-atalho').value);
  const texto = document.getElementById('rapida-texto').value.trim();
  const etapas=(document.getElementById('rapida-etapas')?.value||'').split('\n').map(x=>x.trim()).filter(Boolean);
  if (!nomePasta || !titulo || !atalho || !texto) return alert('Confira o nome, o atalho (ex.: /saudacao) e o texto da mensagem.');
  chrome.storage.local.get({ estruturaPastas: {}, ordemPastas: [] }, data => {
    const pastas = normalizarPastas(data.estruturaPastas || {});
    if (!pastas[nomePasta]) pastas[nomePasta] = [];
    if (Object.values(pastas).some(itens => itens.some(item => (item.atalho || '').toLowerCase() === atalho.toLowerCase()))) return alert('Esse atalho já está sendo usado. Escolha outro.');
    pastas[nomePasta].push({ id: stNovoIdMensagem(), titulo, texto, atalho, etapas });
    const ordem = obterOrdemPastas(pastas, data.ordemPastas);
    salvarDados(pastas, ordem, () => {
      dialogRapida.close();
      document.getElementById('form-rapida').reset();
      if (pastaAberta === nomePasta) renderizarConteudoDaPasta();
      else if (pastaAberta === null) renderizarTelaPrincipal();
    });
  });
});

textarea.addEventListener('input', ajustarAlturaTextarea);
document.getElementById('btn-tornar-editavel').addEventListener('click', () => {
  const inicio = textarea.selectionStart;
  const fim = textarea.selectionEnd;
  if (inicio === fim) return alert("Selecione uma palavra com o mouse primeiro!");
  const palavraSelecionada = textarea.value.substring(inicio, fim);
  textarea.value = textarea.value.substring(0, inicio) + `{{${palavraSelecionada}}}` + textarea.value.substring(fim);
  ajustarAlturaTextarea();
});

document.getElementById('st-desfazer-edicao').addEventListener('click',()=>{if(indiceEdicao===null||!pastaAberta)return;chrome.storage.local.get({estruturaPastas:{}},data=>{const all=normalizarPastas(data.estruturaPastas||{}),current=all[pastaAberta]?.[indiceEdicao];if(!current)return;stRestaurarUltimaEdicao(stIdMensagem(pastaAberta,current),pastaAberta,indiceEdicao);});});
document.getElementById('btn-salvar-mensagem').addEventListener('click', () => {
  const texto = textarea.value.trim();
  const titulo = campoTitulo.value.trim();
  const atalho = normalizarAtalho(campoAtalho.value);
  if (campoAtalho.value.trim() && !atalho) return alert('Use um atalho começando com / e apenas letras, números, _ ou -. Exemplo: /saudacao');
  if (!texto || !pastaAberta) return;
  chrome.storage.local.get({ estruturaPastas: {}, ordemPastas: [] }, data => {
    const pastas = normalizarPastas(data.estruturaPastas || {});
    if (!pastas[pastaAberta]) pastas[pastaAberta] = [];
    const etapas=(document.getElementById('campo-etapas')?.value||'').split('\n').map(x=>x.trim()).filter(Boolean);
    const mensagem = { titulo, texto, atalho, etapas };
    if (atalho && Object.entries(pastas).some(([nome, itens]) => itens.some((item, idx) => (item.atalho || '').toLowerCase() === atalho.toLowerCase() && !(nome === pastaAberta && idx === indiceEdicao)))) {
      return alert('Esse atalho já está sendo usado. Escolha outro.');
    }
    if (indiceEdicao !== null) {
      if (indiceEdicao < 0 || indiceEdicao >= pastas[pastaAberta].length) {
        cancelarEdicao();
        return;
      }
      pastas[pastaAberta][indiceEdicao] = mensagem;
    } else {
      pastas[pastaAberta].push(mensagem);
    }
    salvarDados(pastas, data.ordemPastas, () => {
      cancelarEdicao();
      renderizarConteudoDaPasta();
    });
  });
});

campoBusca.addEventListener('input', renderizarConteudoDaPasta);
campoAtalho.addEventListener('input',()=>{const out=document.getElementById('st-atalho-conflito');const value=normalizarAtalho(campoAtalho.value);if(!out)return;if(!value){out.hidden=true;out.textContent='';return;}chrome.storage.local.get({estruturaPastas:{}},data=>{const conflict=Object.entries(data.estruturaPastas||{}).some(([folder,items])=>(Array.isArray(items)?items:[]).some((m,i)=>(m.atalho||'').toLowerCase()===value.toLowerCase()&&!(folder===pastaAberta&&i===indiceEdicao)));out.hidden=!conflict;out.textContent=conflict?`Este atalho já está em uso: ${value}`:`Atalho disponível: ${value}`;});});


document.getElementById('btn-toggle-checklist').addEventListener('click', () => {
  checklistVisivel = !checklistVisivel;
  renderizarChecklist();
});

document.getElementById('btn-add-checklist').addEventListener('click', () => {
  if (pastaAberta !== null) return;
  obterChecklist(checklist => {
    checklist.itens.push({ id: gerarIdChecklist(), texto: '', feito: false });
    salvarChecklist(checklist, () => {
      checklistVisivel = true;
      renderizarChecklist();
      setTimeout(() => {
        const ultimoItem = document.querySelector('.item-checklist:last-child .item-texto');
        if (ultimoItem) ultimoItem.click();
      }, 50);
    });
  });
});

document.getElementById('btn-expandir-todas').addEventListener('click', () => {
  document.querySelectorAll('#container-mensagens .card').forEach(card => {
    const indice = Number(card.dataset.index);
    if (Number.isInteger(indice)) mensagensExpandidas.add(indice);
    card.classList.add('expandido');
    card.querySelector('.card-cabecalho').setAttribute('aria-expanded', 'true');
  });
});

document.getElementById('btn-recolher-todas').addEventListener('click', () => {
  document.querySelectorAll('#container-mensagens .card').forEach(card => {
    const indice = Number(card.dataset.index);
    if (Number.isInteger(indice)) mensagensExpandidas.delete(indice);
    card.classList.remove('expandido');
    card.querySelector('.card-cabecalho').setAttribute('aria-expanded', 'false');
  });
});

function filtrarPastas() {
  listarPastasNaTela();
}

campoBuscaPastas.addEventListener('input', filtrarPastas);

document.addEventListener('keydown', evento => {
  if (evento.ctrlKey && evento.shiftKey && evento.key.toLowerCase() === 'f') {
    evento.preventDefault();
    const campo = pastaAberta === null ? campoBuscaPastas : campoBusca;
    campo.focus();
    campo.select();
  }
});
