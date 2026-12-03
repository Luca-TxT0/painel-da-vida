// Notícias: leitura do feed, limpeza do texto, filtro de 48 h, duplicadas e seleção.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  COTA_EN,
  MAX_NOTICIAS,
  cortarResumo,
  decodificarEntidades,
  diaNoFuso,
  ehPromocional,
  escolherFatos,
  escolherFatosDoDia,
  extrairItens,
  filtrarRecentes,
  interpretarData,
  limparItem,
  linkSeguro,
  montarArquivoDia,
  normalizarLink,
  removerDuplicadas,
  removerHtml,
  selecionarNoticias
} from '../scripts/lib/noticias.mjs';

const AGORA = Date.UTC(2026, 11, 1, 12, 0, 0);
const HORA = 3600000;

test('removerHtml tira tags, scripts, comentários e entidades (inclusive HTML escapado)', () => {
  assert.equal(removerHtml('<p>Olá, <b>mundo</b>!</p><script>alert(1)</script>'), 'Olá, mundo !');
  assert.equal(removerHtml('&lt;p&gt;Ciência &amp; espaço&lt;/p&gt;'), 'Ciência & espaço');
  assert.equal(removerHtml('<![CDATA[<img src="x.jpg"> Texto  com\n\n espaços ]]>'), 'Texto com espaços');
  assert.equal(removerHtml('Pesquisa &#233; &#xE9; &eacute; &Eacute;'), 'Pesquisa é é é É');
  assert.equal(removerHtml('<!-- comentário -->a &lt; b'), 'a < b');
  assert.equal(removerHtml('&amp;quot;duplo&amp;quot;'), '"duplo"');
});

test('decodificarEntidades ignora código inválido e mantém entidade desconhecida', () => {
  assert.equal(decodificarEntidades('&#0;x&#xD800;y'), 'xy');
  assert.equal(decodificarEntidades('&naoexiste; &amp;'), '&naoexiste; &');
});

test('cortarResumo corta em ~200 caracteres sem quebrar palavra e põe reticências', () => {
  const longo = 'palavra '.repeat(60).trim();
  const r = cortarResumo(longo, 200);
  assert.ok(Array.from(r).length <= 201);
  assert.ok(r.endsWith('…'));
  assert.ok(!r.includes('palavr…'), 'não corta no meio da palavra');
  assert.equal(cortarResumo('curto', 200), 'curto');
  assert.ok(!cortarResumo('🚀'.repeat(300), 10).includes('�'));
});

test('linkSeguro aceita só http e https', () => {
  assert.equal(linkSeguro('https://exemplo.com/a'), 'https://exemplo.com/a');
  assert.equal(linkSeguro('javascript:alert(1)'), null);
  assert.equal(linkSeguro('data:text/html,oi'), null);
  assert.equal(linkSeguro('/relativo'), null);
});

test('extrairItens lê RSS 2.0', () => {
  const xml = `<?xml version="1.0"?><rss><channel><title>Canal</title>
    <item><title><![CDATA[Telescópio acha <b>planeta</b>]]></title><link>https://exemplo.com/1?utm_source=rss</link>
    <pubDate>Tue, 01 Dec 2026 10:00:00 -0300</pubDate><description>&lt;p&gt;Resumo &amp;amp; mais&lt;/p&gt;</description></item>
    <item><title>Segundo</title><link>https://exemplo.com/2</link><pubDate>Mon, 30 Nov 2026 09:00:00 GMT</pubDate></item>
  </channel></rss>`;
  const itens = extrairItens(xml);
  assert.equal(itens.length, 2);
  assert.equal(itens[0].titulo, 'Telescópio acha planeta');
  assert.equal(itens[0].link, 'https://exemplo.com/1?utm_source=rss');
  assert.equal(itens[0].data, Date.UTC(2026, 11, 1, 13, 0, 0));
  assert.equal(itens[0].resumo, 'Resumo & mais');
});

