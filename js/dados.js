/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * DADOS: modelo da placa e do caso (placa com defeito), leitura de números, comparação das medições e banco no navegador
 * (IndexedDB: placas, casos e imagens). A parte sem banco roda também no Node (testes).
 */
'use strict';

const TIPOS_COMP = { R: 'Resistor', C: 'Capacitor', D: 'Diodo / LED', L: 'Indutor', Q: 'Transistor / regulador', U: 'Circuito integrado', J: 'Conector', F: 'Fusível', W: 'Jumper (fio ou 0 Ω)', X: 'Outro' };
const TIPOS_NO = { sinal: 'Sinal', alimentacao: 'Alimentação', terra: 'Terra (GND)' };
/** Tipos de medição. "ligada": se a placa tem de estar energizada. campos: [chave, rótulo, unidade]; o primeiro é o principal. */
const TIPOS_MED = {
    osc: { nome: 'Forma de onda (osciloscópio)', ligada: true, campos: [['vpp', 'Vpp', 'V'], ['vmed', 'Tensão média', 'V'], ['freq', 'Frequência', 'Hz'], ['ciclo', 'Ciclo ativo', '%']] },
    tensao: { nome: 'Tensão contínua', ligada: true, campos: [['v', 'Tensão', 'V']] },
    tensao_ca: { nome: 'Tensão alternada (RMS)', ligada: true, campos: [['v', 'Tensão', 'V']] },
    diodo: { nome: 'Teste de diodo', ligada: false, campos: [['v', 'Queda', 'V']] },
    resistencia: { nome: 'Resistência', ligada: false, campos: [['r', 'Resistência', 'Ω']] },
    corrente: { nome: 'Corrente', ligada: true, campos: [['i', 'Corrente', 'A']] }
};

let _seq = 0;
const uid = p => p + Date.now().toString(36) + (_seq++).toString(36) + Math.random().toString(36).slice(2, 6);
const agora = () => new Date().toISOString();

function novaPlaca() {
    return { id: uid('p'), formato: 'placas-placa', versao: 1, nome: '', modelo: '', revisao: '', funcao: '', alimentacao: '', cuidados: '', larguraMm: 60, viradaPor: 'lado',
        fotos: {}, largura: 0, altura: 0, porBaixo: [], vias: [], fontes: [], saida: '', sim: null, esquematicos: [], componentes: [], nos: [], medicoes: [], sensibilidade: 0, sensibilidadeVerso: 0, trilhaEscura: false, criadoEm: agora(), atualizadoEm: agora() };
}
function novoCaso(placaId) {
    return { id: uid('c'), formato: 'placas-caso', versao: 1, placaId, identificacao: '', sintoma: '', historico: '', pedido: null, medicoes: [], diagnostico: null, situacao: 'aberto', causaReal: '', reparo: '', criadoEm: agora(), atualizadoEm: agora() };
}
/** Fonte da simulação. tipo: 'dc' (alimentação), 'sinal' (entrada) ou 'carga' (resistor na saída). */
function novaFonte(tipo, d = {}) { return Object.assign({ id: uid('f'), tipo, pos: '', neg: '', v: tipo === 'dc' ? '9' : tipo === 'carga' ? '10k' : '', rs: tipo === 'sinal' ? '10k' : '', amp: '0,2', freq: '440', offset: '0', forma: 'seno' }, d); }
function novaMedicao(noId, dados = {}) {
    return Object.assign({ id: uid('m'), no: noId, tipo: 'tensao', ref: { no: '', texto: '', x: null, y: null, lado: '' }, condicao: '', valores: {}, tolerancia: 10, escala: '', imagem: '', nota: '', motivo: '', pedido: '' }, dados);
}

