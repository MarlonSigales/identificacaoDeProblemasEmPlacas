/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * ÍCONES em SVG (traço na cor do texto). Nenhum emoji na interface.
 */
'use strict';
const ICONES = {
    bateria: '<rect x="3" y="8" width="16" height="9" rx="1.5"/><path d="M21.5 11v3M7 12.5h3M8.5 11v3M13 12.5h3"/>', senoide: '<path d="M3 12c2.2-7.5 4.3-7.5 6.5 0s4.3 7.5 6.5 0c1.4-4.6 2.8-6.3 4.5-5"/>', girar: '<path d="M19 8a8 8 0 1 0 1 5"/><path d="M20 3.5V8h-4.5"/>', netlist: '<path d="M5 6h14M5 10h9M5 14h14M5 18h7"/>', mira: '<circle cx="12" cy="12" r="6"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
    inicio: '<path d="M4 11 12 4l8 7v8.5a1 1 0 0 1-1 1h-4.5V15h-5v5.5H5a1 1 0 0 1-1-1V11Z"/>',
    placa: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><rect x="9" y="9" width="6" height="6"/><path d="M12 4v5M12 15v5M4 12h5M15 12h5"/>',
    nos: '<circle cx="6" cy="6" r="2.3"/><circle cx="18" cy="8" r="2.3"/><circle cx="9" cy="18" r="2.3"/><path d="M8.2 6.4 15.8 7.7M7 8l1.6 7.8M16.5 9.8 10.6 16.4"/>',
    osc: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M6 12c1.2-5 2.4-5 3.6 0s2.4 5 3.6 0 2.4-5 3.6 0"/>',
    buscar: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
    comparar: '<path d="M12 3v18M4 8h5M4 12h5M4 16h5M15 8h5M15 12h5M15 16h5"/>',
    solucao: '<path d="M14.5 6.5a4 4 0 0 1 5-1.3l-2.6 2.6 1.8 1.8 2.6-2.6a4 4 0 0 1-5.4 4.7L8 19.6a2 2 0 0 1-2.8-2.8l7.9-7.9a4 4 0 0 1 1.4-2.4Z"/>',
    relatorio: '<path d="M6 3.5h9l4 4v13H6z"/><path d="M15 3.5v4h4M9 12h7M9 15.5h7"/>',
    banco: '<ellipse cx="12" cy="6" rx="6.5" ry="2.5"/><path d="M5.5 6v12c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5V6M5.5 12c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5"/>',
    nuvem: '<path d="M7 18.5a4.5 4.5 0 0 1-.7-8.94A6 6 0 0 1 17.8 9a4.5 4.5 0 0 1-.3 9.5H7Z"/>',
    ia: '<path d="M12 3.5 13.8 10l6.7 2-6.7 2L12 20.5 10.2 14l-6.7-2 6.7-2L12 3.5Z"/>',
    mais: '<path d="M12 5v14M5 12h14"/>', menos: '<path d="M5 12h14"/>', fechar: '<path d="m6 6 12 12M18 6 6 18"/>',
    lixo: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    editar: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    baixar: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>', abrir: '<path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/>',
    foto: '<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.3"/>',
    copiar: '<rect x="8" y="8" width="11" height="12" rx="1.5"/><path d="M5 16V5.5A1.5 1.5 0 0 1 6.5 4H15"/>',
    enviar: '<path d="m4 12 16-7-6 15-3-6-7-2Z"/>', ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    alerta: '<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.5M12 17v.1"/>',
    ajustar: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', cantos: '<path d="M5 6h14l-1.5 12H7Z"/><circle cx="5" cy="6" r="1.6"/><circle cx="19" cy="6" r="1.6"/><circle cx="17.5" cy="18" r="1.6"/><circle cx="7" cy="18" r="1.6"/>',
    unir: '<circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="12" r="2.4"/><path d="M8.4 12h7.2"/>', separar: '<circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="12" r="2.4"/><path d="M8.4 12H10M14 12h1.6M11 8l2 8"/>',
    desfazer: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5.5 5.5 0 0 1 0 11h-4"/>', imprimir: '<path d="M7 9V4h10v5M7 17H4V9h16v8h-3"/><path d="M7 14h10v6H7z"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', seta: '<path d="M5 12h14M13 6l6 6-6 6"/>', volta: '<path d="M19 12H5M11 6l-6 6 6 6"/>', ref: '<path d="M12 3v9M5 12h14M7.5 15.5h9M10 19h4"/>', exemplo: '<path d="M7 5v14l11-7L7 5Z"/>'
};
const icone = (n, c = '') => `<svg class="ico ${c}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONES[n] || ''}</svg>`;
