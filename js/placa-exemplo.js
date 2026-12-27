/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * PLACA DE EXEMPLO: fonte de 5 V com ponte de diodos, desenhada por código (frente e verso) e "fotografada" sobre a bancada,
 * com perspectiva, sombra e ruído. Como a ligação verdadeira é conhecida, também serve de gabarito dos testes.
 */
'use strict';

const PLACA_EXEMPLO = (() => {
    const W = 1200, H = 800; // 60 x 40 mm, 20 px/mm
    // terminais: [ref, nome, x, y, nó, meia largura, meia altura]
    const T = [
        ['D1', 'A', 240, 160, 'CA1', 22, 20], ['D1', 'K', 360, 160, 'VRET', 22, 20], ['D3', 'K', 240, 300, 'CA1', 22, 20], ['D3', 'A', 360, 300, 'GND', 22, 20],
        ['D2', 'A', 240, 460, 'CA2', 22, 20], ['D2', 'K', 360, 460, 'VRET', 22, 20], ['D4', 'K', 240, 600, 'CA2', 22, 20], ['D4', 'A', 360, 600, 'GND', 22, 20],
        ['C1', '1', 620, 160, 'VRET', 34, 20], ['C1', '2', 620, 290, 'GND', 34, 20],
        ['U1', '1', 740, 330, 'VRET', 14, 24], ['U1', '2', 800, 330, 'GND', 14, 24], ['U1', '3', 860, 330, '+5V', 14, 24],
        ['C2', '1', 960, 330, '+5V', 20, 16], ['C2', '2', 960, 420, 'GND', 20, 16],
        ['R1', '1', 1060, 330, '+5V', 20, 16], ['R1', '2', 1060, 230, 'N_LED', 20, 16], ['D5', 'A', 1060, 110, 'N_LED', 18, 20], ['D5', 'K', 950, 110, 'GND', 18, 20],
        ['R2', '1', 540, 540, 'VRET', 16, 20], ['R2', '2', 640, 540, 'VMED', 16, 20], ['R3', '1', 740, 540, 'VMED', 20, 16], ['R3', '2', 740, 640, 'GND', 20, 16], ['C3', '1', 860, 540, 'VMED', 20, 16], ['C3', '2', 860, 640, 'GND', 20, 16]
    ];
    const FUROS = [[80, 240, 'CA1'], [80, 520, 'CA2'], [1130, 330, '+5V'], [1130, 540, 'VMED'], [1130, 700, 'GND']];
    const TRILHAS = [
        [[80, 240], [240, 240]], [[240, 160], [240, 300]], [[80, 520], [240, 520]], [[240, 460], [240, 600]],
        [[360, 160], [620, 160]], [[475, 160], [475, 540], [540, 540]], [[360, 460], [475, 460]], [[620, 160], [700, 160], [700, 330], [740, 330]],
        [[860, 330], [1130, 330]], [[1060, 230], [1060, 110]], [[640, 540], [1130, 540]],
        [[360, 300], [415, 300]], [[360, 600], [415, 600]], [[620, 290], [620, 345]], [[800, 330], [800, 395]], [[960, 420], [960, 470]], [[950, 110], [890, 110]], [[740, 640], [740, 700]], [[860, 640], [860, 700]]
    ];
    const VIAS = [[415, 300], [415, 600], [620, 345], [800, 395], [960, 470], [890, 110], [740, 700], [860, 700], [800, 205]];
    const TEXTOS = [['D1', 285, 122], ['D3', 285, 262], ['D2', 285, 422], ['D4', 285, 562], ['C1', 545, 232], ['U1', 880, 262], ['C2', 995, 382], ['R1', 1010, 286], ['D5', 990, 68], ['R2', 575, 505], ['R3', 685, 596], ['C3', 895, 596], ['CA', 66, 390], ['+5V', 1100, 280], ['MED', 1096, 490], ['GND', 1098, 652], ['FONTE 5V v1.0', 400, 745]];

    function tela(w, h, cor) {
        const d = new Uint8ClampedArray(w * h * 4), t = { w, h, data: d };
        const pt = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) { const i = (y * w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } };
        t.ret = (x, y, mw, mh, c) => { for (let j = Math.round(y - mh); j < y + mh; j++) for (let i = Math.round(x - mw); i < x + mw; i++) pt(i, j, c); };
        t.circ = (x, y, r, c) => { for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if ((i - x) ** 2 + (j - y) ** 2 <= r * r) pt(i, j, c); };
        t.linha = (a, b, r, c) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2) || 1; for (let k = 0; k <= n; k++) t.circ(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, r, c); };
        t.ret(w / 2, h / 2, w / 2, h / 2, cor); return t;
    }
    const COR = { mascara: [14, 74, 44], cobre: [38, 122, 70], solda: [196, 198, 200], furo: [26, 24, 22], preto: [34, 34, 36], marrom: [168, 128, 88], branco: [235, 236, 232] };

    function frente() {
        const t = tela(W, H, COR.mascara);
        TRILHAS.forEach(p => { for (let i = 1; i < p.length; i++) t.linha(p[i - 1], p[i], 8, COR.cobre); });
        T.forEach(([, , x, y, , a, b]) => { t.ret(x, y, a, b, COR.solda); });
        t.ret(800, 205, 52, 16, COR.solda); // aba do regulador
        const seg = (r) => T.filter(k => k[0] === r);
        for (const r of ['D1', 'D2', 'D3', 'D4']) { const s = seg(r), k = s.find(z => z[1] === 'K'); t.ret(300, s[0][3], 40, 24, COR.preto); t.ret(k[2] < 300 ? 272 : 328, k[3], 6, 24, [190, 190, 190]); }
        t.ret(620, 225, 38, 46, COR.marrom); t.ret(800, 262, 66, 42, COR.preto);
        for (const r of ['C2', 'C3']) { const s = seg(r); t.ret(s[0][2], (s[0][3] + s[1][3]) / 2, 20, 30, COR.marrom); }
        for (const r of ['R1', 'R3']) { const s = seg(r); t.ret(s[0][2], (s[0][3] + s[1][3]) / 2, 20, 35, COR.preto); }
        t.ret(590, 540, 35, 20, COR.preto); t.ret(1005, 110, 38, 19, [214, 190, 70]);
        for (const [x, y] of [[1060, 280], [740, 590], [590, 540]]) for (const k of [-1, 0, 1]) t.ret(x + k * 9, y, 2, 7, COR.branco); // marcação dos resistores
        FUROS.forEach(([x, y]) => { t.circ(x, y, 32, COR.solda); t.circ(x, y, 13, COR.furo); });
        VIAS.forEach(([x, y]) => { t.circ(x, y, 13, COR.solda); t.circ(x, y, 5, COR.furo); });
        return t;
    }
    /** Verso nas coordenadas da frente (como se visse através da placa): plano de terra. */
    function verso() {
        const t = tela(W, H, COR.cobre);
        for (const [a, b, c, d] of [[0, 0, W, 14], [0, H - 14, W, H], [0, 0, 14, H], [W - 14, 0, W, H]]) t.ret((a + c) / 2, (b + d) / 2, (c - a) / 2, (d - b) / 2, COR.mascara);
        FUROS.forEach(([x, y, n]) => { if (n !== 'GND') t.circ(x, y, 46, COR.mascara); t.circ(x, y, 32, COR.solda); t.circ(x, y, 13, COR.furo); });
        VIAS.forEach(([x, y]) => { t.circ(x, y, 13, COR.solda); t.circ(x, y, 5, COR.furo); });
        return t;
    }

    /** "Fotografa" a placa: fundo de bancada, leve perspectiva, luz desigual e ruído. Devolve { img, cantos }. */
    function fotografar(V, placa, semente = 1) {
        const w = 1500, h = 1060, cantos = [[118, 96], [1392, 122], [1366, 958], [140, 934]];
        const M = V.homografia(cantos, [[0, 0], [W, 0], [W, H], [0, H]]), t = tela(w, h, [150, 128, 104]);
        let s = semente * 7919; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; };
        // contas escritas por extenso (sem criar listas a cada pixel): o exemplo abre sem travar a página
        const D = t.data, P = placa.data, L4 = W * 4;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const px = x + .5, py = y + .5, dv = M[6] * px + M[7] * py + M[8], u = (M[0] * px + M[1] * py + M[2]) / dv, v = (M[3] * px + M[4] * py + M[5]) / dv, i = (y * w + x) * 4;
            let c0 = D[i], c1 = D[i + 1], c2 = D[i + 2];
            if (u >= 0 && v >= 0 && u < W - 1 && v < H - 1) {
                const a = u | 0, b = v | 0, fx = u - a, fy = v - b, gx = 1 - fx, gy = 1 - fy, q = (b * W + a) * 4, r = q + L4;
                c0 = (P[q] * gx + P[q + 4] * fx) * gy + (P[r] * gx + P[r + 4] * fx) * fy;
                c1 = (P[q + 1] * gx + P[q + 5] * fx) * gy + (P[r + 1] * gx + P[r + 5] * fx) * fy;
                c2 = (P[q + 2] * gx + P[q + 6] * fx) * gy + (P[r + 2] * gx + P[r + 6] * fx) * fy;
            }
            const luz = 1.06 - 0.16 * (x / w) - 0.08 * (y / h), z = rnd() * 12;
            D[i] = c0 * luz + z + rnd() * 5; D[i + 1] = c1 * luz + z + rnd() * 5; D[i + 2] = c2 * luz + z + rnd() * 5;
        }
        return { img: { w, h, data: t.data }, cantos };
    }
    // ---------------- segunda placa: pré-amplificador de guitarra com corte por diodos (Q1 em SOT-23; a trilha de 9 V passa por baixo do R5)
    const G = {
        T: [['C1', '1', 200, 400, 'IN', 16, 20], ['C1', '2', 290, 400, 'BASE', 16, 20], ['R1', '1', 400, 220, '9V', 20, 16], ['R1', '2', 400, 310, 'BASE', 20, 16], ['R2', '1', 400, 490, 'BASE', 20, 16], ['R2', '2', 400, 580, 'GND', 20, 16],
            ['Q1', '1', 541, 400, 'BASE', 8, 10], ['Q1', '2', 579, 400, 'EMISSOR', 8, 10], ['Q1', '3', 560, 360, 'COLETOR', 8, 10], ['R3', '1', 560, 200, '9V', 20, 16], ['R3', '2', 560, 290, 'COLETOR', 20, 16], ['R4', '1', 579, 490, 'EMISSOR', 20, 16], ['R4', '2', 579, 580, 'GND', 20, 16],
            ['C2', '1', 650, 325, 'COLETOR', 16, 20], ['C2', '2', 740, 325, 'ACOPL', 16, 20], ['R5', '1', 820, 325, 'ACOPL', 16, 20], ['R5', '2', 910, 325, 'SAIDA', 16, 20], ['C3', '1', 240, 220, '9V', 20, 16], ['C3', '2', 240, 300, 'GND', 20, 16],
            ['D1', 'A', 980, 420, 'SAIDA', 20, 18], ['D1', 'K', 980, 520, 'GND', 20, 18], ['D2', 'K', 1060, 420, 'SAIDA', 20, 18], ['D2', 'A', 1060, 520, 'GND', 20, 18]],
        FUROS: [[80, 140, '9V'], [80, 400, 'IN'], [80, 680, 'GND'], [1120, 325, 'SAIDA'], [865, 640, '9V']],
        TRILHAS: [[[80, 400], [200, 400]], [[290, 400], [541, 400]], [[400, 310], [400, 490]], [[80, 140], [865, 140], [865, 640]], [[400, 220], [400, 140]], [[560, 200], [560, 140]], [[240, 220], [240, 140]], [[560, 290], [560, 360]], [[560, 325], [650, 325]], [[579, 400], [579, 490]], [[740, 325], [820, 325]], [[910, 325], [1120, 325]], [[980, 325], [980, 420]], [[1060, 325], [1060, 420]],
            [[400, 580], [400, 630]], [[579, 580], [579, 630]], [[240, 300], [240, 345]], [[980, 520], [980, 570]], [[1060, 520], [1060, 570]]],
        VIAS: [[400, 630], [579, 630], [240, 345], [980, 570], [1060, 570]],
        TEXTOS: [['C1', 230, 366], ['R1', 432, 272], ['R2', 432, 542], ['Q1', 604, 388], ['R3', 592, 252], ['R4', 612, 542], ['C2', 680, 292], ['R5', 806, 292], ['C3', 272, 266], ['D1', 930, 476], ['D2', 1086, 476], ['9V', 66, 96], ['ENT', 62, 356], ['GND', 58, 636], ['SAI', 1100, 282], ['9V', 850, 692], ['PRE GUITARRA v1.0', 380, 740]]
    };
    /** Desenho genérico a partir da lista: corpo pela letra da referência. extra: { trilhas, furos } */
    function frenteDe(B, extra = {}) {
        const t = tela(W, H, COR.mascara); [...(extra.semTrilhas ? B.TRILHAS.filter((_, i) => !extra.semTrilhas.includes(i)) : B.TRILHAS), ...(extra.trilhas || [])].forEach(p => { for (let i = 1; i < p.length; i++) t.linha(p[i - 1], p[i], 8, COR.cobre); });
        B.T.forEach(([, , x, y, , a, b]) => t.ret(x, y, a, b, COR.solda));
        const refs = [...new Set(B.T.map(k => k[0]))];
        refs.forEach(r => {
            const q = B.T.filter(k => k[0] === r), x = q.reduce((s, k) => s + k[2], 0) / q.length, y = q.reduce((s, k) => s + k[3], 0) / q.length; if (B.corpos && B.corpos[r]) { const [a, b, c, d] = B.corpos[r]; t.ret(a, b, c, d, COR.preto); return; }
            if (r[0] === 'Q') { t.ret(560, 380, 29, 11, COR.preto); return; }
            const dx = Math.abs(q[0][2] - q[1][2]), dy = Math.abs(q[0][3] - q[1][3]), vert = dy > dx, c = r[0] === 'C' ? COR.marrom : COR.preto, L = (vert ? dy : dx) / 2 - 15, A = 20; t.ret(x, y, vert ? A : L, vert ? L : A, c);
            if (r[0] === 'R') for (const k of [-1, 0, 1]) t.ret(x + k * 9, y, 2, 7, COR.branco);
            if (r[0] === 'D') { const k = q.find(z => z[1] === 'K'), s = vert ? Math.sign(k[3] - y) : Math.sign(k[2] - x), o = s * (L - 12); t.ret(vert ? x : x + o, vert ? y + o : y, vert ? A : 5, vert ? 5 : A, [190, 190, 190]); }
        });
        (extra.riscos || []).forEach(([a, b, r]) => t.linha(a, b, r, [240, 241, 238]));
        [...B.FUROS, ...(extra.furos || [])].forEach(([x, y]) => { t.circ(x, y, 32, COR.solda); t.circ(x, y, 13, COR.furo); }); B.VIAS.forEach(([x, y]) => { t.circ(x, y, 13, COR.solda); t.circ(x, y, 5, COR.furo); }); return t;
    }
    function versoDe(B, extra = {}) { const t = tela(W, H, COR.cobre); for (const [x, y, a, b] of [[W / 2, 7, W / 2, 7], [W / 2, H - 7, W / 2, 7], [7, H / 2, 7, H / 2], [W - 7, H / 2, 7, H / 2]]) t.ret(x, y, a, b, COR.mascara); [...B.FUROS, ...(extra.furos || [])].forEach(([x, y, n]) => { if (n !== 'GND') t.circ(x, y, 46, COR.mascara); t.circ(x, y, 32, COR.solda); t.circ(x, y, 13, COR.furo); }); B.VIAS.forEach(([x, y]) => { t.circ(x, y, 13, COR.solda); t.circ(x, y, 5, COR.furo); }); return t; }
    return { W, H, T, FUROS, TEXTOS, COR, tela, frente, verso, fotografar, guitarra: G, frenteDe, versoDe };
})();
if (typeof module !== 'undefined') module.exports = { PLACA_EXEMPLO };