/** Lê "4,7k", "3.3", "1 200", "10m", "OL" (circuito aberto) → número; vazio ou ilegível → null. */
function numero(t) {
    if (typeof t === 'number') return isFinite(t) || t === Infinity ? t : null;
    let s = String(t == null ? '' : t).trim(); if (!s) return null;
    if (/^(ol|o\.l\.?|aberto|inf(inito)?|∞)$/i.test(s)) return Infinity;
    s = s.replace(/\s+/g, '').replace(/(Ω|ohms?|vpp|vrms|hz|v|a|%)$/i, '');
    if (/^[-+]?\d{1,3}(\.\d{3})+,\d+/.test(s)) s = s.replace(/\./g, ''); // 1.234,5
    s = s.replace(',', '.');
    const m = s.match(/^([-+]?\d*\.?\d+(?:e[-+]?\d+)?)([pnuµmkKMG]?)(\d*)$/); if (!m) return null;
    let n = parseFloat(m[3] && m[2] && !m[1].includes('.') ? m[1] + '.' + m[3] : m[1]); if (m[3] && (!m[2] || m[1].includes('.'))) return null;
    return n * ({ p: 1e-12, n: 1e-9, u: 1e-6, 'µ': 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9 }[m[2]] || 1);
}
/** 4700 → "4,7 k"; Infinity → "OL (aberto)" */
function formatar(n, un = '') {
    if (n == null) return '—'; if (n === Infinity) return 'OL (aberto)';
    const a = Math.abs(n); let f = 1, p = '';
    if (un !== '%' && a) { if (a >= 1e6) { f = 1e6; p = 'M'; } else if (a >= 1e3) { f = 1e3; p = 'k'; } else if (a < 1e-6) { f = 1e-9; p = 'n'; } else if (a < 1e-3) { f = 1e-6; p = 'µ'; } else if (a < 0.1) { f = 1e-3; p = 'm'; } }
    return String(Number((n / f).toPrecision(4))).replace('.', ',') + (un || p ? ' ' + p + un : '');
}

const igualRef = (a, b) => (a.no || '') === (b.no || '') && (a.no ? true : String(a.texto || '').trim().toLowerCase() === String(b.texto || '').trim().toLowerCase());
/** Medição boa equivalente: mesmo nó, tipo e referência; a condição desempata. */
function medicaoBoa(placa, m) {
    const boa = m.boaId && placa.medicoes.find(x => x.id === m.boaId && x.no === m.no && x.tipo === m.tipo && igualRef(x.ref, m.ref)); if (boa) return boa;
    const c = placa.medicoes.filter(x => x.no === m.no && x.tipo === m.tipo && igualRef(x.ref, m.ref));
    const cond = s => String(s || '').trim().toLowerCase();
    return c.find(x => cond(x.condicao) === cond(m.condicao)) || (c.length === 1 && (!cond(m.condicao) || !cond(c[0].condicao)) ? c[0] : null);
}

/** Tensão contínua de referência de um nó em relação ao GND: 0 no terra, a informada nos outros, null se não houver. */
function dcDoNo(placa, id) { const n = placa.nos.find(x => x.id === id); return !n ? null : n.tipo === 'terra' ? 0 : numero(n.vcc); }
/** Tensão contínua onde está a ponta preta (nó ou ponto fora dos nós). */
const dcDaRef = (placa, ref) => (ref && ref.no ? dcDoNo(placa, ref.no) : numero(ref && ref.vcc));
/** Sem medição boa, a tensão contínua informada serve de referência: esperado = nó − ponta preta. */
function referenciaDC(placa, m) {
    const k = { tensao: 'v', osc: 'vmed' }[m.tipo], n = placa.nos.find(x => x.id === m.no); if (!k || !n) return null;
    const a = dcDoNo(placa, m.no), b = dcDaRef(placa, m.ref); if (a == null || b == null || !isFinite(a) || !isFinite(b)) return null;
    return { nominal: true, no: m.no, tipo: m.tipo, ref: m.ref, condicao: '', valores: { [k]: String(Number((a - b).toPrecision(6))) }, tolerancia: numero(n.vccTol) != null ? numero(n.vccTol) : 5, escala: '', imagem: '', nota: '' };
}
/** "5 V" para o nó com tensão contínua de referência; vazio se não houver. Vale para todos os terminais do nó. */
const textoDC = n => (n && n.tipo !== 'terra' && numero(n.vcc) != null ? formatar(numero(n.vcc), 'V') : '');
const nosComDC = placa => placa.nos.filter(n => n.tipo !== 'terra' && numero(n.vcc) != null);

