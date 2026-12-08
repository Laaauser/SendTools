(() => {
  const chaveGlobal = '__bibliotecaMensagensFloatingPanel';
  if (window[chaveGlobal] && typeof window[chaveGlobal].alternar === 'function') {
    window[chaveGlobal].alternar();
    return;
  }
  const hostAnterior = document.getElementById('biblioteca-mensagens-painel-flutuante');
  if (hostAnterior) hostAnterior.remove();

  const host = document.createElement('div');
  host.id = 'biblioteca-mensagens-painel-flutuante';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host { all: initial; --launcher-accent: #0052cc; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; }
      *, *::before, *::after { box-sizing: border-box; }
      .painel { position: fixed; right: 16px; top: 16px; width: min(340px, calc(100vw - 32px)); height: min(620px, calc(100vh - 32px)); min-width: min(260px, calc(100vw - 16px)); max-width: calc(100vw - 16px); min-height: 280px; max-height: calc(100vh - 16px); display: flex; flex-direction: column; overflow: auto; resize: both; border: 1px solid rgba(15, 23, 42, .18); border-radius: 12px; background: #f4f5f7; box-shadow: 0 14px 45px rgba(15, 23, 42, .28); pointer-events: auto; font: 13px/1.4 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
      .barra { flex: 0 0 42px; height: 42px; display: flex; align-items: center; gap: 8px; padding: 0 9px 0 12px; color: #fff; background: var(--launcher-accent); cursor: move; touch-action: none; user-select: none; }
      .marca { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 700; }
      .atalho { margin-left: 4px; opacity: .76; font-size: 9px; font-weight: 500; }
      .controles { display: flex; flex: 0 0 auto; gap: 7px; margin-left: 8px; position: relative; z-index: 2; }
      .controles button { flex: 0 0 26px; width: 26px; min-width: 26px; height: 26px; padding: 0; border: 0; border-radius: 6px; color: white; background: rgba(255,255,255,.16); font: 700 16px/1 system-ui, sans-serif; cursor: pointer; }
      .controles button:hover { background: rgba(255,255,255,.28); }
      .controles button:focus-visible { outline: 2px solid white; outline-offset: 2px; }
      iframe { display: block; width: 100%; flex: 1 1 auto; min-height: 0; border: 0; background: #f4f5f7; }
      .bolha { position: fixed; right: 18px; top: 18px; width: 46px; height: 46px; display: none; align-items: center; justify-content: center; padding: 0; border: 2px solid rgba(255,255,255,.9); border-radius: 50%; color: #fff; background: var(--launcher-accent); box-shadow: 0 5px 20px rgba(15,23,42,.34); cursor: grab; pointer-events: auto; touch-action: none; }
      .bolha.visivel { display: flex; }
      .bolha:hover { filter: brightness(1.08); transform: translateY(-1px); }
      .bolha:active { cursor: grabbing; }
      .bolha svg { width: 23px; height: 23px; fill: currentColor; }
      .oculto { display: none !important; }
      @media (max-width: 480px) {
        .painel { left: auto; right: 8px; top: 8px; width: min(340px, calc(100vw - 16px)); height: min(76vh, 600px); max-width: none; min-width: min(260px, calc(100vw - 16px)); resize: both; border-radius: 14px; }
        .atalho { display: none; }
        .bolha { right: 14px; top: 14px; width: 46px; height: 46px; }
      }
      @media (max-height: 360px) { .painel { height: calc(100vh - 16px); } }
    </style>
    <section class="painel" role="dialog" aria-label="SendTools">
      <header class="barra" title="Arraste para mover. Atalho: Ctrl+Shift+Y (configurável nas extensões).">
        <span class="marca">SendTools<span class="atalho">Ctrl+Shift+Y</span></span>
        <div class="controles">
          <button class="btn-recolher" type="button" aria-label="Recolher para o círculo" title="Recolher para o círculo">−</button>
          <button class="btn-fechar" type="button" aria-label="Fechar painel" title="Fechar painel">×</button>
        </div>
      </header>
      <iframe title="SendTools" allow="clipboard-read; clipboard-write"></iframe>
    </section>
    <button class="bolha" type="button" aria-label="Abrir SendTools" title="Abrir SendTools">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3.5A2.5 2.5 0 0 1 6.5 1h11A2.5 2.5 0 0 1 20 3.5V7h.5A2.5 2.5 0 0 1 23 9.5v11a2.5 2.5 0 0 1-2.5 2.5h-17A2.5 2.5 0 0 1 1 20.5v-14A3 3 0 0 1 4 3.5Zm2.5-.5a.5.5 0 0 0-.5.5V7h12V3.5a.5.5 0 0 0-.5-.5h-11ZM4 9a1 1 0 0 0-1 1v10.5c0 .28.22.5.5.5h17a.5.5 0 0 0 .5-.5v-11a.5.5 0 0 0-.5-.5H4Zm2.5 3h11a1 1 0 1 1 0 2h-11a1 1 0 1 1 0-2Zm0 4h8a1 1 0 1 1 0 2h-8a1 1 0 1 1 0-2Z"/></svg>
    </button>`;

  const painel = shadow.querySelector('.painel');
  const barra = shadow.querySelector('.barra');
  const iframe = shadow.querySelector('iframe');
  const btnBolha = shadow.querySelector('.bolha');
  let salvamentoTimer = null;
  let arrastoPainel = null;
  let arrastoBolha = null;
  let bolhaFoiArrastada = false;
  let posicaoPersonalizada = false;
  let geometriaPainelSalva = null;
  const TAMANHO_BOLHA = 46;
  const OFFSET_TOPO_BOLHA = 16;
  iframe.src = `${chrome.runtime.getURL('sidebar.html')}?site=${encodeURIComponent(location.origin)}`;
  document.documentElement.appendChild(host);

  const limitar = (valor, minimo, maximo) => Math.max(minimo, Math.min(valor, maximo));
  const definirBolha = (esquerda, topo) => {
    btnBolha.style.left = `${limitar(esquerda, 0, Math.max(0, innerWidth - TAMANHO_BOLHA))}px`;
    btnBolha.style.top = `${limitar(topo, 0, Math.max(0, innerHeight - TAMANHO_BOLHA))}px`;
    btnBolha.style.right = 'auto';
    btnBolha.style.bottom = 'auto';
  };
  const salvarGeometria = () => {
    if (!host.isConnected) return;
    clearTimeout(salvamentoTimer);
    salvamentoTimer = setTimeout(() => {
      if(!painel.classList.contains('oculto')){const rect=painel.getBoundingClientRect();if(rect.width>0&&rect.height>0)geometriaPainelSalva={esquerda:Math.round(rect.left),topo:Math.round(rect.top),largura:Math.round(rect.width),altura:Math.round(rect.height)};}
      const bolhaRect=btnBolha.getBoundingClientRect();chrome.storage.local.set({bibliotecaPainelGeometria:{...(geometriaPainelSalva||{}),bolhaEsquerda:Math.round(bolhaRect.left),bolhaTopo:Math.round(bolhaRect.top)}});
    }, 180);
  };
  const posicionarPainelJuntoDaBolha = () => {
    const bolhaRect = btnBolha.getBoundingClientRect();
    const largura = painel.offsetWidth;
    const altura = painel.offsetHeight;
    const esquerda = limitar(bolhaRect.right - largura, 0, Math.max(0, innerWidth - largura));
    const topo = limitar(bolhaRect.top, 0, Math.max(0, innerHeight - altura));
    painel.style.left = `${esquerda}px`;
    painel.style.top = `${topo}px`;
    painel.style.right = 'auto';
    painel.style.bottom = 'auto';
  };
  const exibirPainel = () => {
    btnBolha.classList.remove('visivel');
    painel.classList.remove('oculto');
    if (geometriaPainelSalva) {
      const largura = Math.min(geometriaPainelSalva.largura, Math.max(260, innerWidth - 16));
      const altura = Math.min(geometriaPainelSalva.altura, Math.max(260, innerHeight - 16));
      painel.style.width = `${largura}px`;
      painel.style.height = `${altura}px`;
      const esquerda = limitar(geometriaPainelSalva.esquerda, 0, Math.max(0, innerWidth - largura));
      const topo = limitar(geometriaPainelSalva.topo, 0, Math.max(0, innerHeight - altura));
      painel.style.left = `${esquerda}px`;
      painel.style.top = `${topo}px`;
      painel.style.right = 'auto';
      painel.style.bottom = 'auto';
    }
    posicionarPainelJuntoDaBolha();
    iframe.contentWindow.focus();
    salvarGeometria();
  };
  const recolherPainel = () => {
    const rect = painel.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) geometriaPainelSalva = { esquerda: Math.round(rect.left), topo: Math.round(rect.top), largura: Math.round(rect.width), altura: Math.round(rect.height) };
    const salvo = geometriaPainelSalva;
    if (salvo) definirBolha(salvo.esquerda + salvo.largura - TAMANHO_BOLHA, salvo.topo + OFFSET_TOPO_BOLHA);
    painel.classList.add('oculto');
    btnBolha.classList.add('visivel');
    salvarGeometria();
  };
  const fecharPainel = () => {
    clearTimeout(salvamentoTimer);
    try { host.remove(); } catch {}
    if (window[chaveGlobal]) delete window[chaveGlobal];
  };

  chrome.storage.local.get({ bibliotecaPainelGeometria: null }, dados => {
    if (!host.isConnected) return;
    const salvo = dados.bibliotecaPainelGeometria;
    if (salvo && Number.isFinite(salvo.largura) && Number.isFinite(salvo.altura)) {
      const largura = Math.min(salvo.largura, Math.max(260, innerWidth - 16));
      const altura = Math.min(salvo.altura, Math.max(260, innerHeight - 16));
      painel.style.width = `${largura}px`;
      painel.style.height = `${altura}px`;
      if (Number.isFinite(salvo.esquerda) && Number.isFinite(salvo.topo)) {
        const esquerda = limitar(salvo.esquerda, 0, Math.max(0, innerWidth - largura));
        const topo = limitar(salvo.topo, 0, Math.max(0, innerHeight - altura));
        painel.style.left = `${esquerda}px`;
        painel.style.top = `${topo}px`;
        painel.style.right = 'auto';
        painel.style.bottom = 'auto';
        geometriaPainelSalva = { esquerda, topo, largura, altura };
        posicaoPersonalizada = true;
      }
    }
    if (salvo && Number.isFinite(salvo.bolhaEsquerda) && Number.isFinite(salvo.bolhaTopo)) {
      definirBolha(salvo.bolhaEsquerda, salvo.bolhaTopo);
    } else if (salvo && Number.isFinite(salvo.esquerda) && Number.isFinite(salvo.topo)) {
      posicaoPersonalizada = true;
      const largura = painel.offsetWidth;
      const altura = painel.offsetHeight;
      definirBolha(salvo.esquerda + largura - TAMANHO_BOLHA, salvo.topo + OFFSET_TOPO_BOLHA);
    }
  });

  shadow.querySelector('.btn-recolher').addEventListener('click', recolherPainel);
  shadow.querySelector('.btn-fechar').addEventListener('click', fecharPainel);
  btnBolha.addEventListener('click', () => {
    if (bolhaFoiArrastada) { bolhaFoiArrastada = false; return; }
    exibirPainel();
  });

  barra.addEventListener('pointerdown', evento => {
    if (evento.target.closest('button') || evento.button !== 0) return;
    const rect = painel.getBoundingClientRect();
    posicaoPersonalizada = true;
    painel.style.left = `${rect.left}px`;
    painel.style.top = `${rect.top}px`;
    painel.style.right = 'auto';
    painel.style.bottom = 'auto';
    arrastoPainel = { pointerId: evento.pointerId, dx: evento.clientX - rect.left, dy: evento.clientY - rect.top };
    barra.setPointerCapture(evento.pointerId);
    evento.preventDefault();
  });
  barra.addEventListener('pointermove', evento => {
    if (!arrastoPainel || evento.pointerId !== arrastoPainel.pointerId) return;
    const rect = painel.getBoundingClientRect();
    const esquerda = limitar(evento.clientX - arrastoPainel.dx, 0, Math.max(0, innerWidth - rect.width));
    const topo = limitar(evento.clientY - arrastoPainel.dy, 0, Math.max(0, innerHeight - rect.height));
    painel.style.left = `${esquerda}px`;
    painel.style.top = `${topo}px`;
    geometriaPainelSalva = { esquerda: Math.round(esquerda), topo: Math.round(topo), largura: Math.round(rect.width), altura: Math.round(rect.height) };
  });
  const terminarArrastoPainel = evento => {
    if (!arrastoPainel || evento.pointerId !== arrastoPainel.pointerId) return;
    arrastoPainel = null;
    const rect = painel.getBoundingClientRect();
    geometriaPainelSalva = { esquerda: Math.round(rect.left), topo: Math.round(rect.top), largura: Math.round(rect.width), altura: Math.round(rect.height) };
    definirBolha(rect.right - TAMANHO_BOLHA, rect.top + OFFSET_TOPO_BOLHA);
    salvarGeometria();
  };
  barra.addEventListener('pointerup', terminarArrastoPainel);
  barra.addEventListener('pointercancel', terminarArrastoPainel);

  btnBolha.addEventListener('pointerdown', evento => {
    if (evento.button !== 0) return;
    const rect = btnBolha.getBoundingClientRect();
    bolhaFoiArrastada = false;
    arrastoBolha = { pointerId: evento.pointerId, dx: evento.clientX - rect.left, dy: evento.clientY - rect.top };
    btnBolha.setPointerCapture(evento.pointerId);
  });
  btnBolha.addEventListener('pointermove', evento => {
    if (!arrastoBolha || evento.pointerId !== arrastoBolha.pointerId) return;
    if (Math.abs(evento.movementX) + Math.abs(evento.movementY) > 2) bolhaFoiArrastada = true;
    definirBolha(evento.clientX - arrastoBolha.dx, evento.clientY - arrastoBolha.dy);
  });
  const terminarArrastoBolha = evento => {
    if (!arrastoBolha || evento.pointerId !== arrastoBolha.pointerId) return;
    arrastoBolha = null;
    salvarGeometria();
    if (bolhaFoiArrastada) setTimeout(() => { bolhaFoiArrastada = false; }, 0);
  };
  btnBolha.addEventListener('pointerup', terminarArrastoBolha);
  btnBolha.addEventListener('pointercancel', terminarArrastoBolha);

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      if (!painel.classList.contains('oculto')) {
        const rect = painel.getBoundingClientRect();
        geometriaPainelSalva = { esquerda: Math.round(rect.left), topo: Math.round(rect.top), largura: Math.round(rect.width), altura: Math.round(rect.height) };
        definirBolha(rect.right - TAMANHO_BOLHA, rect.top + OFFSET_TOPO_BOLHA);
      }
      salvarGeometria();
    }).observe(painel);
  }
  window.addEventListener('resize', () => {
    const rect = btnBolha.getBoundingClientRect();
    definirBolha(rect.left, rect.top);
    if (!painel.classList.contains('oculto') && geometriaPainelSalva) {
      const largura = Math.min(geometriaPainelSalva.largura, Math.max(260, innerWidth - 16));
      const altura = Math.min(geometriaPainelSalva.altura, Math.max(260, innerHeight - 16));
      const esquerda = limitar(geometriaPainelSalva.esquerda, 0, Math.max(0, innerWidth - largura));
      const topo = limitar(geometriaPainelSalva.topo, 0, Math.max(0, innerHeight - altura));
      painel.style.width = `${largura}px`; painel.style.height = `${altura}px`;
      painel.style.left = `${esquerda}px`; painel.style.top = `${topo}px`;
      geometriaPainelSalva = { esquerda, topo, largura, altura };
    }
    salvarGeometria();
  });

  window[chaveGlobal] = { alternar() { if (!host.isConnected) return; if (painel.classList.contains('oculto')) exibirPainel(); else recolherPainel(); }, fechar: fecharPainel };
})();
