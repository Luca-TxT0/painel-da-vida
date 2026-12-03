/**
 * Painel da Vida — funções puras (sem rede) para ler feeds RSS/Atom, limpar o texto
 * e escolher as notícias do dia. Usadas por scripts/atualizar-dados.mjs e pelos testes.
 *
 * Nada aqui reescreve ou inventa notícia: título, resumo, fonte, data e link vêm do
 * próprio feed. Só tiramos o HTML e cortamos o resumo em cerca de 200 caracteres.
 */

export const LIMITE_HORAS = 48;
export const MAX_NOTICIAS = 15;
export const TAMANHO_RESUMO = 200;
export const PRIORIDADE = ['ciencia', 'tecnologia', 'brasil-mundo', 'curiosidades', 'esportes'];
/** Vagas por categoria (15 no total), todas em português do Brasil. Ciência tem mais vagas. */
export const COTAS_PT = { ciencia: 5, tecnologia: 3, 'brasil-mundo': 3, curiosidades: 2, esportes: 2 };
/** Notícias em inglês: nenhuma (o painel é todo em português do Brasil). */
export const COTA_EN = 0;
export const MAX_POR_FONTE = 3;

const ENTIDADES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ',
  ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', sbquo: '‚',
  ldquo: '“', rdquo: '”', bdquo: '„', middot: '·', bull: '•', copy: '©', reg: '®', trade: '™',
  deg: '°', ordm: 'º', ordf: 'ª', euro: '€', pound: '£', cent: '¢', sect: '§', para: '¶',
  times: '×', divide: '÷', iexcl: '¡', iquest: '¿', shy: '', prime: '′', Prime: '″',
  Agrave: 'À', Aacute: 'Á', Acirc: 'Â', Atilde: 'Ã', Auml: 'Ä', Aring: 'Å', AElig: 'Æ', Ccedil: 'Ç',
  Egrave: 'È', Eacute: 'É', Ecirc: 'Ê', Euml: 'Ë', Igrave: 'Ì', Iacute: 'Í', Icirc: 'Î', Iuml: 'Ï',
  Ntilde: 'Ñ', Ograve: 'Ò', Oacute: 'Ó', Ocirc: 'Ô', Otilde: 'Õ', Ouml: 'Ö', Oslash: 'Ø',
  Ugrave: 'Ù', Uacute: 'Ú', Ucirc: 'Û', Uuml: 'Ü', Yacute: 'Ý', szlig: 'ß',
  agrave: 'à', aacute: 'á', acirc: 'â', atilde: 'ã', auml: 'ä', aring: 'å', aelig: 'æ', ccedil: 'ç',
  egrave: 'è', eacute: 'é', ecirc: 'ê', euml: 'ë', igrave: 'ì', iacute: 'í', icirc: 'î', iuml: 'ï',
  ntilde: 'ñ', ograve: 'ò', oacute: 'ó', ocirc: 'ô', otilde: 'õ', ouml: 'ö', oslash: 'ø',
  ugrave: 'ù', uacute: 'ú', ucirc: 'û', uuml: 'ü', yacute: 'ý', yuml: 'ÿ'
};

const tem = (objeto, chave) => Object.prototype.hasOwnProperty.call(objeto, chave);

/** Troca &amp; &#233; &#xE9; etc. pelos caracteres de verdade. */
export function decodificarEntidades(texto) {
  return String(texto ?? '').replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);/g, (inteiro, corpo) => {
    if (corpo[0] === '#') {
      const hexa = corpo[1] === 'x' || corpo[1] === 'X';
      const codigo = parseInt(corpo.slice(hexa ? 2 : 1), hexa ? 16 : 10);
      if (!Number.isFinite(codigo) || codigo <= 0 || codigo > 0x10ffff || (codigo >= 0xd800 && codigo <= 0xdfff)) return '';
      return String.fromCodePoint(codigo);
    }
    if (tem(ENTIDADES, corpo)) return ENTIDADES[corpo];
    const minusculo = corpo.toLowerCase();
    if (tem(ENTIDADES, minusculo)) return ENTIDADES[minusculo];
    return inteiro;
  });
}

