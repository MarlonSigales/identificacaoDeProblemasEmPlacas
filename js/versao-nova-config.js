/* © 2026 Marlon Soares Sigales (ver LICENSE). O que a versão atualizada recolhe neste aplicativo. */
(() => {
  "use strict";
  VersaoNova.iniciar({
    id: "placas", padrao: true, chave: ".link-central", chaveAntes: true, raiz: "#conteudo", depoisDe: ".page-titulo", tela: () => (location.hash.replace(/^#\/?/, "").split(/[/?]/)[0] || "inicio"),
    menu: { nav: "#etapas", links: ".sidebar-link", grupo: ".sidebar-grupo", opcionais: [/#simular/, /#banco/] },
    telas: {
      inicio: { frase: "<b>Você tem uma placa com defeito ou vai cadastrar uma boa?</b>" }, placa: { frase: "<b>Fotografe a placa boa, frente e verso.</b>" }, nos: { frase: "<b>Confira os nós reconhecidos na foto.</b>", blocos: [/^Conferir com IA/, /^Ajustar o reconhecimento/] },
      medicoes: { frase: "<b>Anote o que se mede em cada nó da placa boa.</b>" }, buscar: { frase: "<b>Qual é o defeito?</b> Descreva o sintoma." }, medir: { frase: "<b>Meça na ordem pedida e compare.</b>" }, solucao: { frase: "<b>Confira a causa provável e o reparo.</b>" }
    }
  });
})();