test('extrairItens lê Atom e RSS 1.0 (RDF)', () => {
  const atom = `<feed><entry><title type="html">Notícia Atom</title>
    <link rel="self" href="https://exemplo.com/self"/><link rel="alternate" href="https://exemplo.com/atom"/>
    <published>2026-12-01T08:00:00Z</published><summary>Resumo atom</summary></entry></feed>`;
  const a = extrairItens(atom)[0];
  assert.equal(a.link, 'https://exemplo.com/atom');
  assert.equal(a.data, Date.UTC(2026, 11, 1, 8));
  const rdf = `<rdf:RDF><item rdf:about="https://exemplo.com/rdf"><title>RDF</title><link>https://exemplo.com/rdf</link>
    <dc:date>2026-12-01T07:00:00+01:00</dc:date><description>texto</description></item></rdf:RDF>`;
  const r = extrairItens(rdf)[0];
  assert.equal(r.link, 'https://exemplo.com/rdf');
  assert.equal(r.data, Date.UTC(2026, 11, 1, 6));
});

test('interpretarData entende datas em português e o fuso BRT', () => {
  assert.equal(interpretarData('Ter, 01 Dez 2026 10:00:00 -0300'), Date.UTC(2026, 11, 1, 13));
  assert.equal(interpretarData('01 dez 2026 10:00:00 BRT'), Date.UTC(2026, 11, 1, 13));
  assert.ok(Number.isNaN(interpretarData('ontem à tarde')));
  assert.ok(Number.isNaN(interpretarData('')));
});

test('filtrarRecentes mantém só as últimas 48 h e descarta itens sem data', () => {
  const itens = [
    { titulo: 'agora', data: AGORA - HORA },
    { titulo: 'quase 48h', data: AGORA - 47 * HORA },
    { titulo: 'velha', data: AGORA - 49 * HORA },
    { titulo: 'sem data', data: NaN },
    { titulo: 'futuro por fuso errado', data: AGORA + 2 * HORA },
    { titulo: 'futuro demais', data: AGORA + 10 * HORA }
  ];
  const r = filtrarRecentes(itens, AGORA);
  assert.deepEqual(r.map((i) => i.titulo), ['agora', 'quase 48h', 'futuro por fuso errado']);
  assert.equal(r[2].data, AGORA, 'data no futuro vira "agora"');
});

test('removerDuplicadas: mesmo link (sem rastreamento), mesmo título ou título quase igual', () => {
  const itens = [
    { titulo: 'NASA lança missão a Marte', link: 'https://www.site.com/a?utm_source=x' },
    { titulo: 'Outra notícia', link: 'https://site.com/a/' },
    { titulo: 'NASA lança missão a Marte!', link: 'https://outro.com/b' },
    { titulo: 'NASA lança nova missão para Marte', link: 'https://terceiro.com/c' },
    { titulo: 'Assunto diferente de verdade', link: 'https://site.com/d' }
  ];
  const r = removerDuplicadas(itens);
  assert.deepEqual(r.map((i) => i.titulo), ['NASA lança missão a Marte', 'Assunto diferente de verdade']);
  assert.equal(normalizarLink('https://www.site.com/a/?utm_medium=y#topo'), 'site.com/a');
});

test('limparItem junta fonte e categoria, corta o resumo e recusa link perigoso', () => {
  const fonte = { nome: 'Fonte', categoria: 'ciencia', idioma: 'pt' };
  const ok = limparItem({ titulo: '<b>Título</b>', link: 'https://x.com', data: AGORA, resumo: 'r '.repeat(300) }, fonte);
  assert.equal(ok.titulo, 'Título');
  assert.equal(ok.fonte, 'Fonte');
  assert.ok(Array.from(ok.resumo).length <= 201);
  assert.equal(limparItem({ titulo: 'x', link: 'javascript:alert(1)', data: AGORA }, fonte), null);
  assert.equal(limparItem({ titulo: '', link: 'https://x.com', data: AGORA }, fonte), null);
  assert.equal(limparItem({ titulo: 'Igual', link: 'https://x.com', data: AGORA, resumo: 'Igual' }, fonte).resumo, '');
});