/** Desvio entre a placa boa e a em teste, campo a campo. situacao: 'igual' | 'diferente' | 'imagem' (só print) | 'sem-valor' | 'sem-referencia' */
function comparar(placa, m) {
    const boa = medicaoBoa(placa, m) || referenciaDC(placa, m); if (!boa) return { boa: null, situacao: 'sem-referencia', campos: [], pior: 0 };
    const tol = numero(boa.tolerancia) != null ? numero(boa.tolerancia) : 10;
    // piso: desvio de poucos milivolts em torno de zero não é defeito
    const piso = { v: 0.1, vpp: 0.05, vmed: 0.1, freq: 1, ciclo: 5, r: 1, i: 0.002 };
    const campos = [];
    for (const [k, rot, un] of TIPOS_MED[m.tipo].campos) {
        const a = numero(boa.valores[k]), b = numero(m.valores[k]); if (a == null && b == null) continue;
        if (a == null || b == null) { campos.push({ k, rot, un, boa: a, medida: b, desvio: null, fora: false }); continue; }
        const inf = a === Infinity || b === Infinity, dif = inf ? (a === b ? 0 : Infinity) : Math.abs(b - a);
        const desvio = inf ? (a === b ? 0 : Infinity) : dif / Math.max(Math.abs(a), piso[k]) * 100 * (b < a ? -1 : 1);
        campos.push({ k, rot, un, boa: a, medida: b, desvio, fora: Math.abs(desvio) > tol && dif > piso[k] });
    }
    const com = campos.filter(c => c.desvio != null), pior = com.reduce((s, c) => Math.max(s, Math.abs(c.desvio)), 0);
    return { boa, campos, pior, situacao: com.length ? (com.some(c => c.fora) ? 'diferente' : 'igual') : m.imagem && boa.imagem ? 'imagem' : 'sem-valor' };
}

const nomeNo = (placa, id) => { const n = placa.nos.find(x => x.id === id); return n ? n.nome : '?'; };
const textoRef = (placa, ref) => ((ref && ref.no ? nomeNo(placa, ref.no) : '') + (ref && ref.texto ? (ref.no ? ' — ' : '') + ref.texto : '') || (ref && ref.x != null ? 'ponto marcado na foto' : 'não informada')) + (ref && !ref.no && numero(ref.vcc) != null ? ` (${formatar(numero(ref.vcc), 'V')} CC)` : '');
/** Terminais de um nó: [{c, t}] */
const terminaisDo = (placa, id) => placa.componentes.flatMap(c => c.terminais.filter(t => t.no === id).map(t => ({ c, t })));
const textoTerminais = (placa, id) => terminaisDo(placa, id).map(({ c, t }) => `${c.ref}.${t.nome}`).join(', ');

