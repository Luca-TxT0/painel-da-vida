# Painel da Vida

Painel pessoal para usar todo dia: foco do dia, tarefas (Fiz / Vou fazer hoje / Planejo),
clima de Nova Mutum, lembretes com hora, hábitos, treino em casa com cronômetro, uma ideia por
dia para ser uma pessoa melhor, jogos reais da NBA, desafio de arremesso e quiz de basquete,
notícias verdadeiras do dia, "Hoje na história", diário rápido, histórico em mapa de calor,
metas de longo prazo, revisão da semana aos domingos e uma assistente com IA (grátis, com a
sua chave).

Feito em HTML, CSS e JavaScript puro: sem framework, sem dependências e sem etapa de build.

**Site publicado:** <https://luca-txt0.github.io/painel-da-vida/>

## Entrada com usuário e PIN (segurança)

Na primeira vez, o painel pede um **nome de usuário** e um **PIN de 4 a 6 números**. Depois disso:

- os dados pessoais ficam **criptografados** no navegador (AES-GCM de 256 bits). A chave dos
  dados é aleatória e fica guardada cifrada de dois jeitos: com o usuário + PIN (PBKDF2-SHA-256,
  600 mil iterações) e com o **código de recuperação**. Usuário, PIN e código não são gravados;
- logo depois de criar o acesso aparece o **código de recuperação** (4 blocos de 5 letras e
  números). Ele aparece uma vez só: anote no papel ou baixe o arquivo e guarde longe do aparelho.
  Se esquecer o PIN, toque em **Esqueci meu PIN**, digite o código e escolha um PIN novo, sem perder
  nada. Perdeu o código? Em Configurações → Segurança dá para gerar outro (o antigo deixa de valer);
- PINs fáceis de adivinhar são recusados: números iguais (1111), sequências (1234, 9876,
  123456), pares repetidos (1212, 123123), anos (1950 a 2035) e os PINs mais usados;
- o **nome de usuário também é secreto**: ele entra no cálculo da chave e não fica gravado nem
  aparece no painel. Um nome que só você sabe deixa tudo bem mais difícil de quebrar;
- usuário, PIN ou código errado não abre nada; depois de 5 erros seguidos há uma espera que
  cresce (30 s, 1 min, 2 min... até 15 min);
- o painel **se tranca sozinho** depois de alguns minutos parado (você escolhe em Configurações)
  e tem o botão **Trancar** na barra lateral; dá para **trocar o PIN** em Configurações (o código
  de recuperação continua o mesmo);
- o backup exportado sai protegido: abre com o mesmo usuário e PIN ou com o código de recuperação;
- **trava extra opcional: digital, rosto ou PIN do Windows Hello** (Configurações → Segurança →
  "Trava extra"). Ligada, a entrada pede usuário + PIN **e** a confirmação do aparelho. Por
  dentro, o aparelho devolve um segredo de 32 bytes (WebAuthn com a extensão PRF) que entra no
  cálculo da chave junto com o PIN: sem este aparelho, nem quem copiar os arquivos do navegador
  abre os dados só adivinhando o PIN. Para ligar, você confirma duas vezes (criar a chave e
  testar a leitura). O código de recuperação continua abrindo (e desliga a trava), para o caso de
  trocar de aparelho ou formatar. Com a trava ligada, o backup abre em outro aparelho só com o
  código de recuperação. Só aparece onde funciona: no site publicado (https), num navegador com
  digital/Windows Hello que ofereça a PRF (testado no Chrome e no Brave com autenticador virtual;
  no Windows 11 o Brave informou suporte). Ao desligar, o painel pede ao aparelho para esquecer
  a chave; se ela continuar listada, apague em Configurações do Windows → Contas → Chaves de
  acesso (o nome é "Painel da Vida");
- o site só carrega arquivos dele mesmo (política de segurança de conteúdo) e só conversa com
  quatro endereços: a previsão do tempo (Open-Meteo), o placar da NBA (ESPN) e, se você ligar a
  assistente, o Groq ou o Gemini. Não manda o endereço de origem para outros sites, não manda
  cookies, pede para não aparecer em buscadores e não abre dentro de páginas de terceiros. As
  fontes vêm da própria pasta (nada é pedido ao Google).

