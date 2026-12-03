#!/usr/bin/env node
/**
 * Painel da Vida — atualiza data/dia.js com:
 *  - notícias reais de feeds RSS/Atom de veículos jornalísticos estabelecidos;
 *  - "Hoje na história" (API pública da Wikimedia, feed onthisday);
 *  - previsão do tempo de Nova Mutum (Open-Meteo) e jogos da NBA de ontem e hoje (placar da ESPN).
 *    O site também busca esses dois ao vivo; o que fica aqui é a reserva para quando não der.
 *
 * Uso:
 *   node scripts/atualizar-dados.mjs                 gera data/dia.js
 *   node scripts/atualizar-dados.mjs --testar-feeds  testa cada feed e mostra o resultado (não grava)
 *   node scripts/atualizar-dados.mjs --se-necessario só atualiza se data/dia.js ainda não for de hoje
 *
 * Requer Node 20 ou mais novo (fetch nativo). Sem dependências.
 * Nenhuma notícia é reescrita ou inventada: tudo vem do próprio feed.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  diaNoFuso,
  escolherFatosDoDia,
  extrairItens,
  filtrarRecentes,
  limparItem,
  montarArquivoDia,
  removerDuplicadas,
  selecionarNoticias
} from './lib/noticias.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = resolve(RAIZ, 'data', 'dia.js');
// Os mesmos módulos que o site usa: a previsão e os jogos saem no mesmo formato.
const exigir = createRequire(import.meta.url);
const clima = exigir('../js/clima.js');
const basquete = exigir('../js/basquete.js');
const FUSO = 'America/Cuiaba';
const USER_AGENT = 'PainelDaVida/1.0 (leitor pessoal de RSS; Node.js)';
// O placar da ESPN recusa (HTTP 403) nomes com "(Node.js)"; testado em 02/12/2026.
const USER_AGENT_API = 'PainelDaVida/1.0';
const TEMPO_LIMITE_MS = 20000;

/**
 * Feeds testados um a um em 01/12/2026 com `--testar-feeds`. Ficaram só os que responderam
 * com notícias datadas. Descartados no teste: ESA (404), Revista Galileu /rss/ultimas (404),
 * Mega Curioso (sem RSS), Agência FAPESP (itens sem data), g1 Ciência e Saúde, g1 Brasil,
 * g1 Planeta Bizarro, Ciência Hoje e Canaltech Espaço (sem nada nas últimas 48 h),
 * Space.com (muito entretenimento) e CBS Sports (conteúdo de apostas).
 * Em 01/12/2026 também saíram NASA, ScienceDaily e ESPN: agora todas as notícias são em português do Brasil.
 *
 * Categoria: ciencia | tecnologia | brasil-mundo | curiosidades | esportes.
 * Todas as fontes são em português do Brasil (idioma "pt").
 */
