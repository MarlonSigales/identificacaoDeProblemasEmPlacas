/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * NETLIST E SIMULAÇÃO: transforma os nós e componentes da placa num netlist SPICE (.cir, roda no ngspice e no LTspice), simula com
 * o motor do Simulador de Circuitos (lib/simulador) e devolve a forma de onda de cada nó, o caminho do sinal e a saída provável.
 */
'use strict';

const _S = typeof module !== 'undefined' ? Object.assign({ Spice: require('../lib/simulador/spice.js'), MotorSim: require('../lib/simulador/motor.js'), MODELOS_EMBUTIDOS: require('../lib/simulador/modelos-embutidos.js') }, require('./pecas.js'), require('./dados.js'))
    : { Spice, MotorSim, MODELOS_EMBUTIDOS, MODELOS_PLACA, acharPeca, funcaoDe, numero, formatar, nomeNo };
const FORMAS = { seno: 'Senoide', quadrada: 'Quadrada', triangular: 'Triangular' };
const PRESETS_SINAL = { guitarra: { nome: 'Guitarra', amp: '0,2', freq: '440', rs: '10k', forma: 'seno' }, linha: { nome: 'Áudio de linha', amp: '1', freq: '1k', rs: '600', forma: 'seno' }, rede: { nome: 'Secundário de 9 V, 60 Hz', amp: '12,7', freq: '60', rs: '1', forma: 'seno' }, logico: { nome: 'Lógico 0 a 5 V', amp: '2,5', freq: '1k', rs: '100', forma: 'quadrada', offset: '2,5' } };

/** Valor de R, C ou L: "10 kΩ", "4k7", "100 nF", código de 3 dígitos de capacitor ("104" = 100 nF). */
function valorComp(c) {
    let s = String(c.valor || '').trim().replace(/\s+/g, '').replace(/μ/g, 'µ').split(/[\/;]|(?<=[a-zµ])(?=\d+V)/i)[0].replace(/(farads?|henrys?|ohms?|Ω|\u2126|F|H)$/i, ''); if (!s) return null;
    if (c.tipo === 'C' && /^\d{3}$/.test(s)) return parseInt(s.slice(0, 2), 10) * Math.pow(10, +s[2]) * 1e-12;
    if (/^\d*r\d+$/i.test(s)) s = s.replace(/r/i, '.'); s = s.replace(/r$/i, ''); if (c.tipo === 'R') s = s.replace(/(\d)m$/, '$1m').replace(/meg$/i, 'M');
    const v = _S.numero(s); return v != null && isFinite(v) && v > 0 ? v : null;
}
const spN = v => String(Number(Number(v).toPrecision(6)));
const limpo = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\+/, 'P').replace(/^-/, 'N').replace(/[^\w]+/g, '_').toUpperCase().slice(0, 24) || 'N';
function diodoDe(c, extras) {
    const s = String(c.valor || '').toUpperCase().replace(/\s+/g, ''), z = s.match(/^(?:ZENER|BZX\d+-?C?|Z)?(\d+)[V,.](\d*)V?$/) || s.match(/^ZENER(\d+)()V?$/);
    if (z || /^1N47(2[89]|[34]\d|5[0-4])/.test(s)) { const tab = [3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1, 10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39], v = z ? parseFloat(z[1] + '.' + (z[2] || 0)) : tab[+s.slice(4, 6) - 28], n = 'DZ_' + String(v).replace('.', 'V'); extras.add(`.model ${n} D(IS=1n N=1.2 RS=2 BV=${v} IBV=5m)`); return n; }
    if (/LED/.test(s)) return /AZUL|BLUE|BRANC|WHITE/.test(s) ? 'LED_AZUL' : /VERDE|GREEN/.test(s) ? 'LED_VERDE' : 'LED_VERMELHO';
    if (/1N34|1N60|GERM|OA\d/.test(s)) return '1N34A'; if (/BAT4/.test(s)) return 'BAT41'; if (/1N58|SS\d|SCHOTTKY|B5819|MBR/.test(s)) return '1N5819'; if (/1N400|^M[1-7]$|S1[A-M]|1N5[34]|RS1|US1|FR10/.test(s)) return '1N4007'; if (/1N4148|1N914|LL4148|BAV|BAS/.test(s)) return '1N4148'; return s ? null : '';
}