Limite honesto: sem servidor, a proteção depende do que só você sabe. Contra quem tenta
adivinhar na tela, a espera entre erros resolve. Contra alguém que copie os arquivos do
navegador, a pessoa teria que acertar o nome de usuário **e** o PIN, pagando 600 mil rodadas de
PBKDF2 por tentativa; com um PIN curto e um nome de usuário fácil isso ainda é possível para quem
tiver muito poder de computação. **Com a trava da digital ligada, esse ataque deixa de
funcionar**: falta o segredo que só o aparelho calcula (e ele só sai depois da digital/Windows
Hello). Mantenha o aparelho com bloqueio de tela. O código do site é
público no GitHub, mas os seus dados nunca vão para lá.

## O que tem no painel

Foco do dia, tarefas (Fiz / Vou fazer hoje / Planejo), hábitos e **meta de água**, treino em casa
com cronômetro e **foto + vídeo do YouTube** de como fazer cada um dos 57 exercícios (todos
funcionais e possíveis em casa), ideia do dia, notícias em português, Hoje na história, diário
com **humor do dia**, **calendário até 2035** (de 4 em 4 meses ou o **ano inteiro**, com todos os
dias) com **datas importantes** (aniversários que se repetem todo ano, lembretes) e aviso no topo
quando estão chegando, metas, revisão de domingo,
**barra lateral** para ir a cada parte, **anotações** numa gaveta lateral e **busca** (Ctrl+K).

No site publicado os vídeos tocam dentro do painel (pelo youtube-nocookie.com). Aberto direto do
arquivo no PC, o YouTube não deixa incorporar o vídeo, então a foto abre o vídeo numa aba nova.
Os anúncios que às vezes aparecem antes do vídeo vêm do YouTube (o painel não tem como tirá-los
sem quebrar as regras do YouTube); navegadores com bloqueio de anúncios, como o Brave com os
Shields ligados, costumam escondê-los.

## Assistente com IA (grátis)

Botão **Assistente** no topo. Ela conversa em português, ajuda em tudo (organizar o dia, estudar,
treino, basquete, dúvidas) e **aprende com você**: quando percebe um gosto ou costume, guarda na
memória e avisa ("Guardei na memória: …"). Você vê tudo em ⚙ Ajustes, ensina coisas à mão e apaga
o que quiser. Ela também prepara **tarefas, lembretes, datas, metas e hábitos**, mas nada muda
no painel sem o seu clique em cada botão.

Como pegar a chave grátis (sem cartão; os dois serviços são só para **maiores de 18 anos**):

- **Groq** (rápido; recomendado): entre em <https://console.groq.com/keys>, crie uma chave e cole
  no painel. O Groq não usa as conversas para treinar IA, mas pode guardar registros por até 30 dias.
- **Gemini** (Google): <https://aistudio.google.com/apikey>. As chaves novas começam com `AQ.`
  (as antigas, com `AIza`); o painel aceita as duas. No plano grátis o Google pode usar as
  conversas para melhorar os produtos dele, e pessoas podem revisar trechos.

**Dá para salvar as duas chaves.** Em Ajustes, escolha Groq ou Gemini, cole a chave e toque em
Conectar; depois faça o mesmo com o outro. Em "Usar as duas chaves" você escolhe qual vem primeiro
e liga "Trocar sozinha": quando a primeira estoura o limite do plano grátis, recusa a chave, sai do
ar ou demora demais, a outra responde na mesma hora, e a mensagem mostra uma nota ("O Groq atingiu o
limite…, então quem respondeu foi o Gemini."). A que falhou fica uns minutos no fim da fila (2 min
no limite, 10 min se a chave foi recusada) para a próxima mensagem não esperar outra falha. Se a
IA recusar o conteúdo pelo filtro de segurança, a outra **não** é usada. Com as duas chaves, a
conversa pode ir para qualquer um dos dois serviços.

O painel escolhe sozinho o melhor modelo disponível para cada chave (dá para trocar em Ajustes).
As chaves ficam **dentro do cofre criptografado** e vão direto do navegador para o serviço,
no cabeçalho do pedido (nunca no endereço). Em cada mensagem vão: as instruções, a
memória, as últimas 12 mensagens e, se a opção estiver ligada, um resumo do dia (tarefas,
hábitos, água, treino, lembretes, clima e jogos). O diário só vai se você ligar "Deixar ler o
diário". Não mande senhas, documentos nem dados de outras pessoas. Os planos grátis têm limite
por minuto e por dia; quando acaba, a assistente avisa em português.

## Clima, lembretes e basquete