/** Passa o resultado da visão para a placa, com ids. Mantém nome/tipo/medições dos nós que continuam no mesmo lugar. */
function aplicarDeteccao(placa, r) {
    const ex = placa.nos.length && placa.largura ? placa.largura : r.largura, k = r.largura / ex, medidos = new Set([...placa.medicoes.map(m => m.no), ...placa.medicoes.map(m => m.ref.no), ...nosComDC(placa).map(n => n.id)].filter(Boolean));
    const antigos = placa.nos.map(n => ({ n, pts: pontosDoNo(placa, n).map(p => ({ x: p.x * k, y: p.y * k, lado: p.lado })) }));
    const compAnt = placa.componentes;
    const pontosNovos = r.nos.map((n, i) => [...r.componentes.flatMap(c => c.terminais.filter(t => t.no === i)), ...n.pontos]);
    const usados = new Set(), nomes = new Set();
    const nos = r.nos.map((n, i) => {
        let melhor = null, mv = 0;
        for (const a of antigos) { if (usados.has(a.n.id)) continue; const v = a.pts.filter(p => pontosNovos[i].some(q => q.lado === p.lado && Math.hypot(p.x - q.x, p.y - q.y) < r.largura * 0.012)).length; if (v > mv) { mv = v; melhor = a.n; } }
        if (melhor) { usados.add(melhor.id); return Object.assign({}, melhor, { pontos: n.pontos }); }
        return { id: uid('n'), nome: n.nome, tipo: n.tipo, pontos: n.pontos, nota: '', vcc: '', vccTol: '' };
    });
    // nó com medição que sumiu na nova leitura continua, para não perder o banco
    antigos.forEach(a => { if (!usados.has(a.n.id) && medidos.has(a.n.id)) nos.push(Object.assign({}, a.n, { pontos: a.pts.slice(0, 1) })); });
    nos.forEach(n => { let s = n.nome, j = 1; while (nomes.has(s)) s = /^N\d+$/.test(n.nome) ? 'N' + (nos.length + j++) : n.nome + '_' + (++j); n.nome = s; nomes.add(s); });
    const refs = new Set(), comps = r.componentes.map(c => {
        const cx = c.x + c.w / 2, cy = c.y + c.h / 2, v = compAnt.find(a => a.tipo === c.tipo && a.lado === c.lado && Math.hypot((a.x + a.w / 2) * k - cx, (a.y + a.h / 2) * k - cy) < r.largura * 0.012 && a.terminais.length === c.terminais.length);
        return { id: v ? v.id : uid('k'), ref: v ? v.ref : c.ref, tipo: c.tipo, valor: v ? v.valor : '', lado: c.lado, x: c.x, y: c.y, w: c.w, h: c.h, confianca: c.confianca, conferido: false, fp: c.fp ? Object.assign({}, c.fp) : null, fpIncerto: !!c.fpIncerto, curso: v ? v.curso : undefined, terminais: c.terminais.map(t => ({ nome: t.nome, x: t.x, y: t.y, lado: t.lado, no: nos[t.no].id })) };
    });
    comps.forEach(c => { let s = c.ref, j = 1; while (refs.has(s)) s = c.tipo + (comps.length + j++); c.ref = s; refs.add(s); });
    const idn = new Set(nos.map(n => n.id)); placa.fontes = (placa.fontes || []).map(f => Object.assign(f, { pos: idn.has(f.pos) ? f.pos : '', neg: idn.has(f.neg) ? f.neg : '' })); if (!idn.has(placa.saida)) placa.saida = '';
    placa.vias = (r.vias || []).map(b => ({ x: b.x, y: b.y }));
    placa.porBaixo = (r.porBaixo || []).map(b => ({ x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2, lado: b.lado }));
    Object.assign(placa, { nos, componentes: comps, largura: r.largura, altura: r.altura });
}
/** Onde encostar a ponta de prova: terminais de componentes e ilhas soltas. */
function pontosDoNo(placa, n) { return [...terminaisDo(placa, n.id).map(({ c, t }) => ({ x: t.x, y: t.y, lado: t.lado, rotulo: `${c.ref}.${t.nome}` })), ...(n.pontos || []).map(p => Object.assign({ rotulo: 'ilha' }, p))]; }