/** Monta o netlist. Devolve { texto, corpo, nos: Map(id → nome SPICE), avisos, faltam, oscila, usados } */
function gerarNetlist(p, op = {}) {
    const avisos = [], faltam = [], nos = new Map(), nomes = new Set(['0', 'GND']), linhas = [], modelos = new Set(), subs = new Set(), extras = new Set(); let oscila = false;
    p.nos.forEach(n => { if (n.tipo === 'terra') { nos.set(n.id, '0'); return; } let s = limpo(n.nome), i = 2; const b = s; while (nomes.has(s)) s = b + '_' + i++; nomes.add(s); nos.set(n.id, s); });
    if (!p.nos.some(n => n.tipo === 'terra')) avisos.push('Nenhum nó está marcado como Terra (GND). Marque um na etapa Nós.');
    const id = new Set(), ref = (l, r) => { let s = limpo(r); if (s[0] !== l) s = l + '_' + s; const b = s; let i = 2; while (id.has(s)) s = b + '_' + i++; id.add(s); return s; }, N = t => nos.get(t.no), livre = (() => { let i = 1; return () => 'NC_' + i++; })();
    for (const c of p.componentes) {
        if (c.tipo === 'W' || (c.tipo === 'R' && c.terminais.length === 2 && c.terminais[0].no === c.terminais[1].no)) continue; // jumper: já é um nó só
        const ts = c.terminais, nome = `${c.ref}${c.valor ? ' (' + c.valor + ')' : ''}`;
        if (/^[RCLF]$/.test(c.tipo) && ts.length === 2) {
            const v = c.tipo === 'F' ? 0.01 : valorComp(c); if (v == null) { faltam.push(`${c.ref}: ${c.valor ? `valor "${c.valor}" não entendido` : 'sem valor'}`); continue; }
            const l = c.tipo === 'F' ? 'R' : c.tipo; linhas.push(`${ref(l, c.ref)} ${N(ts[0])} ${N(ts[1])} ${spN(v)}`); continue;
        }
        if (c.tipo === 'R' && ts.length === 3) { const v = valorComp(c), k = Math.max(0.001, Math.min(0.999, (c.curso == null || c.curso === '' ? 50 : +c.curso) / 100)); if (v == null) { faltam.push(`${c.ref}: potenciômetro sem valor`); continue; } const r = ref('R', c.ref); linhas.push(`${r}A ${N(ts[0])} ${N(ts[1])} ${spN(v * k)}`, `${r}B ${N(ts[1])} ${N(ts[2])} ${spN(v * (1 - k))}`); continue; }
        if (c.tipo === 'D' && ts.length === 2) { let m = diodoDe(c, extras); if (m === '') { m = '1N4148'; avisos.push(`${c.ref}: diodo sem código; usei 1N4148.`); } if (m === null) { m = '1N4007'; avisos.push(`${c.ref}: não conheço "${c.valor}"; usei 1N4007.`); } let a = ts.find(t => /^A/i.test(t.nome)), k = ts.find(t => /^K|^C/i.test(t.nome)); if (!a || !k) { [a, k] = ts; avisos.push(`${c.ref}: polaridade não informada; supus anodo no terminal ${ts[0].nome}.`); } modelos.add(m); linhas.push(`${ref('D', c.ref)} ${N(a)} ${N(k)} ${m}`); continue; }
        if (/^[QU]$/.test(c.tipo)) {
            const q = _S.acharPeca(c.valor); if (!q) { faltam.push(`${c.ref}: ${c.valor ? `não tenho modelo de "${c.valor}"` : 'informe o código da peça'}`); continue; }
            const f = {}; ts.forEach(t => { const k = _S.funcaoDe(c, t); if (k && !(k in f)) f[k] = N(t); }); const pede = l => { const x = l.filter(k => !(k in f)); if (x.length) { faltam.push(`${c.ref}: falta ligar ${x.join(', ')}`); return false; } return true; };
            if (q.classe === 'Q') { if (pede(['C', 'B', 'E'])) { modelos.add(q.modelo); linhas.push(`${ref('Q', c.ref)} ${f.C} ${f.B} ${f.E} ${q.modelo}`); } }
            else if (q.classe === 'M') { if (pede(['D', 'G', 'S'])) { modelos.add(q.modelo); linhas.push(`${ref('M', c.ref)} ${f.D} ${f.G} ${f.S} ${f.S} ${q.modelo}`); } }
            else if (q.classe === 'J') { if (pede(['D', 'G', 'S'])) { modelos.add(q.modelo); linhas.push(`${ref('J', c.ref)} ${f.D} ${f.G} ${f.S} ${q.modelo}`); } }
            else if (q.aops) { if (!pede(['V+', 'V-'])) continue; subs.add(q.modelo); for (const k of (q.aops === 1 ? [''] : ['A', 'B', 'C', 'D'].slice(0, q.aops))) { const i = 'IN' + k + '+', j = 'IN' + k + '-', o = 'OUT' + k; if (!(i in f) && !(j in f)) continue; linhas.push(`${ref('X', c.ref + k)} ${f[i] || livre()} ${f[j] || livre()} ${f['V+']} ${f['V-']} ${f[o] || livre()} ${q.modelo}`); } }
            else { if (q.texto) extras.add(q.texto.trim()); else subs.add(q.modelo); const o = q.ordem.split(' '); if (!pede(o.filter(k => /^(GND|VCC|VS|IN|OUT|VDD|VSS|A|K|E|C)$/.test(k)))) continue; linhas.push(`${ref('X', c.ref)} ${o.map(k => f[k] || livre()).join(' ')} ${q.modelo}`); if (q.oscila) oscila = true; }
            continue;
        }
        if (c.tipo !== 'J' && c.tipo !== 'X') faltam.push(`${nome}: ${ts.length ? 'número de terminais fora do esperado' : 'sem terminais'}`);
    }
    const fontes = []; (p.fontes || []).forEach((s, i) => {
        const a = nos.get(s.pos), b = nos.get(s.neg) || (s.neg ? null : '0'); if (a == null || b == null || a === b) { avisos.push(`${s.tipo === 'dc' ? 'Alimentação' : 'Sinal'} ${i + 1}: escolha dois nós diferentes.`); return; }
        const rs = _S.numero(s.rs), r = rs != null && rs > 0 ? rs : s.tipo === 'dc' ? 0.05 : 0.1, n = `${s.tipo === 'dc' ? 'VCC' : s.tipo === 'carga' ? 'RCARGA' : 'VSIN'}${i + 1}`;
        if (s.tipo === 'carga') { const v = _S.numero(s.v); if (v > 0) linhas.push(`${n} ${a} ${b} ${spN(v)}`); return; }
        if (s.tipo === 'dc') { const v = _S.numero(s.v); if (v == null) { avisos.push(`Alimentação ${i + 1}: informe a tensão.`); return; } linhas.push(`${n} ${n}_I ${b} DC ${spN(v)}`, `R${n} ${n}_I ${a} ${spN(r)}`); fontes.push({ s, freq: 0 }); return; }
        const amp = _S.numero(s.amp), fr = _S.numero(s.freq), off = _S.numero(s.offset) || 0; if (!(amp > 0) || !(fr > 0)) { avisos.push(`Sinal ${i + 1}: informe amplitude e frequência.`); return; }
        const T = 1 / fr, on = s.forma === 'quadrada' ? `PULSE(${spN(off - amp)} ${spN(off + amp)} 0 ${spN(T / 500)} ${spN(T / 500)} ${spN(T / 2 - T / 500)} ${spN(T)})` : s.forma === 'triangular' ? `PULSE(${spN(off - amp)} ${spN(off + amp)} 0 ${spN(T / 2 * .998)} ${spN(T / 2 * .998)} ${spN(T * .002)} ${spN(T)})` : `SIN(${spN(off)} ${spN(amp)} ${spN(fr)})`;
        linhas.push(`${n} ${n}_I ${b} ${on}`, `R${n} ${n}_I ${a} ${spN(r)}`); fontes.push({ s, freq: fr, amp });
    });
    // nó sem caminho até o terra trava o SPICE: 100 GΩ em cada um
    const ligados = new Set(linhas.flatMap(l => l.split(' ').slice(1))), fuga = [...nos.values()].filter(n => n !== '0' && ligados.has(n)).map((n, i) => `RFUGA${i + 1} ${n} 0 100G`);
    const biblioteca = textoModelos([...modelos], [...subs]), f0 = Math.max(0, ...fontes.map(f => f.freq)), fmin = Math.min(...fontes.filter(f => f.freq).map(f => f.freq), Infinity);
    const dur = isFinite(fmin) ? 10 / fmin : 0.02, passo = f0 ? 1 / f0 / 200 : dur / 2000;
    const tit = `${p.nome || 'Placa'} - netlist gerado pela Identificacao de Problemas em Placas (nos lidos da foto: confira)`.normalize('NFD').replace(/[^\x20-\x7e]/g, '');
    const texto = [tit, '* nos: ' + p.nos.map(n => `${nos.get(n.id)}=${n.nome}`).join(', ').normalize('NFD').replace(/[^\x20-\x7e]/g, ''), ...faltam.map(x => '* FORA DO NETLIST: ' + x.normalize('NFD').replace(/[^\x20-\x7e]/g, '')), '', ...linhas, ...fuga, '', biblioteca, ...extras, '', `.tran ${spN(passo)} ${spN(dur)}`, '.end', ''].join('\n').replace(/\n{3,}/g, '\n\n');
    void op; return { texto, corpo: [...linhas, ...fuga], biblioteca: biblioteca + '\n' + [...extras].join('\n'), nos, avisos, faltam, oscila, fontes, f0, fmin: isFinite(fmin) ? fmin : 0 };
}
let _lib = null;
function bibliotecaSpice() { if (!_lib) { _lib = { m: new Map(), s: new Map() }; for (const t of [...Object.values(_S.MODELOS_EMBUTIDOS), _S.MODELOS_PLACA]) { const b = _S.Spice.lerBiblioteca(t); b.modelos.forEach(x => _lib.m.set(x.nome.toUpperCase(), x)); b.subckts.forEach(x => _lib.s.set(x.nome.toUpperCase(), x)); } } return _lib; }
function textoModelos(ms, ss) { const L = bibliotecaSpice(), out = [], feitos = new Set(), por = n => { if (feitos.has(n)) return; feitos.add(n); const s = L.s.get(n); if (!s) return; s.corpo.forEach(l => { if (/^x/i.test(l)) por(l.trim().split(/\s+/).pop().toUpperCase()); }); out.push(s.texto); }; ms.forEach(m => { const x = L.m.get(m.toUpperCase()); if (x) out.push(x.texto); }); ss.forEach(s => por(s.toUpperCase())); return out.join('\n'); }