export const FEEDS = [
  // Ciência e Espaço
  { nome: 'Revista Pesquisa FAPESP', url: 'https://revistapesquisa.fapesp.br/feed/', categoria: 'ciencia', idioma: 'pt' },
  { nome: 'Jornal da USP', url: 'https://jornal.usp.br/editorias/ciencias/feed/', categoria: 'ciencia', idioma: 'pt' },
  { nome: 'Inovação Tecnológica', url: 'https://www.inovacaotecnologica.com.br/boletim/rss.xml', categoria: 'ciencia', idioma: 'pt' },
  // Tecnologia e IA
  { nome: 'g1 Tecnologia', url: 'https://g1.globo.com/rss/g1/tecnologia/', categoria: 'tecnologia', idioma: 'pt' },
  { nome: 'Tecnoblog', url: 'https://tecnoblog.net/feed/', categoria: 'tecnologia', idioma: 'pt' },
  { nome: 'Canaltech', url: 'https://canaltech.com.br/rss/', categoria: 'tecnologia', idioma: 'pt' },
  { nome: 'Olhar Digital', url: 'https://olhardigital.com.br/feed/', categoria: 'tecnologia', idioma: 'pt' },
  { nome: 'TecMundo', url: 'https://rss.tecmundo.com.br/feed', categoria: 'tecnologia', idioma: 'pt' },
  // Brasil e Mundo
  { nome: 'Agência Brasil', url: 'https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml', categoria: 'brasil-mundo', idioma: 'pt' },
  { nome: 'Agência Brasil Internacional', url: 'https://agenciabrasil.ebc.com.br/rss/internacional/feed.xml', categoria: 'brasil-mundo', idioma: 'pt' },
  { nome: 'BBC News Brasil', url: 'https://feeds.bbci.co.uk/portuguese/rss.xml', categoria: 'brasil-mundo', idioma: 'pt' },
  { nome: 'g1 Mundo', url: 'https://g1.globo.com/rss/g1/mundo/', categoria: 'brasil-mundo', idioma: 'pt' },
  { nome: 'DW Brasil', url: 'https://rss.dw.com/rdf/rss-br-all', categoria: 'brasil-mundo', idioma: 'pt' },
  { nome: 'ONU News', url: 'https://news.un.org/feed/subscribe/pt/news/all/rss.xml', categoria: 'brasil-mundo', idioma: 'pt' },
  { nome: 'Folha Mundo', url: 'https://feeds.folha.uol.com.br/mundo/rss091.xml', categoria: 'brasil-mundo', idioma: 'pt' },
  // Curiosidades
  { nome: 'Superinteressante', url: 'https://super.abril.com.br/feed', categoria: 'curiosidades', idioma: 'pt' },
  { nome: 'Revista Galileu', url: 'https://revistagalileu.globo.com/rss/galileu/', categoria: 'curiosidades', idioma: 'pt' },
  { nome: 'Aventuras na História', url: 'https://aventurasnahistoria.com.br/feed/', categoria: 'curiosidades', idioma: 'pt' },
  // Esportes (incluindo NBA)
  { nome: 'ge', url: 'https://ge.globo.com/rss/ge/', categoria: 'esportes', idioma: 'pt' },
  { nome: 'ge Basquete', url: 'https://ge.globo.com/rss/ge/basquete/', categoria: 'esportes', idioma: 'pt' },
  { nome: 'Agência Brasil Esportes', url: 'https://agenciabrasil.ebc.com.br/rss/esportes/feed.xml', categoria: 'esportes', idioma: 'pt' },
  { nome: 'Gazeta Esportiva', url: 'https://www.gazetaesportiva.com/feed/', categoria: 'esportes', idioma: 'pt' }
];