- **Clima em Nova Mutum** (Open-Meteo, sem chave): agora, próximas horas e próximos dias,
  sensação, chuva, UV, a **melhor hora para treinar ou jogar lá fora** e avisos (trovoada,
  calorão, UV alto). O site busca ao vivo a cada 25 minutos; sem internet, usa a cópia de
  `data/dia.js`.
- **Lembretes**: com hora, todo dia, de segunda a sexta, toda semana ou uma vez. Também há
  **água** (de quanto em quanto tempo, entre que horas), **hora do treino** e **resumo da manhã**.
  Os seus lembretes ficam no cofre e avisam com o painel aberto; água e treino não têm texto
  pessoal, ficam fora do cofre e avisam até com o painel trancado.
  **Limite honesto:** sem servidor, nada toca com o site fechado; a aba precisa estar aberta.
  Com a aba em segundo plano, o aviso vai para o Windows (se você permitir as notificações) com
  um texto genérico ("Abra o Painel da Vida para ver"), porque o Windows guarda o histórico das
  notificações; o texto completo aparece dentro do painel.
- **Basquete**: placar real da NBA (o mesmo placar público que o site da ESPN usa; não é uma API
  oficial, então pode mudar sem aviso). Atualiza a cada minuto com jogo rolando e a cada 10
  minutos no resto do tempo. Escolha o seu time (os jogos dele ganham destaque e estrela), veja
  hoje e ontem, cestinhas, link para a ESPN e "Melhores momentos". Se a internet falhar, aparece
  a cópia de `data/dia.js`; se ela for antiga, jogo que estava rolando aparece como **placar
  parcial** (nunca como "ao vivo"). Todo dia tem uma **curiosidade** nova (62 escritas à mão, com
  o botão "Outra curiosidade").
- **Quadra**: **desafio de arremesso** com 10 arremessos por dia, das mesmas posições para o dia
  todo (de 2,5 m a 8,5 m; da linha de 3 vale 3, swish vale +1; máximo 34). Segure o botão e
  solte com o marcador na faixa verde, que fica mais estreita de longe. Funciona com mouse, toque,
  Espaço e leitor de tela (um clique começa e outro solta), e guarda o recorde. Depois do desafio,
  **treino livre**. Embaixo, o **quiz do dia**: 3 perguntas (de 40) com explicação.

## Como abrir no PC

1. Baixe ou clone esta pasta.
2. Dê dois cliques em `index.html`. Pronto: funciona direto do arquivo (`file://`).

Os seus dados (tarefas, hábitos, diário etc.) ficam **só no navegador** em que você abriu o
painel, no `localStorage`, na chave `painel.v1`. Nada pessoal vai para o repositório.
Cada navegador (e cada endereço, como `file://` e `github.io`) guarda os dados separadamente;
para levar de um para outro, use o backup (veja abaixo).

## Como publicar no GitHub Pages

O workflow `.github/workflows/atualizar-dados.yml` já faz tudo: atualiza as notícias
uma vez por dia e publica o site no GitHub Pages. Você só precisa criar o repositório e
ligar o Pages uma vez.

### Com o GitHub CLI (`gh`)

```powershell
winget install --id GitHub.cli
```

```powershell
gh auth login
```

Dentro da pasta do projeto:

```powershell
gh repo create painel-da-vida --public --source . --remote origin --push
```

Depois, no site do GitHub, abra o repositório e vá em **Settings → Pages → Build and deployment →
Source: GitHub Actions**. Em seguida, em **Actions → Atualizar notícias e publicar → Run workflow**,
rode o workflow uma vez. O endereço do site aparece no resumo da execução e será
`https://SEU-USUARIO.github.io/painel-da-vida/`.

### Sem o `gh`

1. Crie um repositório público chamado `painel-da-vida` em <https://github.com/new>
   (sem README, sem .gitignore).
2. Na pasta do projeto, rode (troque `SEU-USUARIO`):

```powershell
git remote add origin https://github.com/SEU-USUARIO/painel-da-vida.git
```

```powershell
git push -u origin main
```

3. Faça o passo **Settings → Pages → Source: GitHub Actions** e rode o workflow, como acima.

> Os commits deste projeto foram feitos com a identidade local `Luca <luca@painel-da-vida.invalid>`.
> Para usar a sua, rode `git config user.name "Seu nome"` e `git config user.email "seu-email"`
> dentro da pasta antes dos próximos commits.

## Como as notícias chegam