/** Netlist → primitivos do motor. */
function primitivos(net) {
    const extra = _S.Spice.lerBiblioteca(net.biblioteca), M = new Map(extra.modelos.map(m => [m.nome.toUpperCase(), m])), Sb = new Map(extra.subckts.map(s => [s.nome.toUpperCase(), s])), idx = new Map([['0', 0]]), avisos = [], prims = [];
    const no = n => { const u = String(n).replace(/^PL\./, '').toUpperCase(); if (u === '0') return 0; if (!idx.has(u)) idx.set(u, idx.size); return idx.get(u); };
    const top = _S.Spice.lerBiblioteca('.subckt PL\n' + net.corpo.join('\n') + '\n.ends').subckts[0];
    _S.Spice.expandir(top, [], 'PL', { no, prims, avisos, buscarModelo: (n, loc) => (loc || []).find(m => m.nome.toUpperCase() === String(n).toUpperCase()) || M.get(String(n).toUpperCase()), buscarSubckt: n => Sb.get(String(n).toUpperCase()) });
    return { prims, idx, avisos };
}

/** Ponto de operação: capacitores abertos, indutores em curto, sinais no nível médio; as fontes sobem em rampa. */
function pontoDeOperacao(prims, nNos) {
    let k = 0; const media = f => (f.forma === 'pulso' ? (f.v1 + f.v2) / 2 : f.forma === 'dc' ? f.dc : f.offset || 0);
    const q = prims.filter(e => e.tipo !== 'C').map(e => (e.tipo === 'L' ? Object.assign({}, e, { tipo: 'V', fonte: { forma: 'dc', dc: 0 } }) : e.tipo === 'V' || e.tipo === 'I' ? Object.assign({}, e, { fonte: { forma: 'dc', get dc() { return media(e.fonte) * k; } } }) : e.tipo === 'QJ' ? null : e)).filter(Boolean);
    const m = new _S.MotorSim.Motor({ nNos, prims: q }); for (let i = 1; i <= 25; i++) { k = Math.min(1, i / 20); m.passo(1e-3); }
    if (m.naoConvergiu > 20) return null; const est = m.estados(), v = n => m.v(n);
    prims.forEach(e => { if (e.tipo === 'C') est[e.nome] = { v: v(e.nos[0]) - v(e.nos[1]), i: 0 }; else if (e.tipo === 'L') { const r = m.prim(e.nome); est[e.nome] = { v: 0, i: r ? -r.i : 0 }; } else if (e.tipo === 'QJ') est[e.nome] = { q: 0, i: 0, v: v(e.nos[0]) - v(e.nos[1]) }; (e.nos || []).forEach((n, i) => { est.__nos[e.nome + '#' + i] = v(n); }); });
    return { est, v: Array.from({ length: nNos }, (_, i) => m.v(i)) };
}

