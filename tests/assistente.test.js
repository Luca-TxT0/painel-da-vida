// Assistente com IA: pedidos ao Groq/Gemini, leitura das respostas, memória e contexto.
// As chaves daqui são falsas (só o formato); nenhum teste fala com a internet.
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../js/assistente.js');

const CHAVE_GROQ = 'gsk_' + 'a'.repeat(40);
const CHAVE_GEMINI = 'AIza' + 'b'.repeat(35);

test('conferirChave: vazia, formato estranho, prefixo diferente e ok', () => {
  assert.equal(A.conferirChave('groq', '   '), 'Cole a chave da API.');
  assert.match(A.conferirChave('groq', 'gsk_ com espaço ' + 'a'.repeat(20)), /formato estranho/);
  assert.match(A.conferirChave('groq', 'x'.repeat(30)), /costumam começar com "gsk_"/);
  assert.match(A.conferirChave('gemini', 'x'.repeat(30)), /costumam começar com "AQ\." ou "AIza"/);
  assert.equal(A.conferirChave('groq', '  ' + CHAVE_GROQ + '\n'), '');
  assert.equal(A.conferirChave('gemini', CHAVE_GEMINI), '');
  // O AI Studio agora cria chaves que começam com "AQ." (com ponto): não pode dar aviso falso.
  assert.equal(A.conferirChave('gemini', 'AQ.' + 'Ab_c-1'.repeat(8)), '');
  assert.match(A.conferirChave('gemini', 'AQ' + 'x'.repeat(30)), /costumam começar/);
});

/* ---------------------------- duas chaves ---------------------------- */

function comChaves(extra) {
  return Object.assign({
    provedor: 'groq',
    chaves: { groq: CHAVE_GROQ, gemini: CHAVE_GEMINI },
    modelos: { groq: 'openai/gpt-oss-120b', gemini: 'gemini-3.5-flash' },
    trocar: true
  }, extra);
}

test('ordemDeTentativa: a primeira IA, depois a outra; só as que têm chave', () => {
  assert.deepEqual(A.ordemDeTentativa(comChaves(), {}, 0), ['groq', 'gemini']);
  assert.deepEqual(A.ordemDeTentativa(comChaves({ provedor: 'gemini' }), {}, 0), ['gemini', 'groq']);
  assert.deepEqual(A.ordemDeTentativa(comChaves({ trocar: false }), {}, 0), ['groq'], 'troca desligada: só a primeira');
  assert.deepEqual(A.ordemDeTentativa(comChaves({ chaves: { groq: '', gemini: CHAVE_GEMINI } }), {}, 0), ['gemini']);
  assert.deepEqual(A.ordemDeTentativa(comChaves({ chaves: { groq: '', gemini: CHAVE_GEMINI }, trocar: false }), {}, 0), ['gemini'],
    'sem a chave da primeira, a outra responde mesmo com a troca desligada');
  assert.deepEqual(A.ordemDeTentativa(comChaves({ modelos: { groq: 'x', gemini: '' } }), {}, 0), ['groq'], 'sem modelo não conta');
  assert.deepEqual(A.ordemDeTentativa(comChaves({ chaves: { groq: '', gemini: '' } }), {}, 0), []);
  assert.equal(A.prontoPara(comChaves(), 'groq'), true);
  assert.equal(A.prontoPara({}, 'groq'), false);
  assert.equal(A.outroProvedor('groq'), 'gemini');
  assert.equal(A.outroProvedor('gemini'), 'groq');
});

test('ordemDeTentativa: quem está descansando vai para o fim até o descanso acabar', () => {
  const agora = 1000000;
  assert.deepEqual(A.ordemDeTentativa(comChaves(), { groq: agora + 5000 }, agora), ['gemini', 'groq']);
  assert.deepEqual(A.ordemDeTentativa(comChaves(), { groq: agora - 1 }, agora), ['groq', 'gemini'], 'descanso acabou');
  assert.deepEqual(A.ordemDeTentativa(comChaves(), { groq: agora + 5000, gemini: agora + 5000 }, agora), ['groq', 'gemini'],
    'as duas descansando: mantém a ordem e tenta mesmo assim');
  assert.deepEqual(A.ordemDeTentativa(comChaves({ trocar: false }), { groq: agora + 5000 }, agora), ['groq'],
    'troca desligada: nunca muda de IA sozinha');
});