function gerar(categoria, idioma, quantidade, fonte, titulo) {
  return Array.from({ length: quantidade }, (_, i) => ({
    titulo: `${titulo || categoria} ${fonte || ''} número ${i} ${idioma} ${Math.random().toString(36).slice(2, 7)}`,
    link: `https://${categoria}.exemplo.com/${fonte || 'f'}/${idioma}/${i}`,
    fonte: fonte || `${categoria}-${idioma}-${i % 4}`,
    categoria,
    idioma,
    data: AGORA - i * HORA,
    resumo: ''
  }));
}

test('selecionarNoticias: no máximo 15, todas em português e ciência em primeiro', () => {
  const itens = [
    ...gerar('ciencia', 'pt', 10), ...gerar('tecnologia', 'pt', 10), ...gerar('brasil-mundo', 'pt', 10),
    ...gerar('curiosidades', 'pt', 10), ...gerar('esportes', 'pt', 10),
    ...gerar('ciencia', 'en', 5), ...gerar('esportes', 'en', 5)
  ];
  const r = selecionarNoticias(itens);
  assert.equal(r.length, MAX_NOTICIAS);
  assert.equal(COTA_EN, 0);
  assert.equal(r.filter((i) => i.idioma === 'en').length, 0, 'nenhuma notícia em inglês');
  assert.equal(r[0].categoria, 'ciencia');
  const ciencia = r.filter((i) => i.categoria === 'ciencia').length;
  for (const cat of ['tecnologia', 'brasil-mundo', 'curiosidades', 'esportes']) {
    assert.ok(ciencia >= r.filter((i) => i.categoria === cat).length, 'ciência tem prioridade sobre ' + cat);
  }
});

test('selecionarNoticias: mesmo sem outras opções, não completa vagas com inglês', () => {
  const r = selecionarNoticias([...gerar('ciencia', 'pt', 2), ...gerar('ciencia', 'en', 10)]);
  assert.equal(r.length, 2);
  assert.ok(r.every((i) => i.idioma === 'pt'));
});

test('selecionarNoticias: no máximo 3 por fonte e completa vagas se faltar categoria', () => {
  const itens = [...gerar('ciencia', 'pt', 20, 'UmaFonte'), ...gerar('tecnologia', 'pt', 20)];
  const r = selecionarNoticias(itens);
  assert.equal(r.filter((i) => i.fonte === 'UmaFonte').length, 3);
  assert.ok(r.length <= MAX_NOTICIAS);
  assert.equal(selecionarNoticias([]).length, 0);
});

test('selecionarNoticias prefere NBA em esportes e descarta posts promocionais', () => {
  const itens = [
    { titulo: 'Rodada do Brasileirão tem cinco jogos', link: 'https://a.com/1', fonte: 'A', categoria: 'esportes', idioma: 'pt', data: AGORA, resumo: '' },
    { titulo: 'Brasileiro faz 30 pontos na NBA', link: 'https://a.com/2', fonte: 'B', categoria: 'esportes', idioma: 'pt', data: AGORA - 5 * HORA, resumo: '' },
    { titulo: 'Xepa da Black: notebook baixa R$ 1 mil', link: 'https://a.com/3', fonte: 'C', categoria: 'tecnologia', idioma: 'pt', data: AGORA, resumo: '' },
    { titulo: 'Nova lei de IA é aprovada', link: 'https://a.com/4', fonte: 'D', categoria: 'tecnologia', idioma: 'pt', data: AGORA - HORA, resumo: '' }
  ];
  const r = selecionarNoticias(itens, { cotasPt: { esportes: 1, tecnologia: 3 } });
  assert.ok(r.some((i) => /NBA/.test(i.titulo)));
  assert.ok(!r.some((i) => /Xepa/.test(i.titulo)));
  assert.equal(ehPromocional({ titulo: 'Cupom de desconto na Amazon' }), true);
  assert.equal(ehPromocional({ titulo: 'Sisu abre 200 mil vagas em universidades' }), false);
  assert.equal(ehPromocional({ titulo: 'Governo libera R$ 2 bilhões para obras' }), false);
});