const medir = (y, t) => { let mx = -Infinity, mn = Infinity, s = 0, s2 = 0; for (const v of y) { if (v > mx) mx = v; if (v < mn) mn = v; s += v; s2 += v * v; } const n = y.length, md = s / n, vpp = mx - mn; let f = 0; if (vpp > 1e-6) { const c = []; let baixo = false; const hi = md + vpp * .1, lo = md - vpp * .1; for (let i = 1; i < n; i++) { if (y[i] < lo) baixo = true; else if (y[i] > hi && baixo) { baixo = false; c.push(t[i]); } } if (c.length > 1) f = (c.length - 1) / (c[c.length - 1] - c[0]); } return { vpp, vmed: md, vef: Math.sqrt(s2 / n), max: mx, min: mn, freq: f }; };
/** Fundamental na frequência f (amplitude e fase) e distorção até a 9ª harmônica, sobre um número inteiro de períodos. */
function harmonicas(y, dt, f) { const N = Math.round(1 / f / dt), n = Math.floor(y.length / N) * N; if (N < 8 || !n) return null; const h = []; for (let k = 1; k <= 9; k++) { let a = 0, b = 0; for (let i = y.length - n; i < y.length; i++) { const w = 2 * Math.PI * k * i / N; a += y[i] * Math.cos(w); b += y[i] * Math.sin(w); } h.push([2 * Math.hypot(a, b) / n, Math.atan2(a, b)]); } return { amp: h[0][0], fase: h[0][1] * 180 / Math.PI, thd: h[0][0] > 1e-9 ? Math.sqrt(h.slice(1).reduce((s, x) => s + x[0] ** 2, 0)) / h[0][0] * 100 : null }; }