`scripts/atualizar-dados.mjs` (Node 20 ou mais novo, sem dependências) baixa feeds RSS de
veículos jornalísticos e gera `data/dia.js`, que o site carrega com
`<script src="data/dia.js">` (por isso funciona também em `file://`). O mesmo arquivo guarda
uma cópia da previsão do tempo e dos jogos da NBA de ontem e de hoje: o site busca os dois ao
vivo, e a cópia só aparece quando a busca falha.

- Categorias: Ciência e Espaço, Tecnologia e IA, Brasil e Mundo, Curiosidades e Esportes
  (com NBA). Ciência, espaço e descobertas têm prioridade.
- Regras: só itens das últimas 48 horas, sem duplicadas, no máximo 15, todas em português do
  Brasil. Cada item traz título, fonte, data, link e um resumo tirado do próprio
  feed, sem HTML e cortado em cerca de 200 caracteres. Nada é reescrito ou inventado.
  Posts de oferta, cupom e apostas são descartados.
- "Hoje na história" vem da API pública da Wikimedia (feed `onthisday`), **só em português**
  (Wikipédia lusófona): fatos destacados do dia; se faltarem, acontecimentos; se ainda faltarem,
  nascimentos e mortes. Há dois endereços e uma segunda tentativa; nunca cai para o inglês.
- Fontes usadas (todas testadas em 01/12/2026): Revista Pesquisa FAPESP, Jornal da USP,
  Inovação Tecnológica, g1 Tecnologia, Tecnoblog, Canaltech,
  Olhar Digital, TecMundo, Agência Brasil, BBC News Brasil, g1 Mundo, DW Brasil, ONU News,
  Folha, Superinteressante, Revista Galileu, Aventuras na História, ge (com ge Basquete, para a
  NBA), Agência Brasil Esportes e Gazeta Esportiva. A lista fica no começo do script.

No site aparece "atualizado em [data e hora]". Se os dados tiverem mais de 36 horas, um
aviso discreto aparece. Se não houver dados, o painel explica como gerar, sem notícias de exemplo.

### Atualizar as notícias à mão

```powershell
node scripts/atualizar-dados.mjs
```

Para só testar se cada feed responde (não grava nada):

```powershell
node scripts/atualizar-dados.mjs --testar-feeds
```

No GitHub: **Actions → Atualizar notícias e publicar → Run workflow**.

### Limites do agendamento do GitHub Actions

Conferido na documentação oficial
([Events that trigger workflows → schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule))
em 01/12/2026:

- O horário é em UTC. Execuções agendadas **podem atrasar** em períodos de muito uso,
  principalmente no começo de cada hora, e em carga muito alta **algumas podem ser descartadas**.
  Por isso o painel usa minutos quebrados, como a documentação sugere, e **duas** execuções:
  `17 9 * * *` (5h17 em Cuiabá) e uma reserva `47 12 * * *` (8h47), que só atualiza se a primeira
  não tiver acontecido (`--se-necessario`).
- O agendamento só roda a partir da **branch padrão** (`main`) e usa o último commit dela.
- Em repositório **público**, o GitHub **desativa o agendamento depois de 60 dias sem atividade**
  no repositório. Para evitar isso, toda execução religa o próprio workflow pela API do GitHub
  (`PUT /repos/{dono}/{repo}/actions/workflows/atualizar-dados.yml/enable`), além do commit
  diário das notícias. Se mesmo assim ele for desligado, reative em **Actions → Atualizar
  notícias e publicar → Enable workflow**.
- O intervalo mínimo entre execuções agendadas é de 5 minutos.

Se um dia a atualização falhar, o site continua funcionando com os dados anteriores e mostra o
aviso de "mais de 36 horas".

## Backup (PC → celular)

Em **Configurações**:

- **Exportar backup** baixa um arquivo `painel-da-vida-backup-AAAA-MM-DD.json` com todos os seus
  dados, criptografado. Em outro aparelho ele abre com o mesmo usuário e PIN; se lá você usar
  outro PIN (ou se a trava da digital estava ligada), o painel pede o código de recuperação de
  quando o backup foi feito.
- **Importar backup** lê esse arquivo, confere se é válido, mostra um resumo e só então
  substitui os dados (uma cópia dos dados anteriores fica guardada no navegador).
- **Apagar tudo** pede confirmação duas vezes (é preciso digitar APAGAR).

