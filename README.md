# Bloqueador de Vagas LinkedIn (Firefox)

Esconde vagas do LinkedIn de empresas que escolheres, ou com certas palavras no título.

## Funcionalidades
- Lista de **empresas** bloqueadas (ex.: "Randstad" também apanha "Randstad Portugal").
- Lista de **palavras no título** (ex.: "Sénior", "Estágio"). Não liga a acentos nem a maiúsculas.
- Botão 🚫 em cada vaga (aparece ao passar o rato) para bloquear a empresa com um clique.
- Modo **esconder totalmente** ou **mostrar esbatidas** (com o motivo).
- Contador no ícone com o número de vagas escondidas na página.
- Importar / exportar a lista (uma por linha; `#palavra` = palavra do título).

## Salários do Teamlyzer
Por baixo de cada vaga aparece a média salarial da empresa no [Teamlyzer](https://pt.teamlyzer.com),
comparada com a média da indústria (▲ acima / ▼ abaixo) e a nota da empresa. Clicar abre a página no Teamlyzer.
- Se a empresa não tem salários registados, aparece "Sem dados salariais" (com a média da indústria, se houver).
- Se o nome não existe no Teamlyzer, aparece "empresa não encontrada".
- Os resultados ficam em cache 7 dias (1 dia para as não encontradas) e há no máximo 2 pedidos de cada vez.
- Pode ser desligado no painel ("Mostrar salários do Teamlyzer").

## A tua lista fica guardada em `lista.json`
Sempre que a extensão arranca, junta as empresas e palavras de `lista.json` às que estão no Firefox.
Depois de acrescentares empresas no painel, clica em **Copiar para lista.json** e cola por cima de tudo no ficheiro.
Para **remover** uma empresa de vez, tira-a também do `lista.json` (senão volta a aparecer ao reabrir).

## Cópia de segurança automática
Sempre que a lista muda (por exemplo, ao clicar no 🚫), a extensão grava
`Transferências\Bloqueador LinkedIn\lista.json` com a lista atual (substitui a anterior).
Para a pôr na extensão, copia esse ficheiro por cima do `lista.json` desta pasta.
Pode ser desligada no painel.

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
