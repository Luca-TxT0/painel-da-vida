/*
 * Painel da Vida — desenho da quadra do minijogo de arremesso (canvas em pixel art).
 *
 * Só desenha: a física e a pontuação ficam em basquete.js, e os botões em painel-extra.js.
 * A tela tem 192 x 112 pixels e é ampliada pelo CSS sem borrar (image-rendering: pixelated).
 * Escala: 16 pixels por metro. O centro do aro fica em x = 168; o chão, em y = 104.
 */
(function (raiz) {
  'use strict';

  var PDV = raiz.PDV = raiz.PDV || {};
  var B = PDV.basquete;
  if (!B) return;

  var ESCALA = 16;
  var ARO_X = 168;
  var CHAO_Y = 104;
  var F = B.FISICA;

  var CORES = {
    fundo: '#0A0B0E',
    luzes: '#1E2026',
    chao: '#1A1C22',
    linhaChao: '#8A8F99',
    tabela: '#F4F4F5',
    poste: '#5A5F6A',
    rede: '#C9CCD2',
    pessoa: '#C9CCD2',
    camisa: '#F2685C',
    bola: '#F28C38',
    costura: '#7A3B10',
    rastro: '#F4F4F5'
  };

  function px(xMetros) { return Math.round(ARO_X + xMetros * ESCALA); }
  function py(yMetros) { return Math.round(CHAO_Y - yMetros * ESCALA); }

  /** Cor de destaque do cartão (amarelo no tema claro, verde-limão no escuro). */
  function corDeDestaque(canvas) {
    var cartao = canvas.closest ? canvas.closest('.cartao') : null;
    var v = cartao && window.getComputedStyle ? window.getComputedStyle(cartao).getPropertyValue('--acento').trim() : '';
    return /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : '#FFD84D';
  }

  function criar(canvas) {
    var ctx = canvas.getContext ? canvas.getContext('2d') : null;
    var quadroPedido = 0;

    function retangulo(x, y, w, h, cor) {
      ctx.fillStyle = cor;
      ctx.fillRect(x, y, w, h);
    }

    function desenharQuadra(distancia, cesta) {
      var destaque = corDeDestaque(canvas);
      retangulo(0, 0, canvas.width, canvas.height, CORES.fundo);
      // luzes do ginásio
      for (var i = 0; i < 8; i++) retangulo(10 + i * 24, 6, 8, 2, CORES.luzes);
      // chão e linha
      retangulo(0, CHAO_Y, canvas.width, canvas.height - CHAO_Y, CORES.chao);
      retangulo(0, CHAO_Y, canvas.width, 1, CORES.linhaChao);
      // marcas no chão: linha de 3 pontos (6,75 m) e lance livre (4,57 m)
      retangulo(px(-F.linhaDeTres) - 1, CHAO_Y + 1, 3, 3, destaque);
      retangulo(px(-4.57), CHAO_Y + 1, 2, 2, CORES.linhaChao);
      // poste e braço
      var tabelaX = px(F.tabelaX);
      retangulo(tabelaX + 6, py(F.tabelaCima) + 4, 2, CHAO_Y - py(F.tabelaCima) - 4, CORES.poste);
      retangulo(tabelaX + 2, py(3.5), 5, 2, CORES.poste);
      // tabela
      retangulo(tabelaX, py(F.tabelaCima), 2, py(F.tabelaBaixo) - py(F.tabelaCima), CORES.tabela);
      // aro
      var aroY = py(F.aro);
      retangulo(px(-F.raioAro), aroY, px(F.raioAro) - px(-F.raioAro) + 1, 1, destaque);
      retangulo(px(F.raioAro), aroY, tabelaX - px(F.raioAro), 1, destaque);
      // rede (trapézio que estreita)
      var corRede = cesta ? destaque : CORES.rede;
      for (var r = 1; r <= 6; r++) {
        var recuo = Math.floor(r / 2);
        var x0 = px(-F.raioAro) + recuo;
        var x1 = px(F.raioAro) - recuo;
        retangulo(x0, aroY + r, 1, 1, corRede);
        retangulo(x1, aroY + r, 1, 1, corRede);
        if (r % 2 === 0) for (var x = x0 + 2; x < x1; x += 2) retangulo(x, aroY + r, 1, 1, corRede);
      }
      // quem arremessa
      if (distancia) {
        var pessoaX = px(-distancia);
        retangulo(pessoaX - 2, CHAO_Y - 12, 2, 12, CORES.pessoa); // pernas
        retangulo(pessoaX + 1, CHAO_Y - 12, 2, 12, CORES.pessoa);
        retangulo(pessoaX - 3, CHAO_Y - 24, 7, 12, CORES.camisa); // camisa
        retangulo(pessoaX - 2, CHAO_Y - 29, 5, 5, CORES.pessoa); // cabeça
        retangulo(pessoaX + 3, py(F.soltura) + 2, 2, CHAO_Y - 22 - py(F.soltura) - 2, CORES.pessoa); // braço erguido
      }
    }

    function desenharBola(xm, ym) {
      var cx = px(xm);
      var cy = py(ym);
      retangulo(cx - 1, cy - 2, 3, 1, CORES.bola);
      retangulo(cx - 2, cy - 1, 5, 3, CORES.bola);
      retangulo(cx - 1, cy + 2, 3, 1, CORES.bola);
      retangulo(cx, cy - 1, 1, 3, CORES.costura);
    }

    function desenharRastro(quadros, ate) {
      ctx.fillStyle = CORES.rastro;
      for (var i = 0; i < ate; i += 3) {
        ctx.globalAlpha = 0.18 + 0.5 * (i / Math.max(1, ate));
        ctx.fillRect(px(quadros[i].x), py(quadros[i].y), 1, 1);
      }
      ctx.globalAlpha = 1;
    }

    /** Cena parada: a pessoa na posição, com a bola na mão. */
    function parado(distancia) {
      if (!ctx) return;
      cancelar();
      desenharQuadra(distancia, false);
      if (distancia) desenharBola(-distancia + 0.25, F.soltura);
    }

    /** Anima a bola pelos quadros da simulação (60 por segundo). Chama aoTerminar no fim. */
    function animar(distancia, resultado, aoTerminar, semMovimento) {
      if (!ctx) { aoTerminar(); return; }
      cancelar();
      var quadros = resultado.quadros;
      if (semMovimento || !quadros.length || typeof window.requestAnimationFrame !== 'function') {
        final();
        return;
      }
      var inicio = null;
      function passo(t) {
        if (inicio === null) inicio = t;
        var i = Math.min(quadros.length - 1, Math.floor((t - inicio) / (1000 / 60)));
        desenharQuadra(distancia, resultado.cesta && i > quadros.length * 0.6);
        desenharRastro(quadros, i);
        desenharBola(quadros[i].x, quadros[i].y);
        if (i < quadros.length - 1) quadroPedido = window.requestAnimationFrame(passo);
        else { quadroPedido = 0; aoTerminar(); }
      }
      quadroPedido = window.requestAnimationFrame(passo);

      function final() {
        desenharQuadra(distancia, resultado.cesta);
        if (quadros.length) {
          desenharRastro(quadros, quadros.length);
          var ultimo = quadros[quadros.length - 1];
          desenharBola(ultimo.x, ultimo.y);
        }
        aoTerminar();
      }
    }

    function cancelar() {
      if (quadroPedido && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(quadroPedido);
      quadroPedido = 0;
    }

    return { parado: parado, animar: animar, cancelar: cancelar, animando: function () { return !!quadroPedido; } };
  }

  PDV.arremesso = { criar: criar };
})(typeof self !== 'undefined' ? self : this);