Para levar do PC para o celular: exporte no PC, mande o arquivo para o celular (e-mail para
você mesmo, nuvem, cabo) e importe no celular, no site publicado.
O arquivo de backup tem seus dados pessoais: não o coloque no repositório (o `.gitignore` já
ignora esses arquivos).

## Testes

```powershell
node --test
```

190 testes com `node:test`, sem dependências: data local (inclusive às 22h30 em Cuiabá, quando
o UTC já virou o dia), virada do dia, sequência de hábitos, sorteio da ideia do dia, progressão
do treino, migração e validação do backup, leitura, limpeza e filtragem das notícias, "Hoje na
história" só em português, cofre criptografado (usuário + PIN, código de recuperação, troca de
PIN, PINs fáceis, backup protegido, trava da digital com autenticador falso), calendário até
2035, datas importantes, água, busca e vídeos. Também: leitura do clima e melhor hora para
treinar; horários dos lembretes (água, treino, resumo, sem repetir aviso); placar da NBA (dados
quebrados descartados, cópia velha vira "placar parcial"), destaque do jogo, quiz sem repetir
pergunta no dia e a física do arremesso (centro da faixa sempre cai, fora da faixa nunca); e a
assistente (chave só no cabeçalho, mensagens do Groq e do Gemini, memória sem repetir, ações e
resumo do dia com no máximo 4.000 caracteres, sem supor pronomes, e a troca entre as duas chaves:
ordem, descanso de quem falhou, quando trocar e quando não trocar).

## Detalhes úteis

- **Datas**: o "hoje" é sempre a data local do aparelho (`getFullYear/getMonth/getDate`),
  nunca `toISOString()`.
- **Tarefas**: as de hoje que não forem concluídas continuam no dia seguinte, marcadas
  "de ontem". Planos com data entram sozinhos em "Vou fazer hoje" no dia certo. No celular,
  mova pelo botão "⋯"; no computador também dá para arrastar.
- **Treino**: três níveis. Ao concluir, responda fácil / ok / difícil: dois "fácil" seguidos
  sobem o nível e um "difícil" desce. Pare se sentir dor.
- **Ideia do dia**: 156 ideias em ordem embaralhada fixa, sem repetir até o ciclo acabar.
  Depois das 19h aparecem 3 perguntas de reflexão que levam ao diário.
- **Modo simulação** (para testar outro dia ou horário sem mexer nos seus dados):
  abra `index.html?simular=2026-12-06T20:30`. Ele usa uma chave separada (`painel.v1.simulacao`).
- **Migração de dados**: o esquema tem número de versão. Para mudar no futuro, aumente
  `VERSAO_ESQUEMA` em `js/armazenamento.js` e acrescente o passo em `MIGRACOES`.
- **Cache depois de publicar**: os scripts e o CSS são carregados com `?v=AAAA-MM-DD` no
  `index.html`. Ao publicar uma versão nova, troque essa data em todas as linhas para o navegador
  não misturar arquivos novos com antigos guardados no cache.

## Estrutura

```
index.html                 página
css/estilo.css             temas claro e escuro
css/fontes.css, fonts/     fontes locais (licença em fonts/LICENCAS.txt)
js/nucleo.js               regras (datas, tarefas, hábitos, ideias, treino, histórico)
js/armazenamento.js        localStorage, migração e backup
js/cofre.js                criptografia (usuário + PIN, código de recuperação, trava da digital)
js/digital.js              trava da digital / Windows Hello (WebAuthn + PRF)
js/exercicios.js           57 exercícios e o plano semanal
js/ideias.js               156 ideias e 30 perguntas de reflexão
js/globo.js                globo pixelado (canvas)
js/clima.js                previsão do tempo (Open-Meteo): leitura, melhor hora, avisos
js/lembretes.js            horários dos lembretes (água, treino, resumo e os seus)
js/basquete.js             placar da NBA, curiosidades, quiz e a física do arremesso
js/arremesso.js            desenho do arremesso (canvas)
js/assistente.js           assistente: pedidos ao Groq/Gemini, memória e contexto
js/painel-extra.js         cartões de clima, lembretes, basquete e quadra
js/painel-ia.js            gaveta da assistente
js/app.js                  interface
data/dia.js                notícias, história, clima e NBA do dia (gerado)
scripts/atualizar-dados.mjs
scripts/lib/noticias.mjs   leitura e seleção das notícias
tests/                     testes (node --test)
.github/workflows/         agendamento e publicação
```