/** Simula. op: { doZero, tempo (s), aoAvancar(0..1), cancelado() }. Assíncrona para não travar a página. */
async function simularPlaca(p, op = {}) {
    const net = gerarNetlist(p); if (!net.fontes.length) throw new Error(net.avisos[0] || 'Ponha ao menos uma alimentação ou um sinal.'); if (!p.nos.some(n => n.tipo === 'terra')) throw new Error(net.avisos[0]);
    const { prims, idx, avisos } = primitivos(net), nNos = idx.size, zero = op.doZero || net.oscila; let po = null, est = null; try { po = pontoDeOperacao(prims, nNos); } catch (e) { po = null; } if (!zero && po) est = po.est;
    const f = net.fmin, T = f ? 1 / f : 0, dur = op.tempo > 0 ? op.tempo : T ? 4 * T : net.oscila ? 0.05 : 0.01, n1 = T ? Math.max(200, Math.min(2000, Math.round(200 * net.f0 / f))) : 0, dt = T ? T / n1 : dur / 2000, m = new _S.MotorSim.Motor({ nNos, prims }, est || undefined), N = Math.max(50, Math.round(dur / dt));
    if (N > 400000) throw new Error('Tempo longo demais para esta frequência. Reduza o tempo mostrado.'); let relogio = Date.now(); const respira = async x => { if (Date.now() - relogio > 40) { if (op.aoAvancar) op.aoAvancar(x); await new Promise(r => setTimeout(r)); relogio = Date.now(); if (op.cancelado && op.cancelado()) throw new Error('Simulação cancelada.'); } };
    // espera o regime: a média e a amplitude de cada nó param de mudar de um período para o outro
    let regime = !T, ant = null, per = 0; const maxPer = T ? Math.min(3000, Math.max(20, Math.ceil(5 / T), 60)) : 0, inicio = Date.now();
    if (T && !(op.tempo > 0 && zero)) while (per < maxPer && Date.now() - inicio < (op.limite || 20000)) { const s = new Float64Array(nNos), mx = new Float64Array(nNos).fill(-Infinity), mn = new Float64Array(nNos).fill(Infinity); for (let i = 0; i < n1; i++) { m.passo(dt); for (let k = 1; k < nNos; k++) { const v = m.v(k); s[k] += v; if (v > mx[k]) mx[k] = v; if (v < mn[k]) mn[k] = v; } if (!(i & 31)) await respira(Math.min(.8, per / 200)); } per++; const a = Array.from(s, (v, k) => [v / n1, k ? mx[k] - mn[k] : 0]); if (ant && per > 3 && a.every(([x, y], k) => Math.abs(x - ant[k][0]) < 2e-4 * (1 + Math.abs(x)) + y * 2e-4 && Math.abs(y - ant[k][1]) < 1e-4 + y * 2e-3)) { regime = true; ant = a; break; } ant = a; }
    const t = new Float64Array(N + 1), y = Array.from({ length: nNos }, () => new Float64Array(N + 1)); for (let i = 0; i <= N; i++) { if (i) m.passo(dt); t[i] = i * dt; for (let k = 1; k < nNos; k++) y[k][i] = m.v(k); if (!(i & 31)) await respira(.8 + .2 * i / N); }
    const r = { em: new Date().toISOString(), nos: {}, t, dt, regime, periodos: per, f, netlist: net.texto, avisos: [...net.avisos, ...avisos], faltam: net.faltam, naoConvergiu: m.naoConvergiu, oscila: net.oscila };
    const sin = (p.fontes || []).find(s => s.tipo === 'sinal' && net.nos.get(s.pos) != null); r.entrada = sin ? sin.pos : '';
    for (const n of p.nos) { const k = idx.get(net.nos.get(n.id)); if (k == null || (k === 0 && n.tipo !== 'terra')) continue; const v = k ? y[k] : new Float64Array(N + 1); r.nos[n.id] = Object.assign(medir(v, t), { y: v, op: po ? po.v[k] : null }, f ? { h: harmonicas(v.subarray(1), dt, f) } : {}); }
    const base = r.nos[r.entrada] && r.nos[r.entrada].h; if (base && base.amp > 1e-9) for (const x of Object.values(r.nos)) if (x.h) { x.ganho = x.h.amp / base.amp; x.defasagem = ((x.h.fase - base.fase + 540) % 360) - 180; }
    r.caminho = caminhoDoSinal(p, r); r.saida = p.saida && r.nos[p.saida] ? p.saida : saidaProvavel(p, r); r.saidaEscolhida = !!(p.saida && r.nos[p.saida]); return r;
}