/** Jumper, fio ou resistor de 0 Ω: os dois lados são o mesmo nó. */
const ehJumper = c => c.terminais.length >= 2 && (c.tipo === 'W' || (c.tipo === 'R' && /^0+([.,]0+)?(r|ohms?|Ω)?$/i.test(String(c.valor || '').replace(/\s+/g, ''))));
function unirJumpers(placa, casos = []) { let n = 0; placa.componentes.filter(ehJumper).forEach(c => { for (const t of c.terminais.slice(1)) if (t.no !== c.terminais[0].no) { unirNos(placa, casos, c.terminais[0].no, t.no); n++; } }); return n; }
/** Junta dois nós (o segundo some); medições e referências acompanham. */
function unirNos(placa, casos, fica, sai) {
    if (fica === sai) return; const a = placa.nos.find(n => n.id === fica), b = placa.nos.find(n => n.id === sai); if (!a || !b) return;
    placa.componentes.forEach(c => c.terminais.forEach(t => { if (t.no === sai) t.no = fica; }));
    a.pontos = [...(a.pontos || []), ...(b.pontos || [])]; if (numero(a.vcc) == null && numero(b.vcc) != null) { a.vcc = b.vcc; a.vccTol = b.vccTol; }
    if (a.tipo === 'sinal' && b.tipo !== 'sinal') { a.tipo = b.tipo; if (/^N\d+$/.test(a.nome)) a.nome = b.nome; }
    const troca = m => { if (m.no === sai) m.no = fica; if (m.ref && m.ref.no === sai) m.ref.no = fica; };
    (placa.fontes || []).forEach(f => { if (f.pos === sai) f.pos = fica; if (f.neg === sai) f.neg = fica; }); if (placa.saida === sai) placa.saida = fica;
    placa.medicoes.forEach(troca); casos.forEach(c => { c.medicoes.forEach(troca); if (c.pedido) c.pedido.medicoes.forEach(troca); });
    placa.nos = placa.nos.filter(n => n.id !== sai);
}
/** Remove nós sem terminal, sem ilha e sem medição. */
function limparNos(placa) { const m = new Set([...placa.medicoes.flatMap(x => [x.no, x.ref.no]), ...(placa.fontes || []).flatMap(f => [f.pos, f.neg])]), t = new Set(placa.componentes.flatMap(c => c.terminais.map(x => x.no))); placa.nos = placa.nos.filter(n => t.has(n.id) || m.has(n.id) || (n.pontos || []).length); }
function nomeLivre(placa, prefixo) { let i = 1; const u = new Set([...placa.nos.map(n => n.nome), ...placa.componentes.map(c => c.ref)]); while (u.has(prefixo + i)) i++; return prefixo + i; }

