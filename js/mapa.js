/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * MAPA DA PLACA: foto endireitada com componentes, terminais e nós por cima; aproxima, arrasta e devolve onde foi clicado.
 */
'use strict';
const CORES_NO = ['#ff5a36', '#ffd23f', '#3fd0ff', '#ff6ec7', '#9dff57', '#b78cff', '#ff9d2e', '#5affc8', '#6f9bff', '#f3f36b', '#ff7d8f', '#7de0ff'];
const corNo = (p, id) => { const i = p.nos.findIndex(n => n.id === id), n = p.nos[i]; return !n ? '#888' : n.tipo === 'terra' ? '#10191a' : CORES_NO[i % CORES_NO.length]; };

/** op: { lado, urls: {frente, verso}, sel, ref, marca, aoClicar({no, comp, terminal, x, y, lado}), aoTrocarLado } */
class Mapa {
    constructor(alvo, placa, op) {
        this.p = placa; this.op = op; this.lado = op.lado || 'frente'; if (!op.urls[this.lado]) this.lado = 'frente';
        this.vb = null; this.dedos = new Map(); this.alvo = alvo; alvo.classList.add('mapa');
        alvo.innerHTML = `<div class="mapa-barra"><span class="mapa-lados" role="group" aria-label="Lado da placa"></span><span class="mapa-zoom">
            <button type="button" class="btn btn-secondary btn-sm" data-z="1.35" aria-label="Aproximar" title="Aproximar">${icone('mais')}</button><button type="button" class="btn btn-secondary btn-sm" data-z="0.74" aria-label="Afastar" title="Afastar">${icone('menos')}</button><button type="button" class="btn btn-secondary btn-sm" data-z="0" aria-label="Ver a placa inteira" title="Ver a placa inteira">${icone('ajustar')}</button></span></div>
            <svg class="mapa-svg" tabindex="0" role="img" aria-label="Foto da placa com os nós"></svg>`;
        this.svg = alvo.querySelector('svg.mapa-svg');
        alvo.querySelector('.mapa-barra').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.lado) { this.lado = b.dataset.lado; if (op.aoTrocarLado) op.aoTrocarLado(this.lado); this.desenhar(); } else if (b.dataset.z) { +b.dataset.z ? this.zoom(+b.dataset.z) : (this.vb = null, this.desenhar()); } });
        const s = this.svg;
        s.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, this.pos(e)); }, { passive: false });
        s.addEventListener('pointerdown', e => { this.dedos.set(e.pointerId, [e.clientX, e.clientY]); if (this.dedos.size === 1) this.ini = { x: e.clientX, y: e.clientY, vb: this.caixa().slice(), moveu: false, alvo: e.target }; else if (this.ini) this.ini.moveu = true; });
        s.addEventListener('pointermove', e => {
            if (!this.dedos.has(e.pointerId) || !this.ini) return; const k = this.escala();
            if (this.dedos.size === 2) { const [a, b] = [...this.dedos.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); this.dedos.set(e.pointerId, [e.clientX, e.clientY]); const [c, d] = [...this.dedos.values()], d1 = Math.hypot(c[0] - d[0], c[1] - d[1]); if (d0 > 5) this.zoom(d1 / d0, this.pos({ clientX: (c[0] + d[0]) / 2, clientY: (c[1] + d[1]) / 2 })); return; }
            const dx = e.clientX - this.ini.x, dy = e.clientY - this.ini.y;
            if (!this.ini.moveu && Math.hypot(dx, dy) > 5) { this.ini.moveu = true; try { s.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } }
            if (this.ini.moveu) { this.vb = [this.ini.vb[0] - dx / k, this.ini.vb[1] - dy / k, this.ini.vb[2], this.ini.vb[3]]; this.aplicarVb(); }
        });
        const fim = e => { if (!this.dedos.delete(e.pointerId)) return; const i = this.ini; if (this.dedos.size) return; this.ini = null; if (e.type === 'pointerup' && i && !i.moveu) this.clique(e, i.alvo); };
        s.addEventListener('pointerup', fim); s.addEventListener('pointercancel', fim);
        s.addEventListener('keydown', e => { if (e.key === '+' || e.key === '=') this.zoom(1.3); else if (e.key === '-') this.zoom(0.77); else if (e.key === '0') { this.vb = null; this.desenhar(); } });
        this.desenhar();
    }
    caixa() { return this.vb || [0, 0, this.p.largura, this.p.altura]; }
    escala() { const r = this.svg.getBoundingClientRect(), v = this.caixa(); return Math.min(r.width / v[2], r.height / v[3]) || 1; }
    pos(e) { const r = this.svg.getBoundingClientRect(), v = this.caixa(), k = this.escala(); return [v[0] + v[2] / 2 + (e.clientX - r.left - r.width / 2) / k, v[1] + v[3] / 2 + (e.clientY - r.top - r.height / 2) / k]; }
    zoom(f, c) { const v = this.caixa(), W = this.p.largura, w = Math.max(W / 14, Math.min(W * 1.3, v[2] / f)), k = w / v[2], [cx, cy] = c || [v[0] + v[2] / 2, v[1] + v[3] / 2]; this.vb = [cx - (cx - v[0]) * k, cy - (cy - v[1]) * k, w, v[3] * k]; this.desenhar(); }
    aplicarVb() { this.svg.setAttribute('viewBox', this.caixa().join(' ')); }
    /** placa ↔ tela (o verso aparece como foi fotografado) */
    vira(x, y, lado = this.lado) { return lado === 'verso' ? (this.p.viradaPor === 'cima' ? [x, this.p.altura - y] : [this.p.largura - x, y]) : [x, y]; }
    clique(e, alvo) {
        const [sx, sy] = this.pos(e), [x, y] = this.vira(sx, sy), raio = 16 / this.escala(); let m = null, md = raio;
        this.p.nos.forEach(n => (n.pontos || []).forEach(q => { const d = Math.hypot(q.x - x, q.y - y); if (q.lado === this.lado && d < md) { md = d; m = { no: n.id }; } }));
        this.p.componentes.forEach(c => c.terminais.forEach((t, i) => { const d = Math.hypot(t.x - x, t.y - y); if (t.lado === this.lado && d < md) { md = d; m = { no: t.no, comp: c.id, terminal: i }; } }));
        if (!m) { const g = alvo && alvo.closest && alvo.closest('[data-comp]'); if (g) m = { comp: g.dataset.comp }; }
        if (this.op.aoClicar && x >= 0 && y >= 0 && x <= this.p.largura && y <= this.p.altura) this.op.aoClicar(Object.assign({ no: '', comp: '', terminal: -1, x, y, lado: this.lado }, m));
    }
    mostrar(o) { Object.assign(this.op, o); if (o.lado && this.op.urls[o.lado]) this.lado = o.lado; this.desenhar(); }
    desenhar() {
        this.svg.style.aspectRatio = `${this.p.largura} / ${this.p.altura}`;
        const p = this.p, op = this.op, l = this.lado, u = 1 / this.escala(), r = Math.max(4 * u, Math.min(9 * u, p.largura * 0.012)), sel = op.sel || '', cs = op.selComp || '';
        this.alvo.querySelector('.mapa-lados').innerHTML = ['frente', 'verso'].map(k => `<button type="button" class="btn btn-sm ${k === l ? 'btn-primary' : 'btn-secondary'}" data-lado="${k}" aria-pressed="${k === l}" ${op.urls[k] ? '' : 'disabled'}>${k === 'frente' ? 'Frente' : 'Verso'}</button>`).join('');
        const V = (x, y) => this.vira(x, y), f = n => n.toFixed(1), h = [`<image href="${op.urls[l] || ''}" x="0" y="0" width="${p.largura}" height="${p.altura}" preserveAspectRatio="none"/>`];
        const no = sel && p.nos.find(n => n.id === sel);
        if (no) { // liga os pontos do nó escolhido (árvore pela distância)
            const pts = pontosDoNo(p, no).map(q => V(q.x, q.y)), dentro = pts.splice(0, 1);
            while (pts.length) { let b = [1e9, 0, 0]; pts.forEach((q, i) => dentro.forEach((d, j) => { const z = Math.hypot(q[0] - d[0], q[1] - d[1]); if (z < b[0]) b = [z, i, j]; })); const [q] = pts.splice(b[1], 1), d = dentro[b[2]]; h.push(`<line class="mapa-fio" x1="${f(d[0])}" y1="${f(d[1])}" x2="${f(q[0])}" y2="${f(q[1])}" stroke-width="${f(2.2 * u)}" stroke-dasharray="${f(6 * u)} ${f(4 * u)}"/>`); dentro.push(q); }
        }
        const pxmm = p.largura / (+p.larguraMm || 60);
        (p.porBaixo || []).filter(b => b.lado === l).forEach(b => { const a = V(b.x1, b.y1), z = V(b.x2, b.y2); h.push(`<line class="mapa-sob" x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(z[0])}" y2="${f(z[1])}" stroke-width="${f(3.5 * u)}" stroke-dasharray="${f(5 * u)} ${f(3 * u)}"><title>Trilha que passa por baixo: mesmo nó</title></line>`); });
        (p.vias || []).forEach(b => { const [x, y] = V(b.x, b.y); h.push(`<circle class="mapa-via" cx="${f(x)}" cy="${f(y)}" r="${f(6 * u)}" stroke-width="${f(2.4 * u)}"><title>Via coberta: a trilha troca de camada, mesmo nó</title></circle>`); });
        p.componentes.filter(c => c.lado === l && c.fp && ENCAPS.lista[c.fp.nome]).forEach(c => {
            const ps = ENCAPS.pinosDe(c.fp, pxmm), [bw, bh] = ENCAPS.tamanhoCorpo(c.fp, pxmm), o = V(c.fp.x, c.fp.y), g = [`<rect x="${f(o[0] - bw / 2)}" y="${f(o[1] - bh / 2)}" width="${f(bw)}" height="${f(bh)}" stroke-width="${f(1.4 * u)}"/>`];
            ps.forEach((q, i) => { const [x, y] = V(q.x, q.y); g.push(`<rect class="${i ? '' : 'pino1'}" x="${f(x - q.w / 2)}" y="${f(y - q.h / 2)}" width="${f(q.w)}" height="${f(q.h)}" stroke-width="${f(1.4 * u)}"/>`); const t = c.terminais.find(t => t.nome === q.nome), fn = t ? funcaoDe(c, t) : ''; if (c.id === cs || q.h * this.escala() > 15) { const k = Math.hypot(x - o[0], y - o[1]) || 1, d = r + 9 * u; g.push(`<text x="${f(x + (x - o[0]) / k * d)}" y="${f(y + (y - o[1]) / k * d + 4 * u)}" font-size="${f(11 * u)}" stroke-width="${f(3 * u)}" text-anchor="middle">${esc(q.nome + (fn ? ' ' + fn : ''))}</text>`); } });
            h.push(`<g class="mapa-fp ${c.fpIncerto ? 'duvida' : ''}">${g.join('')}</g>`);
        });
        p.componentes.filter(c => c.lado === l).forEach(c => {
            const a = V(c.x, c.y), b = V(c.x + c.w, c.y + c.h), x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
            h.push(`<g data-comp="${esc(c.id)}" class="mapa-comp ${c.id === cs ? 'sel' : ''} ${c.confianca < 0.6 && !c.conferido ? 'duvida' : ''}"><rect x="${f(x)}" y="${f(y)}" width="${f(c.w)}" height="${f(c.h)}" stroke-width="${f((c.id === cs ? 3 : 1.6) * u)}"/><text x="${f(x + c.w / 2)}" y="${f(y - 4 * u)}" font-size="${f(12 * u)}" stroke-width="${f(3 * u)}" text-anchor="middle">${esc(c.ref)}</text></g>`);
        });
        p.nos.forEach(n => {
            const ap = sel && n.id !== sel, cor = corNo(p, n.id), rr = n.id === sel ? r * 1.35 : r, st = `fill="${cor}" stroke="#fff" stroke-width="${f(1.6 * u)}" ${ap ? 'opacity=".38"' : ''}`, dc = textoDC(n), tit = `<title>${esc(n.nome + (dc ? ': ' + dc + ' CC' : ''))}</title>`;
            (n.pontos || []).filter(q => q.lado === l).forEach(q => { const [x, y] = V(q.x, q.y); h.push(`<rect class="mapa-t" data-no="${esc(n.id)}" x="${f(x - rr)}" y="${f(y - rr)}" width="${f(2 * rr)}" height="${f(2 * rr)}" ${st}>${tit}</rect>`); });
            p.componentes.forEach(c => c.terminais.forEach(t => { if (t.no !== n.id || t.lado !== l) return; const [x, y] = V(t.x, t.y); h.push(`<circle class="mapa-t" data-no="${esc(n.id)}" cx="${f(x)}" cy="${f(y)}" r="${f(rr)}" ${st}>${tit}</circle>`); }));
        });
        if (no && textoDC(no)) pontosDoNo(p, no).filter(q => q.lado === l).forEach(q => { const [x, y] = V(q.x, q.y); h.push(`<text class="mapa-dc" x="${f(x)}" y="${f(y - r * 1.35 - 4 * u)}" font-size="${f(12 * u)}" stroke-width="${f(3.5 * u)}" text-anchor="middle">${esc(textoDC(no))}</text>`); });
        const rotulo = (q, txt, cls) => { const [x, y] = V(q.x, q.y); h.push(`<g class="${cls}"><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 2)}" fill="none" stroke-width="${f(3 * u)}"/><text x="${f(x)}" y="${f(y + r * 2 + 13 * u)}" font-size="${f(13 * u)}" stroke-width="${f(3.5 * u)}" text-anchor="middle">${esc(txt)}</text></g>`); };
        if (no) { const q = pontosDoNo(p, no).find(q => q.lado === l); if (q) rotulo(q, op.rotulos ? 'medir: ' + no.nome : no.nome, 'mapa-medir'); }
        const rf = op.ref; if (rf) { if (rf.x != null && rf.lado === l) rotulo(rf, 'referência', 'mapa-ref'); else if (rf.no) { const n = p.nos.find(n => n.id === rf.no), q = n && pontosDoNo(p, n).find(q => q.lado === l); if (q) rotulo(q, 'referência: ' + n.nome, 'mapa-ref'); } }
        if (op.fontes) (p.fontes || []).forEach(s => { [[s.pos, 1], [s.neg, 0]].forEach(([id, mais]) => { const n = p.nos.find(n => n.id === id); if (!n || (!mais && s.tipo !== 'dc')) return; const ps = pontosDoNo(p, n).filter(q => q.lado === l), q = ps.find(q => q.rotulo === 'ilha') || ps[0]; if (!q) return; const [x, y] = V(q.x, q.y), R = r * 1.9, cor = s.tipo === 'sinal' ? '#3fd0ff' : s.tipo === 'carga' ? '#ffd23f' : mais ? '#ff5a36' : '#10191a'; h.push(`<g class="mapa-fonte"><circle cx="${f(x)}" cy="${f(y)}" r="${f(R)}" fill="${cor}" stroke="#fff" stroke-width="${f(2 * u)}"/>${s.tipo === 'sinal' ? `<path d="M${f(x - R * .6)} ${f(y)}q${f(R * .3)} ${f(-R * .9)} ${f(R * .6)} 0t${f(R * .6)} 0" fill="none" stroke="#fff" stroke-width="${f(2 * u)}"/>` : `<path d="M${f(x - R * .5)} ${f(y)}h${f(R)}${mais && s.tipo === 'dc' ? `M${f(x)} ${f(y - R * .5)}v${f(R)}` : ''}" stroke="#fff" stroke-width="${f(2.4 * u)}"/>`}</g>`); }); });
        (op.marcas || []).filter(q => q.lado === l).forEach((q, i) => rotulo(q, String(i + 1), 'mapa-medir'));
        this.svg.innerHTML = h.join(''); this.aplicarVb();
    }
}