/** Nós em ordem de distância da entrada (em componentes atravessados), sem passar por terra nem alimentação. [{ no, via: [ref], de }] */
function caminhoDoSinal(p, r) {
    const fixo = new Set([...p.nos.filter(n => n.tipo !== 'sinal').map(n => n.id), ...(p.fontes || []).filter(s => s.tipo === 'dc').flatMap(s => [s.pos, s.neg])]), ini = r.entrada || ((p.fontes || []).find(s => s.tipo === 'dc') || {}).pos; if (!ini) return [];
    const dist = new Map([[ini, { no: ini, via: [], de: '' }]]), fila = [ini]; const passa = (c, a, b) => { // sentido do sinal nos ativos
        if (!/^[QU]$/.test(c.tipo)) return true; const fa = c.terminais.filter(t => t.no === a).map(t => _S.funcaoDe(c, t)), fb = c.terminais.filter(t => t.no === b).map(t => _S.funcaoDe(c, t)); if (fa.concat(fb).every(x => !x)) return true;
        const ent = /^(B|G|IN.*|TRIG|THR|A\d?|E|S)$/, sai = /^(C|D|E|S|OUT.*|DIS|B\d)$/, can = x => (x.match(/^(?:IN|OUT)([A-D])/) || [])[1]; return fa.some(x => ent.test(x) && fb.some(z => sai.test(z) && z !== x && (!can(x) || can(x) === can(z)))); };
    while (fila.length) { const a = fila.shift(); if (r.entrada && fixo.has(a) && a !== ini) continue; for (const c of p.componentes) { if (!c.terminais.some(t => t.no === a)) continue; for (const t of c.terminais) { if (t.no === a || !passa(c, a, t.no)) continue; if (r.entrada && fixo.has(t.no)) continue; const d = dist.get(t.no); if (d) { if (d.de === a && !d.via.includes(c.ref)) d.via.push(c.ref); continue; } if (!r.nos[t.no] || (p.nos.find(n => n.id === t.no) || {}).tipo === 'terra') continue; dist.set(t.no, { no: t.no, via: [c.ref], de: a }); fila.push(t.no); } } }
    return [...dist.values()];
}
/** Saída provável: nó de borne/ilha mais longe da entrada que tenha sinal; em fontes, a saída do regulador. */
function saidaProvavel(p, r) {
    const usados = new Set((p.fontes || []).flatMap(s => [s.pos, s.neg])), cam = r.caminho.map((x, i) => Object.assign({ i }, x)).filter(x => !usados.has(x.no) && r.nos[x.no]), reg = p.componentes.filter(c => (_S.acharPeca(c.valor) || {}).regulador).flatMap(c => c.terminais.filter(t => _S.funcaoDe(c, t) === 'OUT').map(t => t.no)).filter(n => !usados.has(n)); if (reg.length) return reg[0];
    const amp = r.entrada && r.nos[r.entrada] ? r.nos[r.entrada].vpp : 0, nota = x => { const n = p.nos.find(k => k.id === x.no), s = r.nos[x.no]; return x.i + ((n.pontos || []).length ? 30 : 0) + (/sa[ií]da?|out/i.test(n.nome) ? 60 : 0) - (amp && s.vpp < amp * 1e-3 ? 80 : 0); };
    const m = cam.sort((a, b) => nota(b) - nota(a))[0]; return m ? m.no : '';
}
/** Resumo guardado com a placa (vai para a IA e para o relatório). */
function resumoSim(p, r) { const o = { em: r.em, regime: r.regime, saida: r.saida, saidaEscolhida: r.saidaEscolhida, entrada: r.entrada, faltam: r.faltam, nos: {} }; for (const [k, x] of Object.entries(r.nos)) { const a = v => (v == null || !isFinite(v) ? null : Number(v.toPrecision(5))); o.nos[k] = { vpp: x.vpp < 1e-6 ? 0 : a(x.vpp), vmed: Math.abs(x.vmed) < 1e-6 ? 0 : a(x.vmed), freq: a(x.freq), ganho: a(x.ganho), thd: x.h && x.vpp > 1e-4 ? a(x.h.thd) : null }; } return o; }

if (typeof module !== 'undefined') module.exports = { gerarNetlist, simularPlaca, valorComp, resumoSim, primitivos, pontoDeOperacao, diodoDe, PRESETS_SINAL };