test('classificarFalha: limite, chave, demora, cancelamento, rede, formato e respostas vazias', () => {
  const http = (status) => Object.assign(new Error('msg ' + status), { http: true, status });
  const abort = () => Object.assign(new Error('abortado'), { name: 'AbortError' });
  assert.deepEqual(A.classificarFalha('groq', http(429), false), { provedor: 'groq', codigo: 'http', status: 429, texto: 'msg 429' });
  const tempo = A.classificarFalha('gemini', abort(), false);
  assert.equal(tempo.codigo, 'tempo');
  assert.match(tempo.texto, /Gemini \(Google\) demorou demais/);
  assert.equal(A.classificarFalha('groq', abort(), true).codigo, 'cancelado');
  const rede = A.classificarFalha('groq', new TypeError('Failed to fetch'), false);
  assert.equal(rede.codigo, 'rede');
  assert.match(rede.texto, /Confira a internet/);
  assert.equal(A.classificarFalha('groq', new SyntaxError('x'), false).codigo, 'formato');
  assert.equal(A.classificarFalha('groq', Object.assign(new Error('vazia'), { codigo: 'vazia' }), false).codigo, 'vazia');
  assert.equal(A.classificarFalha('gemini', Object.assign(new Error('filtro'), { codigo: 'bloqueada' }), false).codigo, 'bloqueada');
});

test('erroTrocavel: troca em limite, chave, servidor, demora e rede; nunca quando você cancelou ou a IA recusou', () => {
  [429, 413, 400, 401, 403, 404, 500, 503].forEach((status) => {
    assert.equal(A.erroTrocavel({ codigo: 'http', status }), true, 'status ' + status);
  });
  ['tempo', 'rede', 'formato', 'vazia'].forEach((codigo) => assert.equal(A.erroTrocavel({ codigo }), true, codigo));
  assert.equal(A.erroTrocavel({ codigo: 'cancelado' }), false);
  assert.equal(A.erroTrocavel({ codigo: 'bloqueada' }), false, 'o filtro de segurança não é contornado com a outra IA');
  assert.equal(A.erroTrocavel(null), false);
});

test('tempoDeDescanso: limite descansa 2 min, chave/modelo 10 min, fora do ar 1 min', () => {
  assert.equal(A.tempoDeDescanso({ codigo: 'http', status: 429 }), 120000);
  assert.equal(A.tempoDeDescanso({ codigo: 'http', status: 413 }), 120000);
  assert.equal(A.tempoDeDescanso({ codigo: 'http', status: 401 }), 600000);
  assert.equal(A.tempoDeDescanso({ codigo: 'http', status: 404 }), 600000);
  assert.equal(A.tempoDeDescanso({ codigo: 'http', status: 503 }), 60000);
  assert.equal(A.tempoDeDescanso({ codigo: 'tempo' }), 60000);
  assert.equal(A.tempoDeDescanso({ codigo: 'rede' }), 60000);
  assert.equal(A.tempoDeDescanso({ codigo: 'vazia' }), 0);
  assert.equal(A.tempoDeDescanso({ codigo: 'cancelado' }), 0);
  assert.equal(A.tempoDeDescanso(null), 0);
});

test('avisoDeTroca e textoDasFalhas: frases claras', () => {
  assert.equal(A.avisoDeTroca({ provedor: 'groq', codigo: 'http', status: 429 }, 'gemini'),
    'O Groq atingiu o limite do plano grátis, então quem respondeu foi o Gemini.');
  assert.equal(A.avisoDeTroca({ provedor: 'gemini', codigo: 'http', status: 401 }, 'groq'),
    'O Gemini não aceitou a chave, então quem respondeu foi o Groq.');
  assert.match(A.avisoDeTroca({ provedor: 'groq', codigo: 'http', status: 503 }, 'gemini'), /Groq está com problema/);
  assert.match(A.avisoDeTroca({ provedor: 'groq', codigo: 'tempo' }, 'gemini'), /Groq demorou demais/);
  assert.match(A.avisoDeTroca({ provedor: 'groq', codigo: 'rede' }, 'gemini'), /Groq não respondeu/);

  assert.equal(A.textoDasFalhas([{ texto: 'Só uma.' }]), 'Só uma.');
  assert.equal(A.textoDasFalhas([{ texto: 'Groq: limite.' }, { texto: 'Gemini: chave.' }]),
    'Nenhuma das duas IAs respondeu agora. Groq: limite. Gemini: chave.');
  assert.equal(A.textoDasFalhas([{ codigo: 'cancelado', texto: '' }]), '');
  assert.equal(A.textoDasFalhas([]), '');
});

