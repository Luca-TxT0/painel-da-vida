/*
 * Painel da Vida — globo pixelado (canvas 32 x 32), desenho original.
 * Leve: ~8 quadros por segundo, pausa fora da tela ou com a aba escondida,
 * e fica parado quando o sistema pede menos movimento.
 */
(function () {
  'use strict';

  // Mapa-múndi bem simplificado: 36 colunas (10° de longitude) x 18 linhas (10° de latitude).
  var MAPA = [
    '...........####.....................',
    '.....############..##..##.########..',
    '.###########.##.#.##################',
    '..##.###..###....###############.##.',
    '.....#######.....################...',
    '.....######......################...',
    '......####......###############.....',
    '.......###......#######..#.##.#.....',
    '..........####...######....####.....',
    '.........######...####......#####...',
    '..........#####....####.......###...',
    '...........###.....####......#####..',
    '...........##......##........####..#',
    '..........##....................#.##',
    '...........#........................',
    '...........##.........############..',
    '..##########....##################..',
    '####################################'
  ];
  var LADO = 32;

  var api = {
    iniciar: iniciar,
    atualizarCores: function () {}
  };

  function lerCores(elemento) {
    var estilo = window.getComputedStyle(elemento);
    function valor(nome, padrao) {
      var v = estilo.getPropertyValue(nome).trim();
      return v || padrao;
    }
    return {
      mar: valor('--globo-mar', '#36C2B0'),
      marSombra: valor('--globo-mar-sombra', '#24998A'),
      terra: valor('--globo-terra', '#FFD84D'),
      terraSombra: valor('--globo-terra-sombra', '#E0B42C'),
      borda: valor('--globo-borda', '#111111')
    };
  }

  function iniciar(canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    var ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
    if (!ctx) {
      canvas.hidden = true;
      return;
    }
    canvas.width = LADO;
    canvas.height = LADO;

    var rotacao = 0.6;
    var ultimo = 0;
    var quadro = 0;
    var visivel = true;
    var reduzir = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var cores = lerCores(canvas);

    function desenhar() {
      ctx.clearRect(0, 0, LADO, LADO);
      var centro = LADO / 2;
      var raio = LADO / 2 - 1;
      for (var y = 0; y < LADO; y++) {
        for (var x = 0; x < LADO; x++) {
          var dx = (x + 0.5 - centro) / raio;
          var dy = (y + 0.5 - centro) / raio;
          var d2 = dx * dx + dy * dy;
          if (d2 > 1) continue;
          if (d2 > 0.86) {
            ctx.fillStyle = cores.borda;
            ctx.fillRect(x, y, 1, 1);
            continue;
          }
          var dz = Math.sqrt(1 - d2);
          var latitude = Math.asin(-dy);
          var longitude = Math.atan2(dx, dz) + rotacao;
          var volta = ((longitude / (2 * Math.PI)) % 1 + 1) % 1;
          var coluna = Math.min(35, Math.floor(volta * 36));
          var linha = Math.min(17, Math.max(0, Math.floor((0.5 - latitude / Math.PI) * 18)));
          var terra = MAPA[linha].charAt(coluna) === '#';
          var luz = dz * 0.75 - dx * 0.35 - dy * 0.25;
          var iluminado = luz > 0.3;
          ctx.fillStyle = terra
            ? (iluminado ? cores.terra : cores.terraSombra)
            : (iluminado ? cores.mar : cores.marSombra);
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    function podeGirar() {
      return visivel && !document.hidden && !(reduzir && reduzir.matches);
    }

    function laco(tempo) {
      quadro = 0;
      if (!podeGirar()) return;
      if (tempo - ultimo > 120) {
        ultimo = tempo;
        rotacao += 0.035;
        desenhar();
      }
      quadro = window.requestAnimationFrame(laco);
    }

    function atualizar() {
      if (podeGirar()) {
        if (!quadro) quadro = window.requestAnimationFrame(laco);
      } else {
        if (quadro) window.cancelAnimationFrame(quadro);
        quadro = 0;
        desenhar();
      }
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entradas) {
        visivel = entradas[entradas.length - 1].isIntersecting;
        atualizar();
      }).observe(canvas);
    }
    document.addEventListener('visibilitychange', atualizar);
    if (reduzir) {
      if (reduzir.addEventListener) reduzir.addEventListener('change', atualizar);
      else if (reduzir.addListener) reduzir.addListener(atualizar);
    }

    api.atualizarCores = function () {
      cores = lerCores(canvas);
      desenhar();
    };

    desenhar();
    atualizar();
  }

  window.PDV = window.PDV || {};
  window.PDV.globo = api;
})();