/** Garante os campos de arquivos importados e descarta o que não é do formato. */
function normalizarPlaca(o) {
    const s = v => (typeof v === 'string' ? v : v == null ? '' : String(v)), num = v => (isFinite(+v) ? +v : 0), arr = v => (Array.isArray(v) ? v : []), id = v => s(v).replace(/[^\w-]/g, '');
    const p = novaPlaca(); if (!o || o.formato !== 'placas-placa' || !id(o.id)) throw new Error('Registro de placa inválido no arquivo.');
    p.id = id(o.id); for (const k of ['nome', 'modelo', 'revisao', 'funcao', 'alimentacao', 'cuidados', 'criadoEm', 'atualizadoEm']) p[k] = s(o[k]) || p[k];
    p.viradaPor = o.viradaPor === 'cima' ? 'cima' : 'lado'; p.larguraMm = num(o.larguraMm) || 60; p.largura = num(o.largura); p.altura = num(o.altura); p.sensibilidade = num(o.sensibilidade); p.sensibilidadeVerso = num(o.sensibilidadeVerso); p.trilhaEscura = !!o.trilhaEscura; if (o.exemplo) p.exemplo = true;
    for (const l of ['frente', 'verso']) { const f = o.fotos && o.fotos[l]; if (f && f.img) p.fotos[l] = { img: id(f.img), reta: id(f.reta), w: num(f.w), h: num(f.h), auto: !!f.auto, cantos: arr(f.cantos).slice(0, 4).map(c => [num(c && c[0]), num(c && c[1])]) }; }
    p.esquematicos = arr(o.esquematicos).map(e => ({ img: id(e.img), nome: s(e.nome) }));
    const lado = v => (v === 'verso' ? 'verso' : 'frente');
    p.nos = arr(o.nos).map(n => ({ id: id(n.id), nome: s(n.nome), tipo: TIPOS_NO[n.tipo] ? n.tipo : 'sinal', nota: s(n.nota), vcc: s(n.vcc), vccTol: s(n.vccTol), pontos: arr(n.pontos).map(q => ({ x: num(q.x), y: num(q.y), lado: lado(q.lado) })) })).filter(n => n.id);
    const ids = new Set(p.nos.map(n => n.id));
    p.componentes = arr(o.componentes).map(c => ({ id: id(c.id) || uid('k'), ref: s(c.ref), tipo: TIPOS_COMP[c.tipo] ? c.tipo : 'X', valor: s(c.valor), lado: lado(c.lado), x: num(c.x), y: num(c.y), w: num(c.w), h: num(c.h), confianca: num(c.confianca), conferido: !!c.conferido, fpIncerto: !!c.fpIncerto, curso: c.curso == null || !isFinite(+c.curso) ? undefined : +c.curso, fp: c.fp && typeof c.fp === 'object' && s(c.fp.nome) ? { nome: s(c.fp.nome), x: num(c.fp.x), y: num(c.fp.y), giro: num(c.fp.giro) & 3, k: num(c.fp.k) || 1, espelho: !!c.fp.espelho } : null,
        terminais: arr(c.terminais).filter(t => ids.has(id(t.no))).map(t => Object.assign({ nome: s(t.nome), x: num(t.x), y: num(t.y), lado: lado(t.lado), no: id(t.no) }, t.func ? { func: s(t.func) } : {})) }));
    p.vias = arr(o.vias).map(b => ({ x: num(b.x), y: num(b.y) }));
    p.porBaixo = arr(o.porBaixo).map(b => ({ x1: num(b.x1), y1: num(b.y1), x2: num(b.x2), y2: num(b.y2), lado: lado(b.lado) }));
    const noOk = v => (ids.has(id(v)) ? id(v) : ''); p.saida = noOk(o.saida);
    p.fontes = arr(o.fontes).filter(f => f && /^(dc|sinal|carga)$/.test(f.tipo)).map(f => novaFonte(f.tipo, { id: id(f.id) || uid('f'), pos: noOk(f.pos), neg: noOk(f.neg), v: s(f.v), rs: s(f.rs), amp: s(f.amp), freq: s(f.freq), offset: s(f.offset), forma: /^(seno|quadrada|triangular)$/.test(f.forma) ? f.forma : 'seno' }));
    if (o.sim && o.sim.nos && typeof o.sim.nos === 'object') { const nn = v => (v == null || !isFinite(+v) ? null : +v); p.sim = { em: s(o.sim.em), regime: !!o.sim.regime, saida: noOk(o.sim.saida), saidaEscolhida: !!o.sim.saidaEscolhida, entrada: noOk(o.sim.entrada), faltam: arr(o.sim.faltam).map(s), nos: {} }; for (const [k, x] of Object.entries(o.sim.nos)) if (noOk(k) && x) p.sim.nos[k] = { vpp: nn(x.vpp), vmed: nn(x.vmed), freq: nn(x.freq), ganho: nn(x.ganho), thd: nn(x.thd) }; }
    p.medicoes = arr(o.medicoes).map(m => normalizarMedicao(m, ids)).filter(Boolean);
    return p;
}
function normalizarMedicao(m, ids) {
    const s = v => (v == null ? '' : String(v)), id = v => s(v).replace(/[^\w-]/g, ''); if (!m || !ids.has(id(m.no)) || !TIPOS_MED[m.tipo]) return null;
    const r = m.ref || {}, v = {}; TIPOS_MED[m.tipo].campos.forEach(([k]) => { if (m.valores && m.valores[k] != null) v[k] = s(m.valores[k]); });
    return novaMedicao(id(m.no), { id: id(m.id) || uid('m'), tipo: m.tipo, boaId: id(m.boaId), ref: { no: ids.has(id(r.no)) ? id(r.no) : '', texto: s(r.texto), vcc: s(r.vcc), x: r.x == null || !isFinite(+r.x) ? null : +r.x, y: r.y == null || !isFinite(+r.y) ? null : +r.y, lado: r.lado === 'verso' ? 'verso' : r.lado ? 'frente' : '' }, condicao: s(m.condicao), valores: v, tolerancia: numero(m.tolerancia) != null ? numero(m.tolerancia) : 10, escala: s(m.escala), imagem: id(m.imagem), nota: s(m.nota), motivo: s(m.motivo), pedido: id(m.pedido) });
}
function normalizarCaso(o, placa) {
    const s = v => (v == null ? '' : String(v)), id = v => s(v).replace(/[^\w-]/g, ''); if (!o || o.formato !== 'placas-caso' || !id(o.id) || id(o.placaId) !== placa.id) throw new Error('Registro de caso inválido no arquivo.');
    const c = novoCaso(placa.id), ids = new Set(placa.nos.map(n => n.id)); c.id = id(o.id);
    for (const k of ['identificacao', 'sintoma', 'historico', 'causaReal', 'reparo', 'criadoEm', 'atualizadoEm']) c[k] = s(o[k]) || c[k];
    c.situacao = o.situacao === 'resolvido' ? 'resolvido' : 'aberto';
    c.medicoes = (Array.isArray(o.medicoes) ? o.medicoes : []).map(m => normalizarMedicao(m, ids)).filter(Boolean);
    const IA = typeof lerPedido === 'function' ? { lerPedido, lerDiagnostico } : require('./ia.js');
    try { if (o.pedido) c.pedido = IA.lerPedido(placa, o.pedido); } catch (e) { c.pedido = null; }
    try { if (o.diagnostico) c.diagnostico = IA.lerDiagnostico(placa, o.diagnostico); } catch (e) { c.diagnostico = null; }
    return c;
}
const imagensDaPlaca = p => [...Object.values(p.fotos).flatMap(f => [f.img, f.reta]), ...p.esquematicos.map(e => e.img), ...p.medicoes.map(m => m.imagem)].filter(Boolean);
const imagensDoCaso = c => c.medicoes.map(m => m.imagem).filter(Boolean);

