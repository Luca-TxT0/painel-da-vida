// Basquete: placar da NBA (ESPN), curiosidade e quiz do dia, física do arremesso.
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../js/basquete.js');
const N = require('../js/nucleo.js');

const DIA = '2026-12-03';
const dias = (n) => Array.from({ length: n }, (_, i) => N.adicionarDias('2026-01-01', i));

/* ---------------------------- times, curiosidades e quiz ---------------------------- */

test('30 times com siglas da ESPN, sem repetir', () => {
  assert.equal(B.TIMES.length, 30);
  assert.equal(new Set(B.TIMES.map((t) => t.sigla)).size, 30);
  assert.ok(B.timeValido('GS'));
  assert.ok(B.timeValido('UTAH'));
  assert.equal(B.timeValido('XYZ'), false);
});

test('endereço do placar usa o dia sem traços', () => {
  assert.equal(B.urlPlacar(DIA), 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=20261203');
});

test('curiosidade do dia: igual o dia todo, dentro da lista, muda com "Outra"', () => {
  const i = B.curiosidadeDoDia(DIA, 0);
  assert.equal(B.curiosidadeDoDia(DIA, 0), i);
  assert.ok(i >= 0 && i < B.CURIOSIDADES.length);
  assert.notEqual(B.curiosidadeDoDia(DIA, 1), i);
});

test('quiz: três perguntas diferentes por dia, em 800 dias seguidos', () => {
  for (const d of dias(800)) {
    const q = B.perguntasDoDia(d);
    assert.equal(q.length, 3, d);
    assert.equal(new Set(q).size, 3, d);
    q.forEach((i) => assert.ok(i >= 0 && i < B.PERGUNTAS.length));
  }
  assert.deepEqual(B.perguntasDoDia(DIA), B.perguntasDoDia(DIA));
});

test('cada pergunta tem 4 opções diferentes e só uma certa', () => {
  B.PERGUNTAS.forEach((q, i) => {
    const op = B.opcoesDaPergunta(i, DIA);
    assert.equal(op.length, 4);
    assert.equal(op.filter((o) => o.certa).length, 1, q.pergunta);
    assert.equal(new Set(op.map((o) => o.texto)).size, 4, q.pergunta);
    assert.equal(op.find((o) => o.certa).texto, q.opcoes[q.certa]);
  });
});

/* ---------------------------- placar da ESPN ---------------------------- */

function competidor(lado, sigla, nome, pontos, extra) {
  return Object.assign({
    homeAway: lado,
    score: String(pontos),
    team: { abbreviation: sigla, displayName: nome, shortDisplayName: nome.split(' ').pop(), color: '1D428A', alternateColor: 'ffc72c' },
    records: [{ summary: '12-8' }],
    leaders: [{ name: 'points', leaders: [{ value: 31, athlete: { shortName: 'J. Teste' } }] }]
  }, extra || {});
}

function evento(id, data, estado, nomeSituacao, casa, fora, extra) {
  return Object.assign({
    id,
    date: data,
    status: { period: estado === 'pre' ? 0 : 4, displayClock: '0.0', type: { state: estado, name: nomeSituacao } },
    competitions: [{ competitors: [casa, fora] }],
    links: [
      { rel: ['summary', 'desktop', 'event'], href: 'https://www.espn.com/nba/game/_/gameId/' + id },
      { rel: ['highlights', 'desktop'], href: 'https://www.espn.com/nba/game/_/gameId/' + id + '/highlights' }
    ]
  }, extra || {});
}

test('normalizarPlacar guarda só o que o painel usa e ordena por horário', () => {
  const json = {
    events: [
      evento('401', '2026-12-04T03:00Z', 'post', 'STATUS_FINAL',
        competidor('home', 'GS', 'Golden State Warriors', 118), competidor('away', 'LAL', 'Los Angeles Lakers', 115)),
      evento('400', '2026-12-04T00:30Z', 'pre', 'STATUS_SCHEDULED',
        competidor('home', 'BOS', 'Boston Celtics', 0), competidor('away', 'NY', 'New York Knicks', 0))
    ]
  };
  const r = B.normalizarPlacar(json, 123);
  assert.equal(r.atualizadoEm, 123);
  assert.deepEqual(r.jogos.map((j) => j.id), ['400', '401']);
  const final = r.jogos[1];
  assert.equal(final.estado, 'post');
  assert.equal(final.situacao, 'final');
  assert.equal(final.casa.sigla, 'GS');
  assert.equal(final.casa.placar, 118);
  assert.equal(final.casa.cor, '#1d428a');
  assert.equal(final.casa.recorde, '12-8');
  assert.deepEqual(final.casa.cestinha, { nome: 'J. Teste', pontos: 31 });
  assert.equal(final.link, 'https://www.espn.com/nba/game/_/gameId/401');
  assert.match(final.destaques, /highlights$/);
  assert.equal(r.jogos[0].destaques, null); // só jogo encerrado tem melhores momentos
});

test('normalizarPlacar descarta eventos quebrados e links de fora da ESPN', () => {
  const ok = evento('500', '2026-12-04T00:00Z', 'in', 'STATUS_IN_PROGRESS',
    competidor('home', 'MIA', 'Miami Heat', 50), competidor('away', 'CHI', 'Chicago Bulls', 48),
    { links: [{ rel: ['summary'], href: 'https://golpe.example.com/espn.com/x' }] });
  const json = {
    events: [
      ok,
      null,
      { id: '501', date: 'ontem', competitions: [] },
      evento('abc', '2026-12-04T00:00Z', 'pre', 'STATUS_SCHEDULED',
        competidor('home', 'MIA', 'Miami Heat', 0), competidor('away', 'CHI', 'Chicago Bulls', 0)),
      evento('502', '2026-12-04T00:00Z', 'pre', 'STATUS_SCHEDULED',
        competidor('home', '<b>', 'X', 0), competidor('away', 'CHI', 'Chicago Bulls', 0))
    ]
  };
  const r = B.normalizarPlacar(json, 1);
  assert.equal(r.jogos.length, 1);
  assert.equal(r.jogos[0].link, null);
  assert.equal(r.jogos[0].situacao, 'ao-vivo');
  assert.deepEqual(B.normalizarPlacar('lixo', 1).jogos, []);
});

test('limparJogos aceita a própria saída e recusa lixo de data/dia.js', () => {
  const r = B.normalizarPlacar({
    events: [evento('600', '2026-12-04T00:00Z', 'post', 'STATUS_FINAL',
      competidor('home', 'DEN', 'Denver Nuggets', 120), competidor('away', 'PHX', 'Phoenix Suns', 110))]
  }, 1);
  assert.deepEqual(B.limparJogos(r.jogos), r.jogos);
  assert.deepEqual(B.limparJogos([{ id: 1 }, null, 'x']), []);
  assert.deepEqual(B.limparJogos('nada'), []);
});

/* ---------------------------- situação e destaque ---------------------------- */

function jogo(id, estado, casaPts, foraPts, extra) {
  return Object.assign({
    id, inicio: Date.UTC(2026, 11, 4, 0, 0), estado, situacao: estado === 'in' ? 'ao-vivo' : estado === 'post' ? 'final' : 'agendado',
    periodo: estado === 'pre' ? 0 : 4, relogio: '',
    casa: { sigla: 'BOS', nome: 'Boston Celtics', placar: casaPts, cestinha: null },
    fora: { sigla: 'NY', nome: 'New York Knicks', placar: foraPts, cestinha: null }
  }, extra || {});
}

test('situacaoDoJogo em português', () => {
  const hora = () => '21:30';
  assert.equal(B.situacaoDoJogo(jogo('1', 'pre', null, null), hora), '21:30');
  assert.equal(B.situacaoDoJogo(jogo('1', 'post', 100, 98)), 'Final');
  assert.equal(B.situacaoDoJogo(jogo('1', 'post', 100, 98, { periodo: 5 })), 'Final (prorrogação)');
  assert.equal(B.situacaoDoJogo(jogo('1', 'in', 60, 58, { periodo: 3, relogio: '5:12' })), 'Ao vivo · 3º quarto · 5:12');
  assert.equal(B.situacaoDoJogo(jogo('1', 'in', 50, 50, { situacao: 'intervalo', periodo: 2 })), 'Ao vivo · intervalo');
  assert.equal(B.situacaoDoJogo(jogo('1', 'pre', null, null, { situacao: 'adiado' })), 'Adiado');
});

test('destaque: ao vivo do seu time > ao vivo apertado > seu time > próximo > final disputado', () => {
  const agora = Date.UTC(2026, 11, 3, 23, 0);
  const vivoApertado = jogo('a', 'in', 90, 88);
  const vivoFolgado = jogo('b', 'in', 90, 60, { casa: { sigla: 'GS', nome: 'Warriors', placar: 90 }, fora: { sigla: 'LAL', nome: 'Lakers', placar: 60 } });
  assert.equal(B.jogoEmDestaque([vivoFolgado, vivoApertado], null, agora).jogo.id, 'a');
  assert.match(B.jogoEmDestaque([vivoFolgado, vivoApertado], null, agora).motivo, /só 2 de diferença/);
  assert.equal(B.jogoEmDestaque([vivoFolgado, vivoApertado], 'GS', agora).motivo, 'Seu time está jogando agora');

  const proximo = jogo('c', 'pre', null, null);
  const final = jogo('d', 'post', 101, 99, { periodo: 5 });
  assert.equal(B.jogoEmDestaque([final, proximo], 'BOS', agora).motivo, 'O jogo do seu time');
  assert.equal(B.jogoEmDestaque([final, proximo], null, agora).motivo, 'Próximo jogo');
  assert.equal(B.jogoEmDestaque([final], null, agora).motivo, 'Foi para a prorrogação');
  assert.equal(B.jogoEmDestaque([], null, agora), null);
});

test('cópia velha: "ao vivo" vira placar parcial; jogo que já devia ter começado também', () => {
  const copiadoEm = Date.UTC(2026, 11, 3, 2, 38);
  const vivo = jogo('v', 'in', 95, 89, { periodo: 4, relogio: '10.1' });
  const final = jogo('f', 'post', 119, 103);
  const cedo = jogo('c', 'pre', 0, 0, { inicio: Date.UTC(2026, 11, 3, 3, 30) }); // a agenda da ESPN traz "0"
  const depois = jogo('d', 'pre', null, null, { inicio: Date.UTC(2026, 11, 4, 0, 0) });
  const lista = [vivo, final, cedo, depois];

  // cópia recente (10 min): nada muda
  assert.equal(B.marcarCopiaAntiga(lista, copiadoEm, copiadoEm + 10 * 60000), lista);

  const agora = Date.UTC(2026, 11, 3, 15, 0); // dia seguinte, 11h em Nova Mutum
  const r = B.marcarCopiaAntiga(lista, copiadoEm, agora);
  assert.deepEqual(r.map((j) => j.estado), ['parcial', 'post', 'parcial', 'pre']);
  assert.equal(vivo.estado, 'in'); // não muda o original
  assert.equal(B.situacaoDoJogo(r[0]), 'Parcial · 4º quarto');
  assert.equal(B.situacaoDoJogo(r[2]), 'Já começou · sem placar');
  assert.equal(r[2].casa.placar, null); // sem "0 x 0" falso
  assert.equal(cedo.casa.placar, 0); // o original fica igual
  assert.equal(B.resumoDoJogo(r[2]), 'New York Knicks @ Boston Celtics (Já começou · sem placar)');
  assert.match(B.resumoDoJogo(r[0]), /89 x 95 \(Parcial · 4º quarto\)$/);
  assert.deepEqual(B.emocoes(r[0]), []); // nada de "final apertado" com placar velho
  assert.equal(B.marcarCopiaAntiga([vivo], undefined, agora)[0].estado, 'parcial'); // sem hora da cópia: trata como velha
});

test('destaque com cópia velha: nunca diz "ao vivo"', () => {
  const agora = Date.UTC(2026, 11, 3, 15, 0);
  const parcial = B.marcarCopiaAntiga([jogo('v', 'in', 95, 89, { periodo: 4 })], 0, agora);
  assert.deepEqual(B.jogoEmDestaque(parcial, null, agora), { jogo: parcial[0], motivo: 'Placar parcial (última cópia)' });
  const comFinal = parcial.concat([jogo('f', 'post', 100, 98)]);
  assert.equal(B.jogoEmDestaque(comFinal, null, agora).jogo.id, 'f');
});

test('emoções só a partir dos números reais', () => {
  assert.deepEqual(B.emocoes(jogo('1', 'post', 100, 99)), ['Decidido nos detalhes: 1 ponto.']);
  const show = jogo('2', 'post', 130, 100);
  show.casa.cestinha = { nome: 'J. Teste', pontos: 45 };
  assert.deepEqual(B.emocoes(show), ['J. Teste fez 45 pontos!']);
  assert.deepEqual(B.emocoes(jogo('3', 'pre', null, null)), []);
});

test('resumoDoJogo: visitante @ mandante com placar', () => {
  assert.equal(B.resumoDoJogo(jogo('1', 'post', 110, 104)), 'New York Knicks @ Boston Celtics 104 x 110 (Final)');
});

/* ---------------------------- arremesso ---------------------------- */

test('desafio do dia: 10 posições, 3 pontos só da linha de 3 para trás', () => {
  const d = B.desafioDoDia(DIA);
  assert.equal(d.length, 10);
  assert.deepEqual(d, B.desafioDoDia(DIA));
  d.forEach((p) => assert.equal(p.pontos, p.distancia >= 6.75 ? 3 : 2));
  assert.equal(d.reduce((s, p) => s + p.pontos + 1, 0), 34); // máximo possível, todos swish
});

test('faixa verde mais estreita e barra mais rápida de longe', () => {
  assert.ok(B.larguraDaFaixa(2.5) > B.larguraDaFaixa(8.5));
  assert.ok(B.larguraDaFaixa(8.5) >= 0.06 && B.larguraDaFaixa(2.5) <= 0.16);
  assert.ok(B.periodoDaBarra(2.5) > B.periodoDaBarra(8.5));
});

test('barra sobe e desce: 0 → 1 → 0 em um período', () => {
  assert.equal(B.forcaNoTempo(0, 1000), 0);
  assert.equal(B.forcaNoTempo(250, 1000), 0.5);
  assert.equal(B.forcaNoTempo(500, 1000), 1);
  assert.equal(B.forcaNoTempo(750, 1000), 0.5);
  assert.equal(B.forcaNoTempo(1000, 1000), 0);
});

test('no centro da faixa é swish de todas as distâncias', () => {
  B.desafioDoDia(DIA).forEach((p) => {
    const r = B.simularArremesso(p.distancia, B.CENTRO_DA_FAIXA);
    assert.ok(r.cesta && r.swish, String(p.distancia));
    assert.ok(r.quadros.length > 10);
  });
});

test('fora da faixa (e nos extremos) a bola não cai', () => {
  B.desafioDoDia(DIA).forEach((p) => {
    const meia = B.larguraDaFaixa(p.distancia) / 2;
    [0, 1, B.CENTRO_DA_FAIXA + meia + 0.03, B.CENTRO_DA_FAIXA - meia - 0.03].forEach((f) => {
      assert.equal(B.simularArremesso(p.distancia, f).cesta, false, p.distancia + ' / ' + f);
    });
  });
});

test('pontos do arremesso: 0, 2, 3 e +1 do swish', () => {
  assert.equal(B.pontosDoArremesso({ pontos: 2 }, { cesta: false }), 0);
  assert.equal(B.pontosDoArremesso({ pontos: 2 }, { cesta: true, swish: false }), 2);
  assert.equal(B.pontosDoArremesso({ pontos: 3 }, { cesta: true, swish: true }), 4);
});
