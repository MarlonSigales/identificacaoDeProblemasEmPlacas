/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * VISÃO: acha os componentes de dois terminais (resistores, capacitores, diodos), os CIs e as ilhas de solda nas fotos,
 * segue as trilhas de cobre sob a máscara nos dois lados e junta tudo em nós elétricos.
 * Sem dependências e sem DOM: roda na página, num Web Worker e no Node (testes).
 *
 * Imagem = { w, h, data } com data RGBA. O verso entra já espelhado (mesmas coordenadas da frente).
 */
'use strict';

function criarVisao() {
    const lim = (v, a, b) => (v < a ? a : v > b ? b : v);

    // ---------------------------------------------------------------- geometria
    /** Homografia que leva os 4 pontos "de" aos 4 pontos "para" (sistema 8x8). */
    function homografia(de, para) {
        const A = [];
        for (let i = 0; i < 4; i++) {
            const [x, y] = de[i], [u, v] = para[i];
            A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
        }
        for (let c = 0; c < 8; c++) {
            let p = c;
            for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
            if (Math.abs(A[p][c]) < 1e-12) return null;
            [A[c], A[p]] = [A[p], A[c]];
            for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
        }
        return [...A.map((l, i) => l[8] / l[i]), 1];
    }
    const aplicar = (H, x, y) => { const d = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d]; };

    /** Endireita a placa: cantos (sup. esq., sup. dir., inf. dir., inf. esq.) viram um retângulo W x H. */
    function retificar(img, cantos, W, H) {
        const M = homografia([[0, 0], [W, 0], [W, H], [0, H]], cantos);
        if (!M) throw new Error('Os quatro cantos não formam um quadrilátero.');
        const out = new Uint8ClampedArray(W * H * 4), s = img.data, w = img.w, h = img.h;
        // média de 2x2 amostras: evita serrilhado quando a foto é maior que o resultado
        const am = [0.25, 0.75];
        for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
            let r = 0, g = 0, b = 0;
            for (const dy of am) for (const dx of am) {
                const p = aplicar(M, x + dx, y + dy);
                const fx = lim(p[0] - 0.5, 0, w - 1.001), fy = lim(p[1] - 0.5, 0, h - 1.001), ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, i = (iy * w + ix) * 4, j = i + w * 4;
                const a = (1 - tx) * (1 - ty), c = tx * (1 - ty), d = (1 - tx) * ty, e = tx * ty;
                r += s[i] * a + s[i + 4] * c + s[j] * d + s[j + 4] * e;
                g += s[i + 1] * a + s[i + 5] * c + s[j + 1] * d + s[j + 5] * e;
                b += s[i + 2] * a + s[i + 6] * c + s[j + 2] * d + s[j + 6] * e;
            }
            out[o] = r / 4; out[o + 1] = g / 4; out[o + 2] = b / 4; out[o + 3] = 255;
        }
        return { w: W, h: H, data: out };
    }

    /** Espelha na horizontal ("lado") ou na vertical ("cima"): do jeito que a placa foi virada para fotografar o verso. */
    function espelhar(img, modo) {
        const { w, h, data } = img, out = new Uint8ClampedArray(data.length), a = new Uint32Array(data.buffer, data.byteOffset, w * h), b = new Uint32Array(out.buffer);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b[y * w + x] = modo === 'cima' ? a[(h - 1 - y) * w + x] : a[y * w + w - 1 - x];
        return { w, h, data: out };
    }

    // ---------------------------------------------------------------- cor
    const LIN = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    const CB = new Float32Array(4097);
    for (let i = 0; i <= 4096; i++) { const t = i / 4096; CB[i] = t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
    function lab(img) {
        const n = img.w * img.h, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), d = img.data;
        for (let i = 0, k = 0; i < n; i++, k += 4) {
            const r = LIN[d[k]], g = LIN[d[k + 1]], b = LIN[d[k + 2]];
            const x = CB[lim((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047 * 4096, 0, 4096) | 0], y = CB[lim((0.2126 * r + 0.7152 * g + 0.0722 * b) * 4096, 0, 4096) | 0], z = CB[lim((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883 * 4096, 0, 4096) | 0];
            L[i] = 116 * y - 16; A[i] = 500 * (x - y); B[i] = 200 * (y - z);
        }
        return { L, A, B };
    }

    // ---------------------------------------------------------------- morfologia (janela quadrada, tempo constante)
    function janela(m, w, h, r, tudo) {
        if (r < 1) return m.slice();
        const t = new Uint8Array(m.length), o = new Uint8Array(m.length), lado = 2 * r + 1;
        for (let y = 0; y < h; y++) {
            let s = 0; const b = y * w;
            for (let x = -r; x <= r; x++) s += x < 0 || x >= w ? (tudo ? 1 : 0) : m[b + x];
            for (let x = 0; x < w; x++) {
                t[b + x] = tudo ? s === lado : s > 0;
                const e = x + r + 1, q = x - r;
                s += (e >= w ? (tudo ? 1 : 0) : m[b + e]) - (q < 0 ? (tudo ? 1 : 0) : m[b + q]);
            }
        }
        for (let x = 0; x < w; x++) {
            let s = 0;
            for (let y = -r; y <= r; y++) s += y < 0 || y >= h ? (tudo ? 1 : 0) : t[y * w + x];
            for (let y = 0; y < h; y++) {
                o[y * w + x] = tudo ? s === lado : s > 0;
                const e = y + r + 1, q = y - r;
                s += (e >= h ? (tudo ? 1 : 0) : t[e * w + x]) - (q < 0 ? (tudo ? 1 : 0) : t[q * w + x]);
            }
        }
        return o;
    }
    const dilatar = (m, w, h, r) => janela(m, w, h, r, false);
    const erodir = (m, w, h, r) => janela(m, w, h, r, true);
    const abrir = (m, w, h, r) => dilatar(erodir(m, w, h, r), w, h, r);
    const fechar = (m, w, h, r) => erodir(dilatar(m, w, h, r), w, h, r);

    /** Rótulos de regiões ligadas (vizinhança 4). Devolve { rot, reg: [null, {n, x0, y0, x1, y1, cx, cy}] }. */
    function rotular(m, w, h, minimo) {
        const rot = new Int32Array(w * h), pilha = new Int32Array(w * h), reg = [null];
        for (let i0 = 0; i0 < m.length; i0++) {
            if (!m[i0] || rot[i0]) continue;
            const id = reg.length; let p = 0, n = 0, sx = 0, sy = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
            pilha[p++] = i0; rot[i0] = id;
            const vis = [];
            while (p) {
                const i = pilha[--p], x = i % w, y = (i / w) | 0;
                n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
                if (n <= minimo) vis.push(i);
                if (x > 0 && m[i - 1] && !rot[i - 1]) { rot[i - 1] = id; pilha[p++] = i - 1; }
                if (x < w - 1 && m[i + 1] && !rot[i + 1]) { rot[i + 1] = id; pilha[p++] = i + 1; }
                if (y > 0 && m[i - w] && !rot[i - w]) { rot[i - w] = id; pilha[p++] = i - w; }
                if (y < h - 1 && m[i + w] && !rot[i + w]) { rot[i + w] = id; pilha[p++] = i + w; }
            }
            if (n < minimo) { for (const i of vis) rot[i] = -1; continue; }
            reg.push({ id, n, x0, y0, x1, y1, cx: sx / n, cy: sy / n });
        }
        for (let i = 0; i < rot.length; i++) if (rot[i] < 0) rot[i] = 0;
        return { rot, reg };
    }
    /** Tapa só os furos redondos até "diam" (via, furo de terminal), sem fechar o corpo de um componente contornado. */
    function taparRedondos(m, w, h, diam, pxmmFuro = 15) {
        const inv = m.map(v => (v ? 0 : 1)), { rot, reg } = rotular(inv, w, h, 1), o = m.slice();
        const ok = reg.map(r => { if (!r) return false; const a = r.x1 - r.x0 + 1, b = r.y1 - r.y0 + 1; return r.x0 > 0 && r.y0 > 0 && r.x1 < w - 1 && r.y1 < h - 1 && (r.n < 9 || (Math.max(a, b) <= diam && Math.max(a, b) < 1.45 * Math.min(a, b) && r.n / (a * b) > 0.66 && (r.n / (a * b) < 0.9 || Math.max(a, b) < pxmmFuro))); });
        for (let i = 0; i < o.length; i++) if (rot[i] && ok[rot[i]]) o[i] = 1;
        return o;
    }
    /** Tapa os buracos menores que "maximo" (furo do terminal, reflexo escuro na solda). */
    function tapar(m, w, h, maximo) {
        const inv = m.map(v => (v ? 0 : 1)), { rot, reg } = rotular(inv, w, h, 1), o = m.slice();
        for (let i = 0; i < o.length; i++) { const r = rot[i] && reg[rot[i]]; if (r && r.n <= maximo && r.x0 > 0 && r.y0 > 0 && r.x1 < w - 1 && r.y1 < h - 1) o[i] = 1; }
        return o;
    }

    function otsu(hist) {
        let tot = 0, soma = 0; hist.forEach((v, i) => { tot += v; soma += v * i; });
        let wb = 0, sb = 0, melhor = -1, t = 0, variancia = 0; const media = soma / (tot || 1);
        hist.forEach((v, i) => { variancia += v * (i - media) ** 2; });
        for (let i = 0; i < hist.length; i++) {
            wb += hist[i]; if (!wb) continue; const wf = tot - wb; if (!wf) break;
            sb += i * hist[i]; const d = sb / wb - (soma - sb) / wf, v = wb * wf * d * d;
            if (v > melhor) { melhor = v; t = i; }
        }
        return { t: t + 0.5, separacao: variancia ? melhor / tot / variancia : 0 };
    }

    // ---------------------------------------------------------------- cantos da placa
    /** Sugere os 4 cantos da placa: o que difere da cor da borda da foto. Sem fundo visível, devolve a foto inteira. */
    function cantosAuto(img) {
        const f = Math.max(1, Math.max(img.w, img.h) / 400), w = Math.round(img.w / f), h = Math.round(img.h / f);
        const p = retificar(img, [[0, 0], [img.w, 0], [img.w, img.h], [0, img.h]], w, h), { L, A, B } = lab(p);
        const inteira = { cantos: [[0, 0], [img.w, 0], [img.w, img.h], [0, img.h]], achou: false };
        const bl = [], ba = [], bb = [], faixa = Math.max(2, Math.round(Math.min(w, h) * 0.02));
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < faixa || y < faixa || x >= w - faixa || y >= h - faixa) { const i = y * w + x; bl.push(L[i]); ba.push(A[i]); bb.push(B[i]); }
        const q = (v, k) => v[Math.min(v.length - 1, (v.length * k) | 0)];
        [bl, ba, bb].forEach(v => v.sort((x, y) => x - y));
        const c = [bl, ba, bb].map(v => q(v, 0.5)), e = [bl, ba, bb].map(v => Math.max(3, (q(v, 0.9) - q(v, 0.1)) / 2));
        const m = new Uint8Array(w * h);
        for (let i = 0; i < m.length; i++) m[i] = Math.hypot((L[i] - c[0]) / (e[0] * 2.2 + 2), (A[i] - c[1]) / (e[1] * 2 + 2), (B[i] - c[2]) / (e[2] * 2 + 2)) > 1 ? 1 : 0;
        const lim2 = abrir(tapar(fechar(m, w, h, 3), w, h, w * h), w, h, 4), { rot, reg } = rotular(lim2, w, h, w * h * 0.02);
        const r = reg.slice(1).sort((x, y) => y.n - x.n)[0];
        if (!r || r.n > 0.97 * w * h) return inteira;
        // retas dos 4 lados pelos pontos extremos de cada linha/coluna (ignora cantos arredondados)
        const lados = { e: [], d: [], c: [], b: [] };
        const my = (r.y1 - r.y0) * 0.18, mx = (r.x1 - r.x0) * 0.18;
        for (let y = Math.ceil(r.y0 + my); y <= r.y1 - my; y++) { let a = -1, z = -1; for (let x = r.x0; x <= r.x1; x++) if (rot[y * w + x] === r.id) { if (a < 0) a = x; z = x; } if (a >= 0) { lados.e.push([y, a]); lados.d.push([y, z + 1]); } }
        for (let x = Math.ceil(r.x0 + mx); x <= r.x1 - mx; x++) { let a = -1, z = -1; for (let y = r.y0; y <= r.y1; y++) if (rot[y * w + x] === r.id) { if (a < 0) a = y; z = y; } if (a >= 0) { lados.c.push([x, a]); lados.b.push([x, z + 1]); } }
        const reta = pts => { // mínimos quadrados com descarte de pontos fora
            let us = pts, k = 0, b = 0;
            for (let v = 0; v < 4; v++) {
                const n = us.length; if (n < 5) return null;
                let sx = 0, sy = 0, sxx = 0, sxy = 0; us.forEach(([x, y]) => { sx += x; sy += y; sxx += x * x; sxy += x * y; });
                k = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1); b = (sy - k * sx) / n;
                const res = us.map(([x, y]) => Math.abs(y - k * x - b)), md = res.slice().sort((x, y) => x - y)[n >> 1];
                us = us.filter((_, i) => res[i] <= Math.max(1, 2.5 * md));
            }
            return [k, b];
        };
        const R = { e: reta(lados.e), d: reta(lados.d), c: reta(lados.c), b: reta(lados.b) };
        if (!R.e || !R.d || !R.c || !R.b) return inteira;
        const cruz = (v, hz) => { const y = (hz[0] * v[1] + hz[1]) / (1 - hz[0] * v[0]); return [lim((v[0] * y + v[1]) * f, 0, img.w), lim(y * f, 0, img.h)]; };
        const cantos = [cruz(R.e, R.c), cruz(R.d, R.c), cruz(R.d, R.b), cruz(R.e, R.b)];
        let ar = 0; cantos.forEach((c, i) => { const d = cantos[(i + 1) % 4]; ar += c[0] * d[1] - d[0] * c[1]; });
        const cheio = (r.n * f * f) / Math.abs(ar / 2 || 1); // a região tem de preencher o quadrilátero
        return cheio > 0.8 && cheio < 1.15 ? { cantos, achou: true } : inteira;
    }

    /** Tamanho de trabalho (px) da placa endireitada: proporção pelos lados e no máximo 30 px/mm. */
    function tamanho(cantos, larguraMm, max = 1400) {
        const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), [a, b, c, e] = cantos;
        const larg = (d(a, b) + d(e, c)) / 2, alt = (d(a, e) + d(b, c)) / 2;
        const maior = lim(Math.min(max, Math.max(larg, alt) * 1.5), 300, max), mmMaior = (larguraMm || 60) * Math.max(1, alt / larg);
        const px = lim(Math.min(maior, mmMaior * 30), 300, max), k = px / Math.max(larg, alt);
        return { W: Math.max(60, Math.round(larg * k)), H: Math.max(60, Math.round(alt * k)) };
    }

    // ---------------------------------------------------------------- um lado da placa
    /** Separa máscara/trilha/solda/corpo. opt: { pxmm, trilhaEscura, sensibilidade (-10..10) } */
    function segmentar(img, opt) {
        const { w, h } = img, n = w * h, { L, A, B } = lab(img), pxmm = opt.pxmm || 20;
        // cor da máscara de solda = moda de (a, b); se for sem cor (placa preta/branca), moda também de L
        const hist = new Map();
        for (let i = 0; i < n; i += 3) { const k = (Math.round(A[i] / 4) + 40) * 100 + Math.round(B[i] / 4) + 40; hist.set(k, (hist.get(k) || 0) + 1); }
        // a máscara clara (trilha) e a escura (substrato) têm a mesma matiz: soma por matiz
        const matiz = new Float64Array(36); let semCor = 0;
        for (const [k, v] of hist) { const a = (Math.floor(k / 100) - 40) * 4, b = (k % 100 - 40) * 4, c = Math.hypot(a, b); if (c < 9) semCor += v; else matiz[((Math.atan2(b, a) * 18 / Math.PI) + 36) % 36 | 0] += v; }
        let mz = 0, mv = 0; for (let i = 0; i < 36; i++) { const s = matiz[(i + 35) % 36] + matiz[i] + matiz[(i + 1) % 36]; if (s > mv) { mv = s; mz = i; } }
        const colorida = mv > semCor * 0.45;
        const ang = (mz + 0.5) * Math.PI / 18, ca = Math.cos(ang), sa = Math.sin(ang), mask = new Uint8Array(n);
        let Lm = 0;
        if (!colorida) { const hl = new Float64Array(101); for (let i = 0; i < n; i += 3) if (Math.hypot(A[i], B[i]) < 9) hl[lim(L[i], 0, 100) | 0]++; let bst = 0; for (let i = 2; i < 99; i++) { const s = hl[i - 2] + hl[i - 1] + hl[i] + hl[i + 1] + hl[i + 2]; if (s > bst) { bst = s; Lm = i; } } }
        for (let i = 0; i < n; i++) {
            const c = Math.hypot(A[i], B[i]);
            mask[i] = colorida ? (c > 7 && (A[i] * ca + B[i] * sa) > c * 0.82 && L[i] < 78 ? 1 : 0) : (c < 12 && Math.abs(L[i] - Lm) < 15 ? 1 : 0);
        }
        if (colorida) { // corpo preto azulado/esverdeado tem bem menos cor que a máscara
            const hc = new Float64Array(120); let tot = 0; for (let i = 0; i < n; i += 3) if (mask[i]) { hc[lim(Math.hypot(A[i], B[i]), 0, 119) | 0]++; tot++; }
            let s = 0, md = 0; while (md < 119 && s < tot * 0.5) s += hc[md++];
            for (let i = 0; i < n; i++) if (mask[i] && Math.hypot(A[i], B[i]) < md * 0.42) mask[i] = 0;
        }
        if (!colorida) { for (let i = 0; i < n; i++) if (mask[i] && L[i] > 60 && Lm < 50) mask[i] = 0; }
        // solda (prata) e cobre dourado
        const prata = new Uint8Array(n), ouro = new Uint8Array(n), Lp = Math.max(56, colorida ? 56 : Lm + 24);
        for (let i = 0; i < n; i++) {
            if (mask[i]) continue; const c = Math.hypot(A[i], B[i]);
            if (L[i] > Lp && c < 15) prata[i] = 1;
            else if (L[i] > 38 && B[i] > 14 && B[i] > Math.abs(A[i]) * 1.3) ouro[i] = 1;
        }
        const r0 = Math.max(1, Math.round(pxmm * 0.17)), furo = (pxmm * 2.6) ** 2;
        // abre antes de tapar: o contorno de serigrafia em volta do componente não pode fechar o corpo junto com as ilhas
        const semTraco = abrir(taparRedondos(fechar(prata, w, h, pxmm > 22 ? 1 : 0), w, h, pxmm * 0.62), w, h, r0);
        const cl = rotular(semTraco, w, h, 4), qL = cl.reg.map(() => null);
        for (let i = 0; i < n; i++) { const r = cl.rot[i]; if (r) (qL[r] || (qL[r] = new Float64Array(101)))[lim(L[i], 0, 100) | 0]++; }
        const serigrafia = cl.reg.map((r, k) => { if (!r || r.n > 0.035 * n) return false; let s = 0; for (let j = 0; j <= 100; j++) { s += qL[k][j]; if (s > r.n * 0.3) return j > 89; } return false; });
        for (let i = 0; i < n; i++) if (serigrafia[cl.rot[i]]) semTraco[i] = 0;
        const junto = fechar(semTraco, w, h, Math.max(1, Math.round(pxmm * 0.14)));
        for (let i = 0; i < n; i++) if (junto[i] && !semTraco[i] && (mask[i] || L[i] < 42 || Math.hypot(A[i], B[i]) > 15)) junto[i] = 0;
        let pads = tapar(junto, w, h, pxmm * pxmm * 0.12);
        pads = taparRedondos(pads, w, h, pxmm * 2);
        // dourado: é ilha se não estiver entre duas soldas (corpo marrom de capacitor cerâmico)
        const og = rotular(abrir(taparRedondos(ouro, w, h, pxmm * 4), w, h, r0), w, h, (pxmm * 0.5) ** 2), rp = dilatar(pads, w, h, Math.max(2, Math.round(pxmm * 0.42)));
        const toca = og.reg.map(() => 0), borda = og.reg.map(() => 0);
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, r = og.rot[i]; if (r && (og.rot[i - 1] !== r || og.rot[i + 1] !== r || og.rot[i - w] !== r || og.rot[i + w] !== r)) { borda[r]++; if (rp[i]) toca[r]++; } }
        const vazado = og.reg.map(() => 0); for (let i = 0; i < n; i++) if (og.rot[i] && !ouro[i]) vazado[og.rot[i]]++;
        const ehIlha = og.reg.map((r, k) => !!r && (toca[k] / (borda[k] || 1) < 0.27 || vazado[k] > 0.1 * r.n));
        for (let i = 0; i < n; i++) if (og.rot[i] && ehIlha[og.rot[i]]) pads[i] = 1;
        pads = taparRedondos(pads, w, h, pxmm * 4);
        const minimo = Math.max(9, (pxmm * 0.35) ** 2), grande = 0.035 * n, alc = Math.max(2, Math.round(pxmm * 0.12)), rC = Math.max(1, Math.round(pxmm * 0.2));
        const corposDe = () => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = !mask[i] && !pads[i] ? 1 : 0; return rotular(taparRedondos(abrir(o, w, h, rC), w, h, pxmm * 2), w, h, (pxmm * 0.55) ** 2); };
        // ilha passante manchada que caiu como corpo: redonda, escura no meio (furo) e clara no anel
        const c0 = corposDe();
        c0.reg.forEach(r => {
            if (!r) return; const a = r.x1 - r.x0 + 1, b = r.y1 - r.y0 + 1, d = Math.max(a, b); if (d < pxmm * 0.9 || d > pxmm * 6 || d > 1.3 * Math.min(a, b) || r.n / (a * b) < 0.68 || r.n / (a * b) > 0.93) return;
            let lc = 0, nc = 0, la = 0, na = 0; for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) { const q = Math.hypot(x - r.cx, y - r.cy) / d, i = y * w + x; if (q < 0.16) { lc += L[i]; nc++; } else if (q > 0.33 && q < 0.45) { la += L[i]; na++; } }
            if (nc && na && lc / nc < 38 && la / na > lc / nc + 16) for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (c0.rot[y * w + x] === r.id) pads[y * w + x] = 1;
        });
        // risco claro com corpo dos dois lados = faixa do catodo; claro cercado de corpo = número impresso: nenhum é ilha
        const P0 = rotular(pads, w, h, 4), lat = P0.reg.map(() => [0, 0, 0, 0]), per = P0.reg.map(() => 0);
        for (let y = alc; y < h - alc; y++) for (let x = alc; x < w - alc; x++) {
            const i = y * w + x, p = P0.rot[i]; if (!p) continue;
            [-1, 1, -w, w].forEach((d, k) => { if (P0.rot[i + d] !== p) { per[p]++; const j = i + d * alc; if (!mask[j] && !P0.rot[j] && L[j] < 60) lat[p][k]++; } });
        }
        const marca = P0.reg.map((r, k) => {
            if (!r || r.n > grande) return false; const l = r.x1 - r.x0 + 1, a = r.y1 - r.y0 + 1, q = lat[k];
            if ((l < pxmm * 0.95 && l < a * 0.6 && Math.min(q[0], q[1]) > a * 0.55) || (a < pxmm * 0.95 && a < l * 0.6 && Math.min(q[2], q[3]) > l * 0.55)) return true;
            return r.n < (pxmm * 1.6) ** 2 && (q[0] + q[1] + q[2] + q[3]) > 0.62 * per[k];
        });
        for (let i = 0; i < n; i++) if (marca[P0.rot[i]]) pads[i] = 0;
        const P = rotular(pads, w, h, minimo), corpoClaro = P.reg.map(r => !!r && r.n > grande); // conector branco, blindagem, dissipador
        // trilha x substrato dentro da máscara (Otsu na luminância corrigida pela iluminação)
        let sx = 0, sy = 0, sl = 0, k = 0, sxx = 0, syy = 0, sxl = 0, syl = 0; // plano de iluminação (x e y centrados são quase ortogonais)
        for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { const i = y * w + x; if (mask[i]) { k++; const X = x / w - .5, Y = y / h - .5; sx += X; sy += Y; sl += L[i]; sxx += X * X; syy += Y * Y; sxl += X * L[i]; syl += Y * L[i]; } }
        const gx = k > 50 ? lim((sxl - sx * sl / k) / (sxx - sx * sx / k || 1), -14, 14) : 0, gy = k > 50 ? lim((syl - sy * sl / k) / (syy - sy * sy / k || 1), -14, 14) : 0;
        const Lc = new Float32Array(n), hl = new Float64Array(400), dentro = erodir(mask, w, h, 1);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; Lc[i] = L[i] - gx * (x / w - .5) - gy * (y / h - .5); if (dentro[i]) hl[lim(Lc[i] * 4, 0, 399) | 0]++; }
        const ot = otsu(hl), corte = ot.t / 4 + (opt.sensibilidade || 0) * -0.6;
        const tri = new Uint8Array(n);
        for (let i = 0; i < n; i++) tri[i] = mask[i] && (opt.trilhaEscura ? Lc[i] < corte : Lc[i] > corte) ? 1 : 0;
        // tira ruído: maioria 3x3
        const t2 = new Uint8Array(n);
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; t2[i] = mask[i] && tri[i - w - 1] + tri[i - w] + tri[i - w + 1] + tri[i - 1] + tri[i] + tri[i + 1] + tri[i + w - 1] + tri[i + w] + tri[i + w + 1] > 4 ? 1 : 0; }
        const T = rotular(t2, w, h, Math.max(12, (pxmm * 0.6) ** 2));
        // corpos: o que não é máscara nem ilha
        for (let i = 0; i < n; i++) if (corpoClaro[P.rot[i]]) pads[i] = 0;
        const C = corposDe();
        C.reg.forEach((r, k) => { if (r && (r.x0 < 3 || r.y0 < 3 || r.x1 > w - 4 || r.y1 > h - 4) && r.n < 0.3 * (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1)) C.reg[k] = null; }); // bancada aparecendo nos cantos
        // pedaços da mesma solda (reflexos escuros partem a ilha)
        const g = P.reg.map((_, i) => i), rz = i => { while (g[i] !== i) i = g[i]; return i; }, vao = Math.max(1, Math.round(pxmm * 0.1)), cz = new Map();
        for (let y = 0; y < h - vao - 1; y++) for (let x = 0; x < w - vao - 1; x++) { const i = y * w + x, p = P.rot[i]; if (!p || corpoClaro[p]) continue; for (const d of [1, w]) if (P.rot[i + d] !== p) for (let k = 1; k <= vao + 1; k++) { const q = P.rot[i + d * k]; if (q && q !== p && !corpoClaro[q]) { const c = Math.min(p, q) * 65536 + Math.max(p, q); cz.set(c, (cz.get(c) || 0) + 1); break; } } }
        for (const [c, v] of cz) if (v >= Math.max(3, pxmm * 0.12)) { const a = rz(Math.floor(c / 65536)), b = rz(c % 65536); if (a !== b) g[b] = a; }
        const grupo = P.reg.map((r, i) => (r ? rz(i) : 0)), dados = P.reg.map(() => null);
        P.reg.forEach((r, i) => { if (!r) return; const q = dados[grupo[i]] || (dados[grupo[i]] = { n: 0, sx: 0, sy: 0, x0: 1e9, y0: 1e9, x1: 0, y1: 0 }); q.n += r.n; q.sx += r.cx * r.n; q.sy += r.cy * r.n; q.x0 = Math.min(q.x0, r.x0); q.y0 = Math.min(q.y0, r.y0); q.x1 = Math.max(q.x1, r.x1); q.y1 = Math.max(q.y1, r.y1); });
        for (let i = 0; i < n; i++) if (P.rot[i]) P.rot[i] = grupo[P.rot[i]];
        P.reg = P.reg.map((r, i) => { const q = dados[i]; return q ? { id: i, n: q.n, x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, cx: q.sx / q.n, cy: q.sy / q.n } : null; });
        return { w, h, L, A, B, mask, P, T, C, corpoClaro, pxmm, colorida, matiz: ang * 180 / Math.PI, separacao: ot.separacao, Lm };
    }

    /** Eixos principais de uma região rotulada. */
    function eixos(rot, reg, w) {
        let xx = 0, yy = 0, xy = 0;
        for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) if (rot[y * w + x] === reg.id) { const a = x - reg.cx, b = y - reg.cy; xx += a * a; yy += b * b; xy += a * b; }
        const t = 0.5 * Math.atan2(2 * xy, xx - yy), ux = Math.cos(t), uy = Math.sin(t);
        let a0 = 0, a1 = 0, b0 = 0, b1 = 0;
        for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) if (rot[y * w + x] === reg.id) { const a = (x - reg.cx) * ux + (y - reg.cy) * uy, b = -(x - reg.cx) * uy + (y - reg.cy) * ux; if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b; }
        return { ux, uy, comp: a1 - a0, larg: b1 - b0 };
    }

    /** Resistor, capacitor ou diodo? Cor do corpo, faixa do catodo, faixas do código de cores. */
    function classificar(S, reg, t1, t2) {
        const { w, L, A, B } = S, rot = S.C.rot, dx = t2.x - t1.x, dy = t2.y - t1.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        const px = []; let s0 = 1e9, s1 = -1e9;
        for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) { const i = y * w + x; if (rot[i] === reg.id) { const s = (x - reg.cx) * ux + (y - reg.cy) * uy; px.push([s, i]); if (s < s0) s0 = s; if (s > s1) s1 = s; } }
        const N = 24, fx = Array.from({ length: N }, () => []);
        px.forEach(([s, i]) => fx[Math.min(N - 1, ((s - s0) / (s1 - s0 + 1e-6) * N) | 0)].push(i));
        const med = (v, f) => { if (!v.length) return 0; const o = v.map(f).sort((a, b) => a - b); return o[o.length >> 1]; };
        const quartil = (v, f, q) => { if (!v.length) return 0; const o = v.map(f).sort((a, b) => a - b); return o[(o.length * q) | 0]; };
        const todos = px.map(p => p[1]), Lt = med(todos, i => L[i]), at = med(todos, i => A[i]), bt = med(todos, i => B[i]), c = Math.hypot(at, bt), mat = Math.atan2(bt, at) * 180 / Math.PI;
        const util = fx.map((v, i) => ({ i, L: med(v, j => L[j]), q: quartil(v, j => L[j], 0.2), a: med(v, j => A[j]), b: med(v, j => B[j]), n: v.length })).slice(1, N - 1).filter(f => f.n);
        const along = (s1 - s0) / Math.max(1, eixos(rot, reg, w).larg);
        // faixa clara de lado a lado perto de uma das pontas = catodo
        const cl0 = util.filter(f => f.q > Lt + 16), seguida = cl0.every((f, i) => !i || f.i - cl0[i - 1].i === 1);
        const claras = seguida && cl0.length && cl0[0].i > 1 && cl0[cl0.length - 1].i < N - 2 ? cl0 : [], centro = claras.length ? claras.reduce((s, f) => s + f.i, 0) / claras.length / (N - 1) : 0.5;
        if (Lt < 48 && claras.length >= 1 && claras.length <= 8 && (centro < 0.36 || centro > 0.64)) return { tipo: 'D', confianca: 0.8, catodo: centro < 0.5 ? 0 : 1 };
        if (Lt < 45 && c < 24) return { tipo: 'R', confianca: todos.length && quartil(todos, i => L[i], 0.93) > Lt + 22 ? 0.85 : 0.5 };
        const escuras = util.filter(f => f.L < Lt - 14), ce = escuras.length ? escuras.reduce((s, f) => s + f.i, 0) / escuras.length / (N - 1) : 0.5;
        if (mat > 20 && mat < 75 && c > 32 && escuras.length && escuras.length <= 8 && (ce < 0.36 || ce > 0.64)) return { tipo: 'D', confianca: 0.7, catodo: ce < 0.5 ? 0 : 1 }; // vidro (1N4148)
        // código de cores: três ou mais mudanças de matiz ao longo do eixo
        let trocas = 0; for (let i = 1; i < util.length; i++) if (Math.hypot(util[i].a - util[i - 1].a, util[i].b - util[i - 1].b, (util[i].L - util[i - 1].L) * 0.7) > 14) trocas++;
        if (along > 1.6 && trocas >= 5) return { tipo: 'R', confianca: 0.75 };
        if (c > 7 && c < 48 && mat > 35 && mat < 110) return { tipo: 'C', confianca: 0.8 };
        if (Lt > 70 && c < 12) return { tipo: 'D', confianca: 0.4 }; // LED de lente clara
        if (c > 25) return { tipo: 'D', confianca: 0.35 };           // LED de lente colorida
        return { tipo: 'C', confianca: 0.35 };
    }

    // ---------------------------------------------------------------- os dois lados juntos
    /** @returns { componentes, nos, avisos, largura, altura } — coordenadas da placa endireitada (frente) */
    function detectar(frente, verso, opt = {}) {
        const lados = { frente: segmentar(frente, opt) }; if (verso) lados.verso = segmentar(verso, Object.assign({}, opt, { sensibilidade: opt.sensibilidadeVerso != null ? opt.sensibilidadeVerso : opt.sensibilidade }));
        const pxmm = opt.pxmm || 20, w = frente.w, h = frente.h, avisos = [];
        // conjuntos: cada ilha e cada trecho de trilha é um elemento
        const pai = [], novo = () => (pai.push(pai.length), pai.length - 1), raiz = i => { while (pai[i] !== i) { pai[i] = pai[pai[i]]; i = pai[i]; } return i; }, unir = (a, b) => { a = raiz(a); b = raiz(b); if (a !== b) pai[b] = a; };
        for (const [nome, S] of Object.entries(lados)) {
            S.nome = nome;
            S.eP = S.P.reg.map((r, i) => (r && !S.corpoClaro[i] ? novo() : -1)); S.eT = S.T.reg.map(r => (r ? novo() : -1));
            // ilha encosta na trilha: contato mínimo para não pegar um vizinho de raspão
            const r = Math.max(2, Math.round(pxmm * 0.11)), cont = new Map(), PR = S.P.rot, TR = S.T.rot;
            for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) {
                const i = y * w + x, p = PR[i]; if (!p || S.eP[p] < 0) continue;
                if (PR[i - 1] === p && PR[i + 1] === p && PR[i - w] === p && PR[i + w] === p) continue;
                for (const j of [i - r, i + r, i - r * w, i + r * w]) { const t = TR[j]; if (t) { const k = p * 65536 + t; cont.set(k, (cont.get(k) || 0) + 1); } }
            }
            for (const [k, v] of cont) if (v >= Math.max(3, pxmm * 0.12)) unir(S.eP[Math.floor(k / 65536)], S.eT[k % 65536]);
            if (S.separacao < 0.6) avisos.push(`As trilhas ${nome === 'frente' ? 'da frente' : 'do verso'} quase não se distinguem na foto: confira os nós, ajuste a sensibilidade ou use luz rasante.`);
            if (!S.colorida) avisos.push(`Máscara sem cor (preta, branca ou cinza) ${nome === 'frente' ? 'na frente' : 'no verso'}: corpos e trilhas se confundem mais; confira os componentes.`);
        }
        const F = lados.frente, V = lados.verso;
        if (V) F.P.reg.forEach((a, i) => { // furo passante: ilha dos dois lados no mesmo lugar
            if (!a || F.eP[i] < 0) return; const folga = Math.max(2, Math.round(pxmm * 0.25));
            const raio = Math.min(a.x1 - a.x0, a.y1 - a.y0) / 2 + folga;
            V.P.reg.forEach((b, j) => { if (b && V.eP[j] >= 0 && Math.hypot(b.cx - a.cx, b.cy - a.cy) < Math.min(raio, Math.min(b.x1 - b.x0, b.y1 - b.y0) / 2 + folga) * 0.7) unir(F.eP[i], V.eP[j]); });
        });

        const comps = [], usadas = new Set();
        const ponto = (S, i) => { const r = S.P.reg[i]; return { x: r.cx, y: r.cy, lado: S.nome, el: S.eP[i], area: r.n, chave: S.nome + i }; };
        for (const S of Object.values(lados)) {
            const outroLado = S === F ? V : F, CR = S.C.rot, alc = Math.max(3, Math.round(pxmm * 0.3));
            // quais ilhas encostam em cada corpo
            const viz = S.C.reg.map(() => new Map());
            for (let y = alc; y < h - alc; y++) for (let x = alc; x < w - alc; x++) {
                const i = y * w + x, c = CR[i]; if (!c || (CR[i - 1] === c && CR[i + 1] === c && CR[i - w] === c && CR[i + w] === c)) continue;
                for (const d of [-1, 1, -w, w]) for (let k = 1; k <= alc; k++) { const p = S.P.rot[i + d * k]; if (p && S.eP[p] >= 0) { viz[c].set(p, (viz[c].get(p) || 0) + 1); break; } }
            }
            S.C.reg.forEach((c, ci) => {
                if (!c) return; const area = c.n / (pxmm * pxmm);
                let v = [...viz[ci].entries()].filter(([, k]) => k >= Math.max(2, pxmm * 0.12)).sort((a, b) => b[1] - a[1]);
                const naBorda = c.x0 < 3 || c.y0 < 3 || c.x1 > w - 4 || c.y1 > h - 4;
                const base = { lado: S.nome, x: c.x0, y: c.y0, w: c.x1 - c.x0, h: c.y1 - c.y0 };
                let ts = v.map(([p]) => ponto(S, p));
                if (ts.length >= 2) {
                    // dois terminais opostos dominantes?
                    const [a, b] = ts, va = [a.x - c.cx, a.y - c.cy], vb = [b.x - c.cx, b.y - c.cy], cos = (va[0] * vb[0] + va[1] * vb[1]) / (Math.hypot(...va) * Math.hypot(...vb) || 1);
                    if (cos < -0.75 && (v.length === 2 || v[2][1] < v[1][1] * 0.35) && Math.max(a.area, b.area) < 6 * Math.min(a.area, b.area)) ts = [a, b];
                }
                if (ts.length < 2 && outroLado && area > 1.5) { // terminais atravessam a placa: procura as soldas do outro lado
                    const e = eixos(CR, c, w), fora = [];
                    outroLado.P.reg.forEach((r, i) => { if (!r || outroLado.eP[i] < 0) return; const X = r.cx - c.cx, Y = r.cy - c.cy, s = Math.abs(X * e.ux + Y * e.uy), t = Math.abs(-X * e.uy + Y * e.ux); if (s < e.comp * 0.5 + Math.min(e.comp * 0.8, pxmm * 6) && t < e.larg * 0.6 && r.n > (pxmm * 0.8) ** 2) fora.push(ponto(outroLado, i)); });
                    if (fora.length === 2 || (fora.length > 2 && fora.length <= 64)) ts = fora;
                }
                if (ts.length < 2) { if (naBorda || area < 1 || ts.length === 0 && area < 6) return; if (!ts.length) return; }
                ts.sort((a, b) => (Math.abs(a.y - b.y) > Math.abs(a.x - b.x) ? a.y - b.y : a.x - b.x));
                let k;
                if (ts.length === 2) k = classificar(S, c, ts[0], ts[1]);
                else if (ts.length === 1) return;
                else k = { tipo: ts.length <= 4 ? 'Q' : 'U', confianca: 0.6 };
                ts.forEach(t => usadas.add(t.chave));
                comps.push(Object.assign(base, { tipo: k.tipo, confianca: k.confianca, terminais: ts.map((t, i) => ({ nome: k.tipo === 'D' ? (k.catodo == null ? String(i + 1) : i === k.catodo ? 'K' : 'A') : String(i + 1), x: t.x, y: t.y, lado: t.lado, el: t.el })) }));
            });
        }
        // ilhas soltas (borne, conector, ponto de teste)
        const soltas = [];
        for (const S of Object.values(lados)) S.P.reg.forEach((r, i) => { if (r && S.eP[i] >= 0 && !usadas.has(S.nome + i) && r.n > (pxmm * 1.3) ** 2) soltas.push(ponto(S, i)); });

        // nós: só os que têm algum terminal ou ilha
        const nos = new Map(), no = el => { const r = raiz(el); if (!nos.has(r)) nos.set(r, { terminais: 0, pontos: [], cobre: 0 }); return nos.get(r); };
        comps.forEach(c => c.terminais.forEach(t => { const x = no(t.el); x.terminais++; t._n = x; delete t.el; }));
        soltas.forEach(t => { const x = no(t.el); if (!x.pontos.some(p => Math.hypot(p.x - t.x, p.y - t.y) < pxmm)) x.pontos.push({ x: t.x, y: t.y, lado: t.lado }); });
        for (const S of Object.values(lados)) S.T.reg.forEach((r, i) => { if (r) { const x = nos.get(raiz(S.eT[i])); if (x) x.cobre += r.n; } });
        const ord = [...nos.values()].filter(x => x.terminais || x.pontos.length).sort((a, b) => b.terminais - a.terminais || b.cobre - a.cobre);
        // provável terra: maior área de cobre com três ou mais terminais
        const gnd = ord.filter(x => x.terminais >= 3 && x.cobre > 0.06 * w * h).sort((a, b) => b.cobre - a.cobre)[0];
        if (gnd) { ord.splice(ord.indexOf(gnd), 1); ord.unshift(gnd); }
        ord.forEach((x, i) => { x.i = i; });
        comps.sort((a, b) => a.tipo.localeCompare(b.tipo) || Math.round(a.y / (pxmm * 3)) - Math.round(b.y / (pxmm * 3)) || a.x - b.x);
        const cont = {};
        comps.forEach(c => { cont[c.tipo] = (cont[c.tipo] || 0) + 1; c.ref = c.tipo + cont[c.tipo]; c.terminais.forEach(t => { t.no = t._n.i; delete t._n; }); });
        return { largura: w, altura: h, componentes: comps, nos: ord.map((x, i) => ({ nome: i === 0 && gnd ? 'GND' : 'N' + (gnd ? i : i + 1), tipo: i === 0 && gnd ? 'terra' : 'sinal', pontos: x.pontos })), avisos };
    }

    return { homografia, aplicar, retificar, espelhar, cantosAuto, tamanho, segmentar, detectar, dilatar, erodir, rotular };
}

const VISAO = criarVisao();
if (typeof module !== 'undefined') module.exports = { VISAO, criarVisao };
