/*
 * Painel da Vida — roda antes de desenhar a página.
 * 1) Trava contra "clickjacking": o painel não abre dentro de um frame de outro site.
 * 2) Aplica o tema salvo (claro/escuro) para a tela não piscar. O tema não é dado pessoal,
 *    por isso fica fora do cofre criptografado.
 */
(function () {
  'use strict';
  if (window.top !== window.self) {
    document.documentElement.style.display = 'none';
    try { window.top.location.replace(window.self.location.href); } catch (e) { /* frame bloqueado */ }
  }
  try {
    var tema = localStorage.getItem('painel.tema');
    if (!tema) {
      var chave = /[?&]simular=/.test(location.search) ? 'painel.v1.simulacao' : 'painel.v1';
      var dados = JSON.parse(localStorage.getItem(chave) || 'null');
      tema = dados && dados.config && dados.config.tema;
    }
    if (tema === 'escuro') document.documentElement.setAttribute('data-tema', 'escuro');
  } catch (e) { /* sem localStorage: fica no tema claro */ }
})();