test('erroAmigavel: problemas conhecidos das chaves novas do Google', () => {
  const tipo = JSON.stringify({ error: { code: 401, status: 'UNAUTHENTICATED', details: [{ reason: 'ACCESS_TOKEN_TYPE_UNSUPPORTED' }] } });
  assert.match(A.erroAmigavel('gemini', 401, tipo), /não aceitou esse tipo de chave\. Crie uma chave nova em aistudio\.google\.com\/apikey/);
  const bloqueada = { error: { code: 403, details: [{ reason: 'API_KEY_SERVICE_BLOCKED' }] } };
  assert.match(A.erroAmigavel('gemini', 403, bloqueada), /bloqueada no projeto dessa chave/);
});

test('a chave vai no cabeçalho, nunca no endereço', () => {
  ['groq', 'gemini'].forEach((p) => {
    const chave = p === 'groq' ? CHAVE_GROQ : CHAVE_GEMINI;
    const pm = A.pedidoModelos(p, chave);
    const pc = A.pedidoConversa(p, 'modelo-x', chave, 'sistema', [{ papel: 'eu', texto: 'oi' }]);
    [pm, pc].forEach((pedido) => {
      assert.ok(!pedido.url.includes(chave), pedido.url);
      assert.ok(!pedido.opcoes.body || !pedido.opcoes.body.includes(chave));
      assert.equal(pedido.opcoes.credentials, 'omit');
      assert.equal(pedido.opcoes.referrerPolicy, 'no-referrer');
    });
  });
  assert.equal(A.pedidoModelos('groq', CHAVE_GROQ).opcoes.headers.Authorization, 'Bearer ' + CHAVE_GROQ);
  assert.equal(A.pedidoModelos('gemini', CHAVE_GEMINI).opcoes.headers['x-goog-api-key'], CHAVE_GEMINI);
});

