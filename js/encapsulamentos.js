/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * ENCAPSULAMENTOS: footprint (posição de cada pino, vista de cima, em mm, com y para baixo), corpo e escolha do mais provável
 * pelos terminais que a visão achou. Sem DOM: roda na página, no Worker da visão e no Node.
 */
'use strict';

function criarEncaps() {
    const P = (nome, x, y, w, h) => ({ nome: String(nome), x, y, w, h });
    /** Duas fileiras: 1..n/2 descendo pela esquerda, o resto subindo pela direita. E = distância entre os centros das fileiras. */
    const dupla = (n, passo, E, w, h) => Array.from({ length: n }, (_, i) => { const m = n / 2, l = i < m, k = l ? i : n - 1 - i; return P(i + 1, l ? -E / 2 : E / 2, (k - (m - 1) / 2) * passo, w, h); });
    const linha = (passo, y, w, h) => [1, 2, 3].map(i => P(i, (i - 2) * passo, y, w, h));
    const quadro = (n, passo, E, w, h) => Array.from({ length: n }, (_, i) => { const m = n / 4, l = Math.floor(i / m), k = (i % m - (m - 1) / 2) * passo, e = E / 2; return l === 0 ? P(i + 1, -e, k, w, h) : l === 1 ? P(i + 1, k, e, h, w) : l === 2 ? P(i + 1, e, -k, w, h) : P(i + 1, -k, -e, h, w); });
    const E = {
        'SOT-23': { corpo: [2.9, 1.3], pinos: [P(1, -.95, 1, .7, .9), P(2, .95, 1, .7, .9), P(3, 0, -1, .7, .9)] },
        'SOT-23-5': { corpo: [2.9, 1.6], pinos: [P(1, -.95, 1.3, .6, 1), P(2, 0, 1.3, .6, 1), P(3, .95, 1.3, .6, 1), P(4, .95, -1.3, .6, 1), P(5, -.95, -1.3, .6, 1)] },
        'SOT-23-6': { corpo: [2.9, 1.6], pinos: [P(1, -.95, 1.3, .6, 1), P(2, 0, 1.3, .6, 1), P(3, .95, 1.3, .6, 1), P(4, .95, -1.3, .6, 1), P(5, 0, -1.3, .6, 1), P(6, -.95, -1.3, .6, 1)] },
        'SOT-223': { corpo: [6.5, 3.5], pinos: [...linha(2.3, 3.1, 1.1, 1.7), P('aba', 0, -3.1, 3.3, 1.7)] },
        'SOT-89': { corpo: [4.5, 2.5], pinos: [...linha(1.5, 1.7, .8, 1.2)] },
        'TO-252': { corpo: [6.6, 6.1], pinos: [P(1, -2.28, 5.2, 1.4, 2), P(3, 2.28, 5.2, 1.4, 2), P('aba', 0, -2, 6, 6)] },
        'TO-92': { corpo: [4.8, 3.8], furo: true, pinos: linha(1.27, 0, 1.1, 1.5) }, 'TO-92 aberto': { corpo: [4.8, 3.8], furo: true, pinos: linha(2.54, 0, 1.6, 1.6) },
        'TO-126': { corpo: [7.8, 2.7], furo: true, pinos: linha(2.29, 0, 1.6, 1.8) }, 'TO-220': { corpo: [10.2, 4.6], furo: true, pinos: linha(2.54, 0, 1.6, 2) }
    };
    for (const n of [4, 6, 8, 14, 16, 18, 20, 28]) E['DIP-' + n] = { corpo: [6.4, n / 2 * 2.54 - .3], furo: true, pinos: dupla(n, 2.54, 7.62, 1.6, 1.6) };
    for (const n of [8, 14, 16]) E['SOIC-' + n] = { corpo: [3.9, n / 2 * 1.27 - .15], pinos: dupla(n, 1.27, 5.4, 1.5, .6) };
    for (const n of [18, 20, 24, 28]) E['SOIC-' + n + 'W'] = { corpo: [7.5, n / 2 * 1.27 + .1], pinos: dupla(n, 1.27, 9.3, 1.8, .6) };
    E['MSOP-8'] = { corpo: [3, 3], pinos: dupla(8, .65, 4.4, 1.2, .4) };
    for (const n of [8, 14, 16, 20, 24, 28]) E['TSSOP-' + n] = { corpo: [4.4, n / 2 * .65 - .1], pinos: dupla(n, .65, 5.8, 1.3, .4) };
    for (const [n, c, p] of [[16, 3, .5], [16, 4, .65], [20, 4, .5], [24, 4, .5], [32, 5, .5], [48, 7, .5]]) E[`QFN-${n} ${c}x${c}`] = { corpo: [c, c], pinos: quadro(n, p, c, .7, .28) };
    for (const [n, c, p] of [[32, 7, .8], [44, 10, .8], [48, 7, .5], [64, 10, .5]]) E[`TQFP-${n} ${c}x${c}`] = { corpo: [c, c], pinos: quadro(n, p, c + 1.7, 1.4, p * .55) };

    /** Pinos em pixels da placa. fp: { nome, x, y (centro), giro (0..3), k (escala), espelho (peça no verso) } */
    function pinosDe(fp, pxmm) {
        const e = E[fp.nome]; if (!e) return []; const c = [1, 0, -1, 0][fp.giro & 3], s = [0, 1, 0, -1][fp.giro & 3], k = pxmm * (fp.k || 1), dx = fp.dx || 0, dy = fp.dy || 0;
        return e.pinos.map(p => { const x = (p.x + dx) * (fp.espelho ? -1 : 1), y = p.y + dy; return { nome: p.nome, x: fp.x + (x * c - y * s) * k, y: fp.y + (x * s + y * c) * k, w: (c ? p.w : p.h) * k, h: (c ? p.h : p.w) * k }; });
    }
    const tamanhoCorpo = (fp, pxmm) => { const [a, b] = E[fp.nome].corpo, k = pxmm * (fp.k || 1); return fp.giro & 1 ? [b * k, a * k] : [a * k, b * k]; };

    /** Encaixa um encapsulamento no corpo e nos terminais achados. comp: { x, y, w, h, lado, terminais }. Devolve { fp, erro (mm), casados } */
    function encaixar(nome, comp, pxmm) {
        const e = E[nome], cx = comp.x + comp.w / 2, cy = comp.y + comp.h / 2, ts = comp.terminais, esp = comp.lado === 'verso'; let melhor = null;
        for (let giro = 0; giro < 4; giro++) {
            const fp = { nome, x: cx, y: cy, giro, k: 1, espelho: esp }; let pares = [];
            // o centro do corpo na foto erra um pouco: recentra pelos pares
            for (let v = 0; v < 3; v++) {
                const ps = pinosDe(fp, pxmm), livres = new Set(ps.map((_, i) => i)); pares = [];
                const d = ts.flatMap((t, i) => ps.map((p, j) => [Math.hypot(p.x - t.x, p.y - t.y), i, j])).sort((a, b) => a[0] - b[0]), feitos = new Set();
                for (const [z, i, j] of d) if (!feitos.has(i) && livres.has(j)) { feitos.add(i); livres.delete(j); pares.push([i, j, z]); }
                if (!pares.length || v === 2) break; let mx = 0, my = 0; pares.forEach(([i, j]) => { mx += ts[i].x - ps[j].x; my += ts[i].y - ps[j].y; }); fp.x += mx / pares.length; fp.y += my / pares.length;
            }
            const [bw, bh] = tamanhoCorpo(fp, pxmm), corpo = (Math.abs(Math.log(bw / comp.w)) + Math.abs(Math.log(bh / comp.h))) * .8;
            const erro = pares.length ? pares.reduce((s, q) => s + q[2], 0) / pares.length / pxmm : 0, falta = e.pinos.length - pares.length + (ts.length - pares.length) * 2;
            const nota = erro * 1.6 + corpo + falta / e.pinos.length * 1.5 + giro * 1e-4; if (!melhor || nota < melhor.nota) melhor = { fp, erro, nota, pares, casados: pares.length };
        }
        return melhor;
    }
    /** O mais provável entre todos (ou null). furo: terminais atravessam a placa. */
    function sugerir(comp, pxmm) {
        const n = comp.terminais.length, furo = n > 0 && comp.terminais.filter(t => t.lado !== comp.lado).length > n / 2; let m = null;
        for (const nome of Object.keys(E)) { const e = E[nome], q = e.pinos.length; if (n && (!!e.furo !== furo || n > q || n < q * (q <= 6 ? .99 : .45))) continue; if (!n && (e.furo || q < 8)) continue; const r = encaixar(nome, comp, pxmm); if (!m || r.nota < m.nota) m = r; }
        return m && m.nota < 2.2 ? m : null;
    }
    return { lista: E, pinosDe, tamanhoCorpo, encaixar, sugerir };
}
const ENCAPS = criarEncaps();
if (typeof module !== 'undefined') module.exports = { ENCAPS, criarEncaps };
