// Clima de Nova Mutum: leitura da resposta do Open-Meteo e o que o painel mostra.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/clima.js');

const DESLOC = -4 * 3600; // America/Cuiaba (UTC-4)
const ms = (dia, hora) => C.msDaHoraLocal(dia + 'T' + hora, DESLOC);
const AGORA = ms('2026-12-03', '14:00');

/* Resposta no formato do Open-Meteo, com horas de 14:00 às 23:00 do dia 3. */
function resposta(horas) {
  const lista = horas || [
    ['14:00', 31, 10, 2], ['15:00', 32, 10, 2], ['16:00', 31, 20, 3], ['17:00', 29, 10, 3],
    ['18:00', 27, 90, 63], ['19:00', 26, 60, 95], ['20:00', 25, 30, 3], ['21:00', 24, 10, 1],
    ['22:00', 23, 0, 0], ['23:00', 23, 0, 0]
  ];
  return {
    utc_offset_seconds: DESLOC,
    current: {
      time: '2026-12-03T14:00', temperature_2m: 31.4, apparent_temperature: 34.6, relative_humidity_2m: 55,
      weather_code: 2, is_day: 1, wind_speed_10m: 9.7, precipitation: 0
    },
    hourly: {
      time: lista.map((h) => '2026-12-03T' + h[0]),
      temperature_2m: lista.map((h) => h[1]),
      precipitation_probability: lista.map((h) => h[2]),
      weather_code: lista.map((h) => h[3]),
      is_day: lista.map((h) => (h[0] < '18:30' ? 1 : 0))
    },
    daily: {
      time: ['2026-12-03', '2026-12-04', '2026-12-05'],
      weather_code: [95, 63, 1],
      temperature_2m_max: [34.2, 30, 31],
      temperature_2m_min: [22.1, 21, 20],
      precipitation_probability_max: [40, 80, 5],
      precipitation_sum: [1.2, 10, 0],
      uv_index_max: [9.1, 7, 11],
      sunrise: ['2026-12-03T05:21', '2026-12-04T05:21', '2026-12-05T05:21'],
      sunset: ['2026-12-03T18:17', '2026-12-04T18:18', '2026-12-05T18:18']
    }
  };
}

test('o endereço da previsão leva só as coordenadas e o fuso da cidade', () => {
  const url = C.urlPrevisao();
  assert.ok(url.startsWith('https://api.open-meteo.com/v1/forecast?'));
  assert.match(url, /latitude=-13\.8289&longitude=-56\.0822/);
  assert.match(url, /timezone=America%2FCuiaba/);
});

test('descrever: código WMO vira texto e ícone (sol de dia, lua à noite)', () => {
  assert.deepEqual(C.descrever(0, true), { texto: 'Céu limpo', icone: 'sol' });
  assert.equal(C.descrever(0, false).icone, 'lua');
  assert.equal(C.descrever(63, true).icone, 'chuva');
  assert.equal(C.descrever(95, true).icone, 'trovao');
  assert.equal(C.descrever(12345, true).texto, 'Tempo indefinido');
});

test('hora local da cidade vira o instante certo em UTC', () => {
  assert.equal(ms('2026-12-03', '14:00'), Date.UTC(2026, 11, 3, 18, 0));
  assert.equal(C.msDaHoraLocal('lixo', DESLOC), null);
});

test('normalizar arredonda e guarda só o que o painel usa', () => {
  const p = C.normalizar(resposta(), AGORA);
  assert.equal(p.cidade, 'Nova Mutum (MT)');
  assert.equal(p.geradoEm, AGORA);
  assert.deepEqual(p.agora, { ms: AGORA, temp: 31, sensacao: 35, umidade: 55, vento: 10, codigo: 2, dia: true, chuvaMm: 0 });
  assert.equal(p.horas.length, 10);
  assert.deepEqual(p.horas[0], { ms: AGORA, chave: '2026-12-03', hora: '14:00', temp: 31, chuva: 10, codigo: 2, dia: true });
  assert.equal(p.dias.length, 3);
  assert.deepEqual(p.dias[0], { dia: '2026-12-03', max: 34, min: 22, chuva: 40, chuvaMm: 1.2, codigo: 95, uv: 9.1, nascer: '05:21', por: '18:17' });
});