test('lerModelos deixa só modelos de conversa', () => {
  const groq = A.lerModelos('groq', { data: [
    { id: 'openai/gpt-oss-120b' }, { id: 'whisper-large-v3' }, { id: 'llama-guard-4-12b' }, { id: 'llama-3.1-8b-instant' }, null
  ] });
  assert.deepEqual(groq, ['openai/gpt-oss-120b', 'llama-3.1-8b-instant']);

  const gemini = A.lerModelos('gemini', { models: [
    { name: 'models/gemini-3.5-flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] },
    { name: 'models/gemini-3.5-flash-image', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/text-bison', supportedGenerationMethods: ['generateContent'] }
  ] });
  assert.deepEqual(gemini, ['gemini-3.5-flash']);
  assert.deepEqual(A.lerModelos('groq', null), []);
});

test('escolherModelo: preferido primeiro; no Gemini, o flash mais novo', () => {
  assert.equal(A.escolherModelo('groq', ['llama-3.1-8b-instant', 'openai/gpt-oss-120b']), 'openai/gpt-oss-120b');
  assert.equal(A.escolherModelo('groq', ['outro-modelo']), 'outro-modelo');
  assert.equal(A.escolherModelo('gemini', ['gemini-9.1-flash-lite', 'gemini-9.0-flash', 'gemini-8.5-flash']), 'gemini-9.0-flash');
  assert.equal(A.escolherModelo('gemini', []), '');
});

test('pedido ao Groq: sistema primeiro, papéis certos, mensagens seguidas do mesmo lado juntas', () => {
  const msgs = [
    { papel: 'ia', texto: 'boas-vindas' },
    { papel: 'eu', texto: 'primeira' },
    { papel: 'eu', texto: 'segunda' },
    { papel: 'ia', texto: 'resposta' },
    { papel: 'eu', texto: 'pergunta' }
  ];
  const corpo = JSON.parse(A.pedidoConversa('groq', 'openai/gpt-oss-120b', CHAVE_GROQ, 'SIS', msgs).opcoes.body);
  assert.deepEqual(corpo.messages, [
    { role: 'system', content: 'SIS' },
    { role: 'user', content: 'primeira\n\nsegunda' },
    { role: 'assistant', content: 'resposta' },
    { role: 'user', content: 'pergunta' }
  ]);
  assert.equal(corpo.reasoning_effort, 'low');
  const outro = JSON.parse(A.pedidoConversa('groq', 'llama-3.1-8b-instant', CHAVE_GROQ, 'SIS', msgs).opcoes.body);
  assert.equal(outro.reasoning_effort, undefined);
});

test('pedido ao Gemini: systemInstruction e papéis user/model', () => {
  const p = A.pedidoConversa('gemini', 'gemini-3.5-flash', CHAVE_GEMINI, 'SIS', [
    { papel: 'eu', texto: 'oi' }, { papel: 'ia', texto: 'olá' }, { papel: 'eu', texto: 'tudo bem?' }
  ]);
  assert.equal(p.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent');
  const corpo = JSON.parse(p.opcoes.body);
  assert.deepEqual(corpo.systemInstruction, { parts: [{ text: 'SIS' }] });
  assert.deepEqual(corpo.contents.map((c) => c.role), ['user', 'model', 'user']);
});

test('pedido manda só as últimas 12 mensagens', () => {
  const msgs = [];
  for (let i = 0; i < 30; i++) msgs.push({ papel: i % 2 ? 'ia' : 'eu', texto: 'm' + i });
  const corpo = JSON.parse(A.pedidoConversa('groq', 'x', CHAVE_GROQ, 'S', msgs).opcoes.body);
  assert.ok(corpo.messages.length <= 13);
  assert.equal(corpo.messages[1].role, 'user');
  assert.equal(corpo.messages[corpo.messages.length - 1].content, 'm29');
});

test('lerResposta: texto, resposta cortada e erros', () => {
  assert.deepEqual(A.lerResposta('groq', { choices: [{ message: { content: 'Oi!' }, finish_reason: 'stop' }] }), { texto: 'Oi!', cortada: false });
  assert.equal(A.lerResposta('groq', { choices: [{ message: { content: 'Oi' }, finish_reason: 'length' }] }).cortada, true);
  assert.throws(() => A.lerResposta('groq', { choices: [] }), (e) => e.codigo === 'vazia');

  const g = A.lerResposta('gemini', { candidates: [{ content: { parts: [{ text: 'pensando...', thought: true }, { text: 'Resposta' }] }, finishReason: 'MAX_TOKENS' }] });
  assert.deepEqual(g, { texto: 'Resposta', cortada: true });
  assert.throws(() => A.lerResposta('gemini', { promptFeedback: { blockReason: 'SAFETY' } }), (e) => e.codigo === 'bloqueada');
  assert.throws(() => A.lerResposta('gemini', { candidates: [{ finishReason: 'SAFETY' }] }), /filtro de segurança/);
});

test('erroAmigavel em português para cada situação', () => {
  assert.match(A.erroAmigavel('groq', 0, ''), /Confira a internet/);
  assert.match(A.erroAmigavel('groq', 401, ''), /chave do Groq não foi aceita/);
  assert.match(A.erroAmigavel('gemini', 400, { error: { message: 'API key not valid. Please pass a valid API key.' } }), /chave do Gemini \(Google\) não foi aceita/);
  assert.match(A.erroAmigavel('groq', 429, ''), /Limite do plano grátis/);
  assert.match(A.erroAmigavel('groq', 404, ''), /modelo escolhido não existe mais/);
  assert.match(A.erroAmigavel('groq', 503, ''), /erro 503/);
  assert.match(A.erroAmigavel('groq', 400, '{"error":{"message":"bad"}}'), /erro 400\): bad$/);
});

test('extrairMarcas tira memórias e ações do texto', () => {
  const r = A.extrairMarcas([
    'Fechado! Deixei pronto para você confirmar.',
    '[[lembrar: torce para o Golden State Warriors]]',
    '[[lembrete: 9h30 | alongar]]',
    '[[lembrete: 25:00 | inválido]]',
    '[[data: 2026-12-25 | Natal]]',
    '[[hábito: ler 10 páginas]]',
    '[[tarefa: estudar matemática]]'
  ].join('\n'));
  assert.equal(r.texto, 'Fechado! Deixei pronto para você confirmar.');
  assert.deepEqual(r.memorias, ['torce para o Golden State Warriors']);
  assert.deepEqual(r.acoes, [
    { tipo: 'lembrete', hora: '09:30', texto: 'alongar' },
    { tipo: 'data', data: '2026-12-25', titulo: 'Natal' },
    { tipo: 'habito', texto: 'ler 10 páginas' },
    { tipo: 'tarefa', texto: 'estudar matemática' }
  ]);
});

test('extrairMarcas: no máximo 3 memórias e 5 ações', () => {
  const muitas = Array.from({ length: 6 }, (_, i) => '[[lembrar: fato ' + i + ']] [[tarefa: t' + i + ']]').join(' ');
  const r = A.extrairMarcas(muitas);
  assert.equal(r.memorias.length, 3);
  assert.equal(r.acoes.length, 5);
  assert.equal(r.texto, '');
});

test('guardarMemorias não repete (nem com acento ou maiúscula) e respeita o limite', () => {
  const lista = [];
  assert.equal(A.guardarMemorias(lista, ['Gosta de basquete', 'gosta de basquete!', 'Gosta  de basquete'], 1).length, 1);
  assert.equal(A.guardarMemorias(lista, ['Treina à tarde', ''], 2).length, 1);
  assert.equal(lista.length, 2);
  const muitas = Array.from({ length: 100 }, (_, i) => 'fato número ' + i);
  A.guardarMemorias(lista, muitas, 3);
  assert.equal(lista.length, A.LIMITE_MEMORIAS);
  assert.equal(lista[lista.length - 1].texto, 'fato número 99');
});

test('instruções: sem supor pronomes, com memória e com as marcas', () => {
  const s = A.montarSistema({ estilo: 'curto', memorias: ['torce para o Warriors'], contexto: 'Agora: hoje.' });
  assert.match(s, /quem usa o painel/);
  assert.match(s, /usando "você"/);
  assert.match(s, /no máximo 4 frases/);
  assert.match(s, /- torce para o Warriors/);
  assert.match(s, /\[\[lembrar: fato curto\]\]/);
  assert.match(s, /RESUMO DO DIA/);
  assert.doesNotMatch(s, /\b(ele|ela|dele|dela|o usuário|a usuária)\b/i);
  assert.match(A.montarSistema({}), /- \(nada ainda\)/);
});

function estado() {
  return {
    foco: { '2026-12-03': { frase: 'Terminar o trabalho', prioridades: [{ texto: 'Estudar', feita: true }, { texto: '' }] } },
    tarefas: [
      { texto: 'Lavar a louça', coluna: 'hoje' },
      { texto: 'Prova', coluna: 'planejo', data: '2026-12-10' },
      { texto: 'Feita', coluna: 'fiz', concluidaEm: '2026-12-03' }
    ],
    habitos: [{ nome: 'Ler', marcas: { '2026-12-02': true, '2026-12-03': true } }],
    agua: { meta: 8, dias: { '2026-12-03': 3 } },
    lembretes: { itens: [{ id: 'a', texto: 'Remédio', hora: '08:00', repetir: 'diario' }] },
    datas: [],
    metas: [{ titulo: 'Correr 5 km', progresso: 40 }],
    diario: { '2026-12-02': { humor: 4, nota: 'Dia bom' } }
  };
}

test('contexto do dia: resumo curto, diário só com permissão', () => {
  const base = { estado: estado(), hoje: '2026-12-03', agora: new Date(2026, 11, 3, 15, 30), clima: 'Nova Mutum: 31°C', treino: 'Peito', jogos: ['Knicks @ Celtics (21:30)'], nomeDoTime: 'Boston Celtics' };
  const c = A.montarContexto(base);
  assert.match(c, /Clima: Nova Mutum: 31°C/);
  assert.match(c, /Foco do dia: "Terminar o trabalho" Prioridades: Estudar \(feita\)/);
  assert.match(c, /Tarefas para hoje: Lavar a louça\. Feitas hoje: 1\./);
  assert.match(c, /Hábitos: Ler \(feito hoje, 2 dias seguidos\)/);
  assert.match(c, /Água: 3 de 8 copos/);
  assert.match(c, /Lembretes de hoje: 08:00 Remédio/);
  assert.match(c, /Metas de longo prazo: Correr 5 km \(40%\)/);
  assert.match(c, /Time preferido na NBA: Boston Celtics/);
  assert.doesNotMatch(c, /Diário/);
  assert.match(A.montarContexto(Object.assign({}, base, { incluirDiario: true })), /Diário de 02\/12: humor 4\/5; nota: Dia bom/);
});

test('contexto nunca passa de 4.000 caracteres', () => {
  const e = estado();
  e.tarefas = Array.from({ length: 50 }, (_, i) => ({ texto: 'tarefa longa '.repeat(20) + i, coluna: 'planejo' }));
  e.habitos = Array.from({ length: 40 }, (_, i) => ({ nome: 'hábito comprido '.repeat(10) + i, marcas: {} }));
  e.metas = Array.from({ length: 40 }, (_, i) => ({ titulo: 'meta enorme '.repeat(10) + i, progresso: 1 }));
  const c = A.montarContexto({ estado: e, hoje: '2026-12-03', agora: new Date(2026, 11, 3, 15, 30), jogos: Array(20).fill('x'.repeat(200)) });
  assert.ok(c.length <= 4000, String(c.length));
});

test('podarConversa guarda só as 40 últimas', () => {
  const lista = Array.from({ length: 55 }, (_, i) => i);
  A.podarConversa(lista);
  assert.equal(lista.length, 40);
  assert.equal(lista[0], 15);
});