test('escolherFatos pega até 3 fatos espalhados no tempo, com link seguro', () => {
  const eventos = [1500, 1700, 1822, 1900, 1969, 2001].map((ano) => ({
    year: ano,
    text: `Fato de ${ano}`,
    pages: [{ titles: { normalized: 'Página ' + ano }, content_urls: { desktop: { page: 'https://pt.wikipedia.org/wiki/' + ano } } }]
  }));
  eventos.push({ year: 1950, text: 'Link perigoso', pages: [{ content_urls: { desktop: { page: 'javascript:alert(1)' } } }] });
  const r = escolherFatos(eventos);
  assert.equal(r.length, 3);
  assert.equal(r[0].ano, 1500);
  assert.equal(r[2].ano, 2001);
  assert.ok(r.every((f) => f.link === null || f.link.startsWith('https://')));
  assert.deepEqual(escolherFatos(null), []);
});

test('Hoje na história (só português): destacados, depois acontecimentos, depois nascimentos e mortes', () => {
  const fato = (ano, texto) => ({ year: ano, text: texto, pages: [] });
  const completo = {
    selected: [fato(1822, 'Destaque A'), fato(1889, 'Destaque B')],
    events: [fato(1500, 'Acontecimento')],
    births: [fato(1900, 'Fulana, cientista')]
  };
  assert.deepEqual(escolherFatosDoDia(completo).map((f) => f.texto), ['Destaque A', 'Destaque B']);
  const semDestaque = { selected: [], events: [fato(1500, 'E1'), fato(1700, 'E2'), fato(1900, 'E3')] };
  assert.deepEqual(escolherFatosDoDia(semDestaque).map((f) => f.ano), [1500, 1700, 1900]);
  const soPessoas = { selected: [fato(1990, 'Só um')], births: [fato(1920, 'Beltrano, poeta')], deaths: [fato(1980, 'Sicrana, atriz')] };
  assert.deepEqual(escolherFatosDoDia(soPessoas).map((f) => f.texto), ['Nasce: Beltrano, poeta', 'Morre: Sicrana, atriz']);
  assert.deepEqual(escolherFatosDoDia(null), []);
});

test('diaNoFuso: 10h UTC é 6h em Cuiabá do mesmo dia; 2h UTC ainda é o dia anterior', () => {
  assert.equal(diaNoFuso(Date.UTC(2026, 11, 1, 10), 'America/Cuiaba').chave, '2026-12-01');
  assert.equal(diaNoFuso(Date.UTC(2026, 11, 2, 2), 'America/Cuiaba').chave, '2026-12-01');
});

test('montarArquivoDia gera um script que define window.DADOS_DO_DIA sem executar nada estranho', () => {
  const dados = { versao: 1, geradoEm: AGORA, noticias: [{ titulo: '</script><script>alert(1)</script>   ok' }] };
  const codigo = montarArquivoDia(dados);
  assert.ok(!codigo.includes('</script>'));
  const contexto = { window: {} };
  vm.runInNewContext(codigo, contexto);
  assert.deepEqual(JSON.parse(JSON.stringify(contexto.window.DADOS_DO_DIA)), dados);
});

test('o data/dia.js gerado de verdade segue as regras', async () => {
  const { readFile } = await import('node:fs/promises');
  const codigo = await readFile(new URL('../data/dia.js', import.meta.url), 'utf8');
  const contexto = { window: {} };
  vm.runInNewContext(codigo, contexto);
  const d = contexto.window.DADOS_DO_DIA;
  assert.ok(Array.isArray(d.noticias));
  assert.ok(d.noticias.length <= MAX_NOTICIAS);
  for (const n of d.noticias) {
    assert.ok(n.titulo && n.fonte && n.link && Number.isFinite(n.data), 'item incompleto: ' + n.titulo);
    assert.ok(/^https?:\/\//.test(n.link));
    assert.ok(!/<[a-z!/]/i.test(n.titulo + n.resumo), 'sobrou HTML em: ' + n.titulo);
    assert.ok(Array.from(n.resumo).length <= 201);
    assert.ok(d.geradoEm - n.data <= 48 * HORA + 1, 'mais velha que 48 h: ' + n.titulo);
  }
  assert.equal(d.noticias.filter((n) => n.idioma === 'en').length, 0, 'todas em português');
});