// ---------------------------------------------------------------- banco no navegador
const Banco = {
    db: null,
    async abrir() {
        if (this.db) return this.db;
        this.db = await new Promise((ok, erro) => { const r = indexedDB.open('identificacao-problemas-placas', 1); r.onupgradeneeded = () => { ['placas', 'casos'].forEach(n => r.result.createObjectStore(n, { keyPath: 'id' })); r.result.createObjectStore('imagens'); }; r.onsuccess = () => ok(r.result); r.onerror = () => erro(new Error('O navegador não liberou o banco local (janela anônima ou armazenamento bloqueado).')); });
        return this.db;
    },
    async op(loja, modo, f) { const db = await this.abrir(); return new Promise((ok, erro) => { const t = db.transaction(loja, modo), r = f(t.objectStore(loja)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => erro(new Error(/quota/i.test(String(t.error)) ? 'Sem espaço no navegador: exporte o banco e apague placas antigas.' : 'Falha no banco local: ' + (t.error && t.error.message))); }); },
    todos(loja) { return this.op(loja, 'readonly', s => s.getAll()); },
    ler(loja, id) { return this.op(loja, 'readonly', s => s.get(id)); },
    gravar(loja, o) { return this.op(loja, 'readwrite', s => s.put(o)); },
    apagar(loja, id) { return this.op(loja, 'readwrite', s => s.delete(id)); },
    async guardarImagem(blob, id = uid('i')) { await this.op('imagens', 'readwrite', s => s.put(blob, id)); return id; },
    imagem(id) { return id ? this.op('imagens', 'readonly', s => s.get(id)) : Promise.resolve(null); },
    chavesImagens() { return this.op('imagens', 'readonly', s => s.getAllKeys()); }
};

if (typeof module !== 'undefined') module.exports = { ehJumper, unirJumpers, novaFonte, uid, referenciaDC, nosComDC, dcDoNo, novaPlaca, novoCaso, novaMedicao, numero, formatar, comparar, medicaoBoa, aplicarDeteccao, unirNos, limparNos, nomeLivre, normalizarPlaca, normalizarCaso, pontosDoNo, terminaisDo, textoTerminais, textoRef, nomeNo, imagensDaPlaca, TIPOS_MED, TIPOS_NO, TIPOS_COMP };