test('normalizar recusa respostas sem dias', () => {
  assert.equal(C.normalizar(null), null);
  assert.equal(C.normalizar({ daily: { time: [] } }), null);
  const r = resposta();
  r.daily.temperature_2m_max = ['quente', null, undefined];
  assert.equal(C.normalizar(r), null);
});

test('limpar confere a cópia de data/dia.js e descarta o que não serve', () => {
  const p = C.normalizar(resposta(), AGORA);
  const copia = JSON.parse(JSON.stringify(p));
  copia.dias.push({ dia: '31/12', max: 1, min: 0 });
  copia.horas.push({ ms: 'x', temp: 1, hora: '10:00', chave: '2026-12-03' });
  copia.cidade = '<b>' + 'x'.repeat(100);
  const limpo = C.limpar(copia);
  assert.equal(limpo.dias.length, 3);
  assert.equal(limpo.horas.length, 10);
  assert.equal(limpo.cidade.length, 60);
  assert.equal(C.limpar({ dias: 'nada' }), null);
  assert.equal(C.limpar(undefined), null);
});

test('condição atual: medição recente; se for velha, usa a previsão da hora', () => {
  const p = C.normalizar(resposta(), AGORA);
  assert.equal(C.condicaoAtual(p, AGORA + 30 * 60000).origem, 'medida');
  const tarde = C.condicaoAtual(p, ms('2026-12-03', '17:20'));
  assert.equal(tarde.origem, 'previsao');
  assert.equal(tarde.temp, 29);
  assert.equal(C.condicaoAtual(p, ms('2026-12-05', '10:00')), null);
});

test('próximas horas começam na hora cheia atual', () => {
  const p = C.normalizar(resposta(), AGORA);
  const h = C.proximasHoras(p, ms('2026-12-03', '15:40'), 3);
  assert.deepEqual(h.map((x) => x.hora), ['15:00', '16:00', '17:00']);
});

test('próximos dias pulam hoje', () => {
  const p = C.normalizar(resposta(), AGORA);
  assert.deepEqual(C.proximosDias(p, '2026-12-03', 4).map((d) => d.dia), ['2026-12-04', '2026-12-05']);
});

test('melhor hora para treinar: fresca, sem trovoada e até as 20h', () => {
  const p = C.normalizar(resposta(), AGORA);
  // 18h tem 90% de chuva, 19h tem trovoada, 21h já passou do limite: sobra 20h (25°, 30%)
  assert.equal(C.melhorHoraParaTreinar(p, AGORA, '2026-12-03').hora, '20:00');
});

test('melhor hora: nenhuma quando todas têm muita chuva', () => {
  const horas = ['15:00', '16:00', '17:00'].map((h) => [h, 25, 90, 63]);
  const p = C.normalizar(resposta(horas), AGORA);
  assert.equal(C.melhorHoraParaTreinar(p, AGORA, '2026-12-03'), null);
});

test('dicas do dia: trovoada, calor, UV; no máximo 3', () => {
  const p = C.normalizar(resposta(), AGORA);
  const d = C.dicas(p, '2026-12-03');
  assert.equal(d.length, 3);
  assert.match(d[0], /trovoada/);
  assert.match(d[1], /Calorão de 34°/);
  assert.match(d[2], /UV muito alto \(9\)/);
  assert.deepEqual(C.dicas(p, '2027-01-01'), []);
});

test('resumo curto para a assistente', () => {
  const p = C.normalizar(resposta(), AGORA);
  const r = C.resumo(p, '2026-12-03', AGORA);
  assert.match(r, /^Nova Mutum \(MT\): agora 31°C, parcialmente nublado; hoje máx 34° e mín 22°, chuva 40%; amanhã 30°\/21°, chuva/);
  assert.equal(C.resumo(null), '');
});
