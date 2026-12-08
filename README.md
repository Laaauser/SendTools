# SendTools

> Extensão do Chrome que abre uma biblioteca de mensagens em painel flutuante e injeta os textos no campo que está em foco na página — preservando o cursor e permitindo desfazer.

<p>
  <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome MV3" />
  <img src="https://img.shields.io/badge/Vers%C3%A3o-3.5.16-2E9EF7?style=flat-square" alt="Versão 3.5.16" />
  <img src="https://img.shields.io/badge/JavaScript-puro-F7DF1E?style=flat-square&logo=javascript&logoColor=black" alt="JavaScript" />
  <img src="https://img.shields.io/badge/Build-nenhum-success?style=flat-square" alt="Sem build" />
</p>

Preencher o mesmo tipo de formulário o dia inteiro significa copiar e colar dos mesmos textos. O SendTools mantém esses textos a um atalho de distância: um painel flutuante sobreposto à página injeta a mensagem exatamente onde o cursor estava, sem quebrar o comportamento de sites que usam React, Vue ou qualquer framework com estado controlado. A tecla **Enter** finaliza formulários de campos dinâmicos.

## Recursos

- **Painel flutuante isolado** — construído em Shadow DOM com `iframe` próprio, então o CSS do site não afeta a interface e vice-versa.
- **Injeção no campo correto** — funciona em `input`, `textarea` e elementos `contenteditable`, respeitando a posição do cursor e o texto selecionado.
- **Compatível com frameworks** — dispara `InputEvent` do tipo `insertText`, o que faz React, Vue e similares registrarem a alteração como digitação real.
- **Desfazer por mensagem** — guarda um snapshot do valor anterior e restaura por completo, tanto em campos simples quanto em editores ricos.
- **Atalho global** — `Ctrl+Shift+Y` (`Cmd+Shift+Y` no macOS) abre e fecha o painel.
- **Um painel por aba** — o `tabId` é propagado no `src` do iframe, evitando que duas abas compartilhem o mesmo estado.
- **Sem etapa de build** — JavaScript puro, nenhum bundler ou transpilador.

## Instalação (modo desenvolvedor)

1. Clone o repositório ou baixe o ZIP e extraia.
2. Abra `chrome://extensions`.
3. Ative o **Modo do desenvolvedor** (canto superior direito).
4. Clique em **Carregar sem compactação** e selecione a pasta raiz do projeto.
5. Fixe o ícone na barra de ferramentas. Clique nele — ou use `Ctrl+Shift+Y` — para abrir o painel.

Navegadores baseados em Chromium (Edge, Brave, Opera) seguem o mesmo procedimento.

## Permissões

| Permissão | Por que é necessária |
|---|---|
| `activeTab` | Acesso à aba ativa somente no momento em que você aciona a extensão |
| `scripting` | Injeção do painel e da ponte de inserção na página |
| `tabs` | Leitura da aba ativa para alternar o painel e rotear mensagens |
| `storage` | Persistência das mensagens e preferências da biblioteca |
| `optional_host_permissions` | Acesso a `http://*/*` e `https://*/*` concedido sob demanda |

## Como funciona

1. O clique no ícone ou o atalho chega ao `background.js`.
2. O service worker consulta, via `chrome.scripting.executeScript`, se o painel já existe naquela aba.
3. Se existe, apenas alterna a visibilidade. Se não, injeta `insert-content.js` e depois `floating-panel.js`.
4. O `floating-panel.js` cria um host com `shadowRoot` e monta o `sidebar.html` em um `iframe`, passando o `tabId` na query string.
5. Quando uma mensagem é escolhida na sidebar, ela envia `sendtools-inserir-texto` ao background, que reencaminha para a aba de origem.
6. O `insert-content.js` insere o texto no último elemento editável que recebeu foco e retorna um `undo` com o estado anterior.
7. `sendtools-desfazer` restaura o valor ou o HTML, desde que o campo não tenha sido alterado depois da inserção.

## Estrutura

| Arquivo | Responsabilidade |
|---|---|
| `manifest.json` | Declaração da extensão (MV3), permissões, atalho e recursos expostos |
| `background.js` | Service worker: alterna o painel, injeta scripts e roteia mensagens entre sidebar e aba |
| `floating-panel.js` | Cria o painel flutuante em Shadow DOM e hospeda a sidebar em iframe |
| `insert-content.js` | Ponte de inserção: captura o campo ativo, insere o texto e devolve o snapshot de desfazer |
| `sidebar.html` | Interface da biblioteca de mensagens |
| `sidebar.js` | Lógica da biblioteca: lista, edição e disparo das inserções |
| `shortcut-content.js` | Tratamento de atalhos dentro da página |
| `pasta.png` | Ícone da extensão (16, 48 e 128 px) |

## Limitações conhecidas

- Páginas internas do navegador (`chrome://`, `edge://`) e a Chrome Web Store bloqueiam injeção de scripts por política do próprio Chromium.
- O desfazer só é aplicado se o campo mantiver exatamente o valor esperado no momento do pedido — proteção contra sobrescrever algo que você digitou depois.
- Em editores ricos que substituem o conteúdo do DOM, a restauração pode falhar; nesses casos a extensão devolve `ok: false` em vez de corromper o texto.

## Versão

`3.5.16` — conforme `manifest.json`.