/** Decodifica respeitando o charset do feed (há feeds brasileiros em ISO-8859-1). */
function decodificar(buffer, tipo) {
  const bytes = new Uint8Array(buffer);
  let charset = /charset=["']?([\w-]+)/i.exec(tipo || '')?.[1];
  if (!charset) {
    const inicio = new TextDecoder('latin1').decode(bytes.slice(0, 300));
    charset = /encoding=["']([\w-]+)["']/i.exec(inicio)?.[1];
  }
  try {
    return new TextDecoder((charset || 'utf-8').toLowerCase()).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

async function baixar(url, aceitar, agente) {
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);
  try {
    const resposta = await fetch(url, {
      headers: { 'User-Agent': agente || USER_AGENT, Accept: aceitar },
      redirect: 'follow',
      signal: controle.signal
    });
    if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
    return decodificar(await resposta.arrayBuffer(), resposta.headers.get('content-type'));
  } catch (erro) {
    if (erro.name === 'AbortError') throw new Error('tempo esgotado (' + TEMPO_LIMITE_MS / 1000 + ' s)');
    throw erro;
  } finally {
    clearTimeout(limite);
  }
}

const ACEITAR_FEED = 'application/rss+xml, application/atom+xml, application/rdf+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5';

async function lerFeed(fonte, agoraMs) {
  const xml = await baixar(fonte.url, ACEITAR_FEED);
  const brutos = extrairItens(xml);
  if (!brutos.length) throw new Error('nenhum item encontrado (não parece RSS/Atom)');
  const limpos = brutos.map((i) => limparItem(i, fonte)).filter(Boolean);
  const comData = limpos.filter((i) => Number.isFinite(i.data));
  return { total: brutos.length, comData: comData.length, recentes: filtrarRecentes(limpos, agoraMs) };
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Wikimedia "onthisday", só em português (Wikipédia lusófona). Pede o feed completo do dia
 * ("all") em dois endereços, com uma segunda tentativa, e usa fatos destacados, depois
 * acontecimentos e, se ainda faltar, nascimentos e mortes. Nunca cai para o inglês.
 */
async function hojeNaHistoria(mes, dia) {
  const mm = String(mes).padStart(2, '0');
  const dd = String(dia).padStart(2, '0');
  const enderecos = [
    `https://api.wikimedia.org/feed/v1/wikipedia/pt/onthisday/all/${mm}/${dd}`,
    `https://pt.wikipedia.org/api/rest_v1/feed/onthisday/all/${mm}/${dd}`
  ];
  const registro = [];
  for (let rodada = 0; rodada < 2; rodada++) {
    if (rodada > 0) await esperar(5000);
    for (const url of enderecos) {
      try {
        const json = JSON.parse(await baixar(url, 'application/json'));
        const fatos = escolherFatosDoDia(json);
        registro.push(`${url} -> ${fatos.length} fatos`);
        if (fatos.length >= 2) return { idioma: 'pt', fonte: 'Wikipédia', itens: fatos, registro };
      } catch (erro) {
        registro.push(`${url} -> falhou (${erro.message})`);
      }
    }
  }
  return { idioma: 'pt', fonte: 'Wikipédia', itens: [], registro };
}

/** Previsão do tempo de Nova Mutum (Open-Meteo). Se falhar, devolve null e o resto segue. */
async function previsaoDoTempo(agoraMs) {
  try {
    const json = JSON.parse(await baixar(clima.urlPrevisao(), 'application/json', USER_AGENT_API));
    return clima.normalizar(json, agoraMs);
  } catch (erro) {
    console.log(`Clima: falhou (${erro.message}).`);
    return null;
  }
}

/** Jogos da NBA de ontem e de hoje (placar da ESPN). Se falhar, o dia fica sem jogos. */
async function jogosDaNba(hojeChave, agoraMs) {
  const ontem = new Date(Date.UTC(...hojeChave.split('-').map((n, i) => (i === 1 ? n - 1 : +n))) - 86400000)
    .toISOString().slice(0, 10);
  const dias = {};
  for (const chave of [ontem, hojeChave]) {
    try {
      const json = JSON.parse(await baixar(basquete.urlPlacar(chave), 'application/json', USER_AGENT_API));
      dias[chave] = basquete.normalizarPlacar(json, agoraMs).jogos;
    } catch (erro) {
      console.log(`NBA ${chave}: falhou (${erro.message}).`);
    }
  }
  return Object.keys(dias).length ? { atualizadoEm: agoraMs, dias } : null;
}

function data(ms) {
  return Number.isFinite(ms) ? new Date(ms).toLocaleString('pt-BR', { timeZone: FUSO }) : '—';
}

async function testarFeeds(agoraMs) {
  console.log(`Testando ${FEEDS.length} feeds (agora: ${data(agoraMs)}, fuso ${FUSO})\n`);
  const resultados = await Promise.allSettled(FEEDS.map((f) => lerFeed(f, agoraMs)));
  let ok = 0;
  resultados.forEach((r, i) => {
    const f = FEEDS[i];
    const rotulo = `[${f.categoria}/${f.idioma}] ${f.nome}`;
    if (r.status === 'fulfilled') {
      const v = r.value;
      const util = v.recentes.length > 0;
      if (util) ok += 1;
      const maisRecente = v.recentes.reduce((m, x) => Math.max(m, x.data), -Infinity);
      console.log(`${util ? 'OK   ' : 'VAZIO'} ${rotulo}: ${v.total} itens, ${v.comData} com data, ${v.recentes.length} nas últimas 48 h` +
        (util ? ` (mais recente: ${data(maisRecente)})\n      ex.: ${v.recentes[0].titulo}` : ''));
    } else {
      console.log(`FALHA ${rotulo}: ${r.reason.message}  <${f.url}>`);
    }
  });
  console.log(`\n${ok} de ${FEEDS.length} feeds com notícias recentes.`);
  const { mes, dia } = diaNoFuso(agoraMs, FUSO);
  const historia = await hojeNaHistoria(mes, dia);
  console.log('\nHoje na história:\n  ' + historia.registro.join('\n  '));
  const tempo = await previsaoDoTempo(agoraMs);
  console.log(`\nClima: ${tempo ? clima.resumo(tempo, diaNoFuso(agoraMs, FUSO).chave, agoraMs) : 'sem dados'}`);
  const nba = await jogosDaNba(diaNoFuso(agoraMs, FUSO).chave, agoraMs);
  console.log(`NBA: ${nba ? Object.entries(nba.dias).map(([k, v]) => `${k}: ${v.length} jogos`).join(', ') : 'sem dados'}`);
}

async function principal() {
  const agoraMs = Date.now();
  if (process.argv.includes('--testar-feeds')) {
    await testarFeeds(agoraMs);
    return;
  }

  // Execução de reserva do agendamento: se o arquivo já é de hoje, não faz nada.
  if (process.argv.includes('--se-necessario')) {
    const hoje = diaNoFuso(agoraMs, FUSO).chave;
    const atual = await readFile(SAIDA, 'utf8').catch(() => '');
    const diaAtual = (atual.match(/"dia":\s*"(\d{4}-\d{2}-\d{2})"/) || [])[1];
    if (diaAtual === hoje) {
      console.log(`data/dia.js já é de hoje (${hoje}). Nada a fazer.`);
      return;
    }
  }

  const resultados = await Promise.allSettled(FEEDS.map((f) => lerFeed(f, agoraMs)));
  const todas = [];
  const falhas = [];
  resultados.forEach((r, i) => {
    if (r.status === 'fulfilled') todas.push(...r.value.recentes);
    else falhas.push(`${FEEDS[i].nome}: ${r.reason.message}`);
  });

  const noticias = selecionarNoticias(removerDuplicadas(todas));
  const hojeCuiaba = diaNoFuso(agoraMs, FUSO);
  const historia = await hojeNaHistoria(hojeCuiaba.mes, hojeCuiaba.dia);
  const tempo = await previsaoDoTempo(agoraMs);
  const nba = await jogosDaNba(hojeCuiaba.chave, agoraMs);

  console.log(`Feeds lidos: ${FEEDS.length - falhas.length}/${FEEDS.length}. Itens das últimas 48 h: ${todas.length}. Escolhidas: ${noticias.length}.`);
  if (falhas.length) console.log('Feeds com falha (ignorados nesta execução):\n  ' + falhas.join('\n  '));
  console.log(`Hoje na história (${historia.idioma}): ${historia.itens.length} fatos.`);
  console.log(`Clima: ${tempo ? tempo.dias.length + ' dias de previsão' : 'sem dados (o site busca ao vivo)'}.`);
  console.log(`NBA: ${nba ? Object.entries(nba.dias).map(([k, v]) => `${k}: ${v.length} jogos`).join(', ') : 'sem dados (o site busca ao vivo)'}.`);

  if (!noticias.length) {
    console.error('Nenhuma notícia válida foi encontrada. O arquivo data/dia.js anterior foi mantido.');
    process.exitCode = 1;
    return;
  }

  const dados = {
    versao: 1,
    geradoEm: agoraMs,
    dia: hojeCuiaba.chave,
    fusoHorario: FUSO,
    noticias,
    historia: { dia: hojeCuiaba.chave, idioma: historia.idioma, fonte: historia.fonte, itens: historia.itens },
    clima: tempo,
    nba
  };
  await mkdir(dirname(SAIDA), { recursive: true });
  await writeFile(SAIDA, montarArquivoDia(dados), 'utf8');
  console.log(`Gravado: ${SAIDA}`);
  const porCategoria = {};
  for (const n of noticias) {
    const chave = n.categoria + (n.idioma === 'en' ? ' (EN)' : '');
    porCategoria[chave] = (porCategoria[chave] || 0) + 1;
  }
  console.log('Por categoria:', JSON.stringify(porCategoria));
}

principal().catch((erro) => {
  console.error('Erro inesperado:', erro);
  process.exitCode = 1;
});