function removerCdata(texto) {
  return String(texto ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

const RE_TAG = /<\/?[a-zA-Z][^>]*>/g;

/** Texto puro: sem HTML, sem entidades, sem caracteres de controle, espaços normalizados. */
export function removerHtml(entrada) {
  let t = removerCdata(entrada);
  t = decodificarEntidades(t); // HTML que veio escapado (&lt;p&gt;) vira tag e sai no passo seguinte
  t = t.replace(/<(script|style|noscript|iframe|svg|figure)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  t = t.replace(/<!--[\s\S]*?-->/g, ' ');
  t = t.replace(RE_TAG, ' ');
  t = decodificarEntidades(t); // entidades duplas, como &amp;quot;
  t = t.replace(RE_TAG, ' ');
  t = t.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\u2060\uFEFF]/g, '');
  return t.replace(/\s+/g, ' ').trim();
}

/** Corta em cerca de N caracteres, sem quebrar palavra nem emoji, e termina com reticências. */
export function cortarResumo(texto, limite = TAMANHO_RESUMO) {
  const t = String(texto ?? '').trim();
  const caracteres = Array.from(t);
  if (caracteres.length <= limite) return t;
  let corte = caracteres.slice(0, limite).join('');
  const espaco = corte.lastIndexOf(' ');
  if (espaco > limite * 0.6) corte = corte.slice(0, espaco);
  return corte.replace(/[\s,.;:!?\-–—(\["'“‘]+$/u, '') + '…';
}

/** Aceita só links http/https. */
export function linkSeguro(url) {
  try {
    const u = new URL(String(url ?? '').trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

function escaparRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function conteudoDaTag(bloco, nome) {
  const n = escaparRegex(nome);
  const m = new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + n + '\\s*>', 'i').exec(bloco);
  return m ? m[1] : '';
}

function atributo(atributos, nome) {
  const m = new RegExp('(?:^|\\s)' + escaparRegex(nome) + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(atributos);
  return m ? decodificarEntidades(m[1] ?? m[2] ?? '') : '';
}

function extrairLink(bloco) {
  const re = /<link\b([^>]*?)(\/?)>/gi;
  let m;
  while ((m = re.exec(bloco))) {
    const href = atributo(m[1], 'href');
    if (href) {
      const rel = atributo(m[1], 'rel');
      if (!rel || rel === 'alternate') return href.trim();
      continue;
    }
    if (m[2] !== '/') {
      const fim = /<\/link\s*>/i.exec(bloco.slice(re.lastIndex));
      if (fim) {
        const texto = removerCdata(bloco.slice(re.lastIndex, re.lastIndex + fim.index)).trim();
        if (texto && !texto.includes('<')) return decodificarEntidades(texto);
      }
    }
  }
  const guid = /<guid\b([^>]*)>([\s\S]*?)<\/guid\s*>/i.exec(bloco);
  if (guid && !/isPermaLink\s*=\s*["']false["']/i.test(guid[1])) {
    const valor = decodificarEntidades(removerCdata(guid[2]).trim());
    if (/^https?:\/\//i.test(valor)) return valor;
  }
  return '';
}

const MESES_PT = { jan: 'Jan', fev: 'Feb', mar: 'Mar', abr: 'Apr', mai: 'May', jun: 'Jun', jul: 'Jul', ago: 'Aug', set: 'Sep', out: 'Oct', nov: 'Nov', dez: 'Dec' };

/** Interpreta datas de RSS (RFC 822) e Atom (ISO 8601). Devolve milissegundos ou NaN. */
export function interpretarData(texto) {
  let t = removerCdata(texto).trim();
  if (!t) return NaN;
  let ms = Date.parse(t);
  if (Number.isFinite(ms)) return ms;
  t = t.replace(/^[A-Za-zÀ-ÿ]{2,}\.?,\s*/, '');
  t = t.replace(/\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?/gi, (inteiro, mes) => MESES_PT[mes.toLowerCase()] || inteiro);
  t = t.replace(/\bBRST\b/, '-0200').replace(/\bBRT\b/, '-0300').replace(/\bAMT\b/, '-0400');
  ms = Date.parse(t);
  return Number.isFinite(ms) ? ms : NaN;
}

/** Lê os itens de um feed RSS 2.0, RSS 1.0 (RDF) ou Atom. */
export function extrairItens(xml) {
  const texto = String(xml ?? '');
  let blocos = texto.match(/<item\b[^>]*>[\s\S]*?<\/item\s*>/gi);
  if (!blocos || !blocos.length) blocos = texto.match(/<entry\b[^>]*>[\s\S]*?<\/entry\s*>/gi) || [];
  return blocos.map((bloco) => {
    const dataTexto = conteudoDaTag(bloco, 'pubDate') || conteudoDaTag(bloco, 'dc:date') ||
      conteudoDaTag(bloco, 'published') || conteudoDaTag(bloco, 'updated') || conteudoDaTag(bloco, 'a10:updated');
    let resumo = '';
    for (const nome of ['description', 'summary', 'media:description', 'content:encoded', 'content']) {
      resumo = removerHtml(conteudoDaTag(bloco, nome));
      if (resumo) break;
    }
    return {
      titulo: removerHtml(conteudoDaTag(bloco, 'title')),
      link: extrairLink(bloco),
      data: interpretarData(dataTexto),
      resumo
    };
  });
}

/** Normaliza o link para comparar duplicadas (sem www, sem parâmetros de rastreamento). */
export function normalizarLink(url) {
  try {
    const u = new URL(String(url ?? '').trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    for (const chave of [...u.searchParams.keys()]) {
      if (/^(utm_|mc_|at_)|^(fbclid|gclid|cmpid|xtor|ref|origin|source|ito|output|rss)$/i.test(chave)) u.searchParams.delete(chave);
    }
    const host = u.hostname.replace(/^(www|m|amp)\./i, '');
    const caminho = u.pathname.replace(/\/amp\/?$/i, '/').replace(/\/+$/, '');
    const busca = u.searchParams.toString();
    return (host + caminho + (busca ? '?' + busca : '')).toLowerCase();
  } catch {
    return '';
  }
}

export function normalizarTitulo(titulo) {
  return String(titulo ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function palavrasDoTitulo(titulo) {
  return new Set(normalizarTitulo(titulo).split(' ').filter((p) => p.length > 2));
}

/** Semelhança entre títulos (índice de Jaccard das palavras). */
export function similaridade(a, b) {
  const A = palavrasDoTitulo(a);
  const B = palavrasDoTitulo(b);
  if (!A.size || !B.size) return 0;
  let comuns = 0;
  for (const p of A) if (B.has(p)) comuns += 1;
  return comuns / (A.size + B.size - comuns);
}

/** Remove repetidas: mesmo link, mesmo título ou título muito parecido. Mantém a primeira. */
export function removerDuplicadas(itens, limiar = 0.6) {
  const saida = [];
  const links = new Set();
  const titulos = new Set();
  for (const item of itens) {
    const chaveLink = normalizarLink(item.link);
    const chaveTitulo = normalizarTitulo(item.titulo);
    if ((chaveLink && links.has(chaveLink)) || (chaveTitulo && titulos.has(chaveTitulo))) continue;
    if (saida.some((x) => similaridade(x.titulo, item.titulo) >= limiar)) continue;
    if (chaveLink) links.add(chaveLink);
    if (chaveTitulo) titulos.add(chaveTitulo);
    saida.push(item);
  }
  return saida;
}

/** Só itens com data válida das últimas N horas (aceita até 4 h "no futuro" por erro de fuso). */
export function filtrarRecentes(itens, agoraMs, horas = LIMITE_HORAS) {
  const inicio = agoraMs - horas * 3600000;
  const tolerancia = agoraMs + 4 * 3600000;
  return itens
    .filter((i) => Number.isFinite(i.data) && i.data >= inicio && i.data <= tolerancia)
    .map((i) => (i.data > agoraMs ? { ...i, data: agoraMs } : i));
}

/** Junta o item do feed com os dados da fonte e corta o resumo. Devolve null se faltar algo. */
export function limparItem(item, fonte) {
  const titulo = removerHtml(item?.titulo).slice(0, 300);
  const link = linkSeguro(item?.link);
  if (!titulo || !link || !fonte) return null;
  let resumo = cortarResumo(removerHtml(item?.resumo), TAMANHO_RESUMO);
  if (normalizarTitulo(resumo) === normalizarTitulo(titulo)) resumo = '';
  return {
    titulo,
    link,
    fonte: fonte.nome,
    categoria: fonte.categoria,
    idioma: fonte.idioma === 'en' ? 'en' : 'pt',
    data: item.data,
    resumo
  };
}

const RE_DESCOBERTA = /descobr|cientista|pesquisador|estudo|telesc[oó]pio|nasa\b|\besa\b|espa[cç]o|planeta|gal[aá]xia|f[oó]ssil|esp[eé]cie|asteroide|cometa|marte|universo|dinossauro|discover|scientist|researcher|study|telescope|planet|galaxy|fossil|species|asteroid|astronom|space/i;
const RE_NBA = /\bNBA\b/i;
/** Posts de oferta, cupom, vaga ou aposta não são notícia útil para o painel. */
const RE_PROMOCIONAL = /\b(ofertas?|promo[cç](ão|ões)|cupom|cupons|black friday|cyber monday|xepa|menor pre[cç]o|apostas?|palpites?|odds|best bets|coupon)\b|\b(por|baixa|custa|sai por) R\$\s?\d|\d+%\s?off|^home office:/i;

export function ehPromocional(item) {
  return RE_PROMOCIONAL.test(String(item?.titulo ?? ''));
}

/**
 * Escolhe até 15 notícias em português por cotas, com prioridade para ciência, espaço e
 * descobertas (e NBA em esportes). No máximo 3 por fonte, para variar. Posts promocionais
 * saem. Itens em inglês só entram se a cota de inglês for maior que zero (hoje é zero).
 */
export function selecionarNoticias(itens, opcoes = {}) {
  const max = opcoes.max ?? MAX_NOTICIAS;
  const cotasPt = opcoes.cotasPt ?? COTAS_PT;
  const cotaEn = opcoes.cotaEn ?? COTA_EN;
  const maxPorFonte = opcoes.maxPorFonte ?? MAX_POR_FONTE;

  const bonus = (i) => (RE_DESCOBERTA.test(i.titulo + ' ' + i.resumo) ? 6 * 3600000 : 0);
  const ordenados = itens.filter((i) => !ehPromocional(i)).sort((a, b) => (b.data + bonus(b)) - (a.data + bonus(a)));
  const escolhidos = [];
  const usados = new Set();
  const porFonte = new Map();
  const cabe = (i) => !usados.has(i) && (porFonte.get(i.fonte) || 0) < maxPorFonte;
  const pegar = (i) => {
    escolhidos.push(i);
    usados.add(i);
    porFonte.set(i.fonte, (porFonte.get(i.fonte) || 0) + 1);
  };
  const quantosEn = () => escolhidos.filter((i) => i.idioma === 'en').length;

  // 1) Inglês
  const ingles = ordenados.filter((i) => i.idioma === 'en');
  for (const categoria of ['ciencia', 'esportes']) {
    if (quantosEn() >= cotaEn) break;
    const candidato = ingles.find((i) => i.categoria === categoria && cabe(i));
    if (candidato) pegar(candidato);
  }
  for (const i of ingles) {
    if (quantosEn() >= cotaEn) break;
    if (cabe(i)) pegar(i);
  }

  // 2) Português, por cotas e prioridade
  const portugues = ordenados.filter((i) => i.idioma !== 'en');
  const temNba = () => escolhidos.some((i) => RE_NBA.test(i.titulo + ' ' + i.resumo));
  for (const categoria of PRIORIDADE) {
    let lista = portugues.filter((i) => i.categoria === categoria);
    if (categoria === 'esportes' && !temNba()) {
      lista = [...lista.filter((i) => RE_NBA.test(i.titulo + ' ' + i.resumo)), ...lista.filter((i) => !RE_NBA.test(i.titulo + ' ' + i.resumo))];
    }
    let n = 0;
    for (const i of lista) {
      if (n >= (cotasPt[categoria] || 0) || escolhidos.length >= max) break;
      if (cabe(i)) {
        pegar(i);
        n += 1;
      }
    }
  }

  // 3) Sobrou vaga (alguma categoria veio vazia)? Completa seguindo a prioridade.
  for (const categoria of PRIORIDADE) {
    for (const i of portugues) {
      if (escolhidos.length >= max) break;
      if (i.categoria === categoria && cabe(i)) pegar(i);
    }
  }

  return escolhidos
    .slice(0, max)
    .sort((a, b) => PRIORIDADE.indexOf(a.categoria) - PRIORIDADE.indexOf(b.categoria) || b.data - a.data);
}

/**
 * "Hoje na história": escolhe até 3 fatos espalhados no tempo (um antigo, um do meio
 * e um recente) a partir da resposta do feed "onthisday" da Wikimedia.
 */
export function escolherFatos(eventos, quantidade = 3) {
  const validos = (Array.isArray(eventos) ? eventos : []).map((e) => {
    const texto = removerHtml(e?.text);
    const ano = Number.isInteger(e?.year) ? e.year : null;
    if (!texto || ano === null || texto.length > 300) return null;
    const pagina = Array.isArray(e?.pages) ? e.pages.find((p) => p?.content_urls?.desktop?.page) : null;
    return {
      ano,
      texto,
      link: pagina ? linkSeguro(pagina.content_urls.desktop.page) : null,
      titulo: pagina ? removerHtml(pagina?.titles?.normalized || pagina?.title || '') : ''
    };
  }).filter(Boolean);
  validos.sort((a, b) => a.ano - b.ano);
  if (validos.length <= quantidade) return validos;
  const escolhidos = [];
  for (let k = 0; k < quantidade; k++) {
    escolhidos.push(validos[Math.round((k * (validos.length - 1)) / (quantidade - 1))]);
  }
  return escolhidos;
}

/**
 * Escolhe os fatos a partir do feed "onthisday/all": primeiro os destacados ("selected"),
 * depois os acontecimentos ("events"); se ainda tiver menos de 2, completa com nascimentos
 * e mortes (o texto ganha "Nasce:" ou "Morre:" na frente).
 */
export function escolherFatosDoDia(json, quantidade = 3) {
  const dados = json && typeof json === 'object' ? json : {};
  for (const tipo of ['selected', 'events']) {
    const fatos = escolherFatos(dados[tipo], quantidade);
    if (fatos.length >= 2) return fatos;
  }
  const marcar = (lista, prefixo) => (Array.isArray(lista) ? lista : [])
    .map((e) => (e && typeof e === 'object' ? { ...e, text: prefixo + String(e.text || '') } : null))
    .filter(Boolean);
  return escolherFatos([...marcar(dados.births, 'Nasce: '), ...marcar(dados.deaths, 'Morre: ')], quantidade);
}

/** Data (ano, mês, dia e chave AAAA-MM-DD) num fuso horário, ex.: America/Cuiaba. */
export function diaNoFuso(ms, fuso) {
  const partes = {};
  for (const p of new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms))) {
    partes[p.type] = p.value;
  }
  return { ano: Number(partes.year), mes: Number(partes.month), dia: Number(partes.day), chave: `${partes.year}-${partes.month}-${partes.day}` };
}

/** Conteúdo do arquivo data/dia.js (script clássico que define window.DADOS_DO_DIA). */
export function montarArquivoDia(dados) {
  const json = JSON.stringify(dados, null, 2)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
    .replace(/<\//g, '<\\/');
  return '/* Gerado automaticamente por scripts/atualizar-dados.mjs. Não edite à mão. */\n' +
    'window.DADOS_DO_DIA = ' + json + ';\n';
}
