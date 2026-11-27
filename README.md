# Bloqueador de Vagas LinkedIn (Firefox)

Esconde vagas do LinkedIn de empresas que escolheres, ou com certas palavras no título.

## Funcionalidades
- Lista de **empresas** bloqueadas (ex.: "Randstad" também apanha "Randstad Portugal").
- Lista de **palavras no título** (ex.: "Sénior", "Estágio"). Não liga a acentos nem a maiúsculas.
- Botão 🚫 em cada vaga (aparece ao passar o rato) para bloquear a empresa com um clique.
- Modo **esconder totalmente** ou **mostrar esbatidas** (com o motivo).
- Contador no ícone com o número de vagas escondidas na página.
- Importar / exportar a lista (uma por linha; `#palavra` = palavra do título).

## A tua lista fica guardada em `lista.json`
Sempre que a extensão arranca, junta as empresas e palavras de `lista.json` às que estão no Firefox.
Depois de acrescentares empresas no painel, clica em **Copiar para lista.json** e cola por cima de tudo no ficheiro.
Para **remover** uma empresa de vez, tira-a também do `lista.json` (senão volta a aparecer ao reabrir).

## Instalar (temporário, para testar)
1. Abre `about:debugging#/runtime/this-firefox` no Firefox.
2. Clica em **Carregar extra temporário…** (Load Temporary Add-on).
3. Escolhe o ficheiro `manifest.json` desta pasta.

Fica ativa até fechares o Firefox. Depois de alterares o código, clica em **Recarregar** nessa página.

## Instalar de forma permanente
O Firefox normal só instala extensões assinadas. Duas opções:
- **Assinar grátis na Mozilla (recomendado):** cria conta em https://addons.mozilla.org/developers/,
  submete o `.zip` da pasta como **"On your own" (unlisted)**. A Mozilla devolve um `.xpi` assinado
  que instalas arrastando-o para o Firefox. Não fica público.
- **Firefox Developer Edition / Nightly:** em `about:config` põe `xpinstall.signatures.required` a `false`
  e instala o `.zip` diretamente.

## Se deixar de funcionar
O LinkedIn muda o HTML de vez em quando. Os seletores estão no topo de `content.js`
(`CARD_SEL`, `COMPANY_SEL`, `TITLE_SEL`); normalmente basta acrescentar o novo nome de classe.
