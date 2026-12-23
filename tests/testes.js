/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 * Testes sem navegador: node tests/testes.js
 */
'use strict';
const assert = require('assert'), { VISAO: V } = require('../js/visao.js'), { PLACA_EXEMPLO: P } = require('../js/placa-exemplo.js'), D = require('../js/dados.js'), IA = require('../js/ia.js');
let ok = 0, ruim = 0; const teste = (n, f) => { try { f(); ok++; console.log('ok   ' + n); } catch (e) { ruim++; console.log('ERRO ' + n + '\n     ' + e.message); } };

function ver(cor, comVerso = true, modo = 'lado') {
    const tinge = t => { if (cor) for (let i = 0; i < t.data.length; i += 4) { const [r, g, b] = t.data.slice(i, i + 3); if ((r === 14 && g === 74) || (r === 38 && g === 122)) { const claro = r === 38; [t.data[i], t.data[i + 1], t.data[i + 2]] = claro ? cor[1] : cor[0]; } } return t; };
    const f = P.fotografar(V, tinge(P.frente()), 3), v = P.fotografar(V, V.espelhar(tinge(P.verso()), modo), 4), a = V.cantosAuto(f.img), b = V.cantosAuto(v.img), { W, H } = V.tamanho(a.cantos, 60);
    const F = V.retificar(f.img, a.cantos, W, H), B = V.espelhar(V.retificar(v.img, b.cantos, W, H), modo);
    return { f, a, r: V.detectar(F, comVerso ? B : null, { pxmm: W / 60 }), W, H };
}
function conferir({ r, W, H }) {
    const no = {}, inv = {};
    for (const [ref, nome, x, y, n] of P.T) {
        let achou = null; for (const c of r.componentes) for (const t of c.terminais) if (Math.hypot(t.x - x * W / P.W, t.y - y * H / P.H) < 18 * W / P.W) achou = { c, t };
        assert(achou, `terminal ${ref}.${nome} não encontrado`); if (n in no) assert.strictEqual(achou.t.no, no[n], `${ref}.${nome} deveria estar no nó ${n}`); no[n] = achou.t.no;
        assert(!(achou.t.no in inv) || inv[achou.t.no] === n, `nós ${n} e ${inv[achou.t.no]} em curto na leitura`); inv[achou.t.no] = n;
        if (/^[RCD]/.test(ref)) assert.strictEqual(achou.c.tipo, ref[0], `${ref} lido como ${achou.c.tipo}`); if (/^D[1-4]/.test(ref)) assert.strictEqual(achou.t.nome, nome, `polaridade do ${ref}`);
    }
    assert.strictEqual(r.componentes.length, 12, 'componentes: ' + r.componentes.length);
}
const verde = ver();
teste('cantos da placa a menos de 4 px do gabarito', () => verde.a.cantos.forEach((c, i) => assert(Math.hypot(c[0] - verde.f.cantos[i][0], c[1] - verde.f.cantos[i][1]) < 4)));
teste('placa verde: 12 componentes, tipos, polaridade e 7 nós iguais ao gabarito', () => conferir(verde));
teste('placa verde: o terra é reconhecido', () => assert.strictEqual(verde.r.nos[0].nome, 'GND'));
teste('placa azul: mesma leitura', () => conferir(ver([[12, 36, 96], [34, 78, 160]])));
teste('placa vermelha: mesma leitura', () => conferir(ver([[96, 14, 20], [160, 40, 44]])));
teste('verso virado de baixo para cima', () => conferir(ver(null, true, 'cima')));
teste('sem a foto do verso o terra não é inventado', () => { const { r } = ver(null, false); assert(r.componentes.length >= 12); assert.notStrictEqual(r.nos[0].nome, 'GND'); });
teste('sem placa separada do fundo, avisa', () => assert.strictEqual(V.cantosAuto({ w: 200, h: 150, data: new Uint8ClampedArray(120000).fill(120) }).achou, false));

teste('números com vírgula, prefixo e OL', () => { assert.deepStrictEqual(['4,7k', '4k7', '3.3', '1.234,5', '10 mV', '120 Hz', 'OL', '', 'abc'].map(D.numero), [4700, 4700, 3.3, 1234.5, 0.01, 120, Infinity, null, null]); });
function placa() { const p = D.novaPlaca(); D.aplicarDeteccao(p, JSON.parse(JSON.stringify(verde.r))); p.nome = 'Teste'; return p; }
const med = (p, no, tipo, ref, valores, x) => D.novaMedicao(p.nos.find(n => n.nome === no).id, Object.assign({ tipo, valores, ref: { no: ref ? p.nos.find(n => n.nome === ref).id : '', texto: '', x: null, y: null, lado: '' } }, x));
teste('comparação: tolerância, frequência, OL e zero', () => {
    const p = placa(); p.medicoes = [med(p, 'N1', 'osc', 'GND', { vpp: '2,2', freq: '120' }), med(p, 'N4', 'diodo', 'N1', { v: '0,56' }), med(p, 'N2', 'tensao', 'GND', { v: '0' })]; const s = m => D.comparar(p, m);
    assert.strictEqual(s(med(p, 'N1', 'osc', 'GND', { vpp: '2,3', freq: '120' })).situacao, 'igual'); assert.strictEqual(s(med(p, 'N1', 'osc', 'GND', { vpp: '2,2', freq: '60' })).situacao, 'diferente');
    assert.strictEqual(s(med(p, 'N4', 'diodo', 'N1', { v: 'OL' })).situacao, 'diferente'); assert.strictEqual(s(med(p, 'N2', 'tensao', 'GND', { v: '20m' })).situacao, 'igual');
    assert.strictEqual(s(med(p, 'N1', 'osc', 'N2', { vpp: '2' })).situacao, 'sem-referencia', 'referência diferente não pode ser comparada');
});
teste('tensão contínua de referência: nó, ponta fora do GND e prioridade da medição boa', () => {
    const p = placa(), n = x => p.nos.find(k => k.nome === x); n('N1').vcc = '12'; n('N2').vcc = '5,0'; const s = m => D.comparar(p, m);
    assert.strictEqual(s(med(p, 'N2', 'tensao', 'GND', { v: '4,9' })).situacao, 'igual'); assert.strictEqual(s(med(p, 'N2', 'tensao', 'GND', { v: '3,8' })).situacao, 'diferente'); assert.strictEqual(s(med(p, 'N2', 'osc', 'GND', { vmed: '5' })).situacao, 'igual');
    assert.strictEqual(s(med(p, 'N1', 'tensao', 'N2', { v: '7' })).situacao, 'igual', '12 V medidos contra 5 V dão 7 V'); const f = med(p, 'N1', 'tensao', '', { v: '9,5' }); f.ref.vcc = '2,5'; assert.strictEqual(s(f).situacao, 'igual');
    assert.strictEqual(s(med(p, 'N3', 'tensao', 'GND', { v: '1' })).situacao, 'sem-referencia'); assert.strictEqual(s(med(p, 'N2', 'diodo', 'GND', { v: '5' })).situacao, 'sem-referencia');
    assert.strictEqual(IA.pedidoBasico(p).medicoes.length, 2); assert.strictEqual(D.normalizarPlaca(JSON.parse(JSON.stringify(p))).nos.find(k => k.nome === 'N2').vcc, '5,0');
    { const q = JSON.parse(JSON.stringify(p)), k = q.nos.find(x => x.nome === 'N2'), o = q.nos.find(x => x.nome === 'N3'), t = D.terminaisDo(q, k.id).length + D.terminaisDo(q, o.id).length; D.unirNos(q, [], o.id, k.id); assert.strictEqual(o.vcc, '5,0'); assert.strictEqual(D.terminaisDo(q, o.id).length, t, 'todos os terminais seguem o nó'); }
    p.medicoes = [med(p, 'N2', 'tensao', 'GND', { v: '3,3' })]; assert.strictEqual(s(med(p, 'N2', 'tensao', 'GND', { v: '3,3' })).situacao, 'igual');
});
teste('reconhecer de novo mantém nomes e medições dos nós', () => { const p = placa(), n = p.nos.find(x => x.nome === 'N1'); n.nome = 'VRET'; p.medicoes = [med(p, 'VRET', 'tensao', 'GND', { v: '10' })]; D.aplicarDeteccao(p, JSON.parse(JSON.stringify(verde.r))); assert.strictEqual(p.nos.find(x => x.id === p.medicoes[0].no).nome, 'VRET'); assert.strictEqual(new Set(p.nos.map(x => x.nome)).size, p.nos.length); });
teste('unir nós leva as medições e as referências', () => { const p = placa(), a = p.nos[1].id, b = p.nos[2].id; p.medicoes = [D.novaMedicao(b), D.novaMedicao(a, { ref: { no: b } })]; const c = D.novoCaso(p.id); c.medicoes = [D.novaMedicao(b)]; D.unirNos(p, [c], a, b); assert(p.medicoes[0].no === a && p.medicoes[1].ref.no === a && c.medicoes[0].no === a && !p.nos.some(n => n.id === b)); });
teste('pedidos à IA citam nós, medições e formato', () => { const p = placa(); p.medicoes = [med(p, 'N1', 'tensao', 'GND', { v: '10' })]; const c = D.novoCaso(p.id); c.sintoma = 'não liga'; c.medicoes = [med(p, 'N1', 'tensao', 'GND', { v: '2' })]; const a = IA.promptPedido(p, c), b = IA.promptDiagnostico(p, c); assert(/não liga/.test(a) && /placas-pedido/.test(a) && /B1 \| N1/.test(a)); assert(/-80 %/.test(b) && /FORA/.test(b) && /T1 \| B1/.test(b)); assert(!/undefined|NaN|\[object/.test(a + b + IA.promptNos(p))); });
teste('resposta da IA: texto em volta, vírgula sobrando, nó desconhecido', () => { const p = placa(), q = IA.lerPedido(p, 'Claro! {veja}\n```json\n{"formato":"placas-pedido","hipoteses":[{"causa":"x"}],"medicoes":[{"ordem":2,"no":"ZZZ","tipo":"osc"},{"ordem":1,"no":"nó n1","tipo":"osciloscópio","referencia":"terra"},]}\n```'); assert.strictEqual(q.medicoes[0].no, p.nos.find(n => n.nome === 'N1').id); assert.strictEqual(q.medicoes[0].tipo, 'osc'); assert.strictEqual(q.medicoes[0].ref.no, p.nos[0].id); assert.strictEqual(q.medicoes[1].no, ''); assert.throws(() => IA.lerPedido(p, 'não sei')); });
teste('diagnóstico: probabilidade 0,9 vira 90 % e ordena', () => { const d = IA.lerDiagnostico(placa(), '{"formato":"placas-diagnostico","resumo":"r","confianca":0.9,"suspeitos":[{"componente":"a","probabilidade":"10%"},{"componente":"b","probabilidade":80}]}'); assert.strictEqual(d.confianca, 90); assert.strictEqual(d.suspeitos[0].componente, 'b'); });
teste('conferência da IA renomeia o nó sem perder a medição', () => { const p = placa(); p.medicoes = [med(p, 'N1', 'tensao', 'GND', { v: '10' })]; const o = { formato: 'placas-nos', componentes: p.componentes.map(c => ({ id: c.id, ref: c.ref, tipo: c.tipo, valor: '1', lado: c.lado, terminais: c.terminais.map(t => ({ nome: t.nome, x: t.x / p.largura * 1000, y: t.y / p.altura * 1000, lado: t.lado, no: D.nomeNo(p, t.no).replace(/^N1$/, 'VRET') })) })), nos: [{ nome: 'VRET', tipo: 'alimentacao' }] }; let i = 0; IA.aplicarNos(p, JSON.stringify(o), x => x + (i++)); assert.strictEqual(D.nomeNo(p, p.medicoes[0].no), 'VRET'); assert.strictEqual(p.componentes.length, 12); });
teste('arquivo importado: volta igual e recusa lixo', () => { const p = placa(); p.medicoes = [med(p, 'N1', 'osc', 'GND', { vpp: '2' })]; const q = D.normalizarPlaca(JSON.parse(JSON.stringify(p))); assert.deepStrictEqual(q.nos, p.nos); assert.deepStrictEqual(q.medicoes[0].valores, p.medicoes[0].valores); assert.throws(() => D.normalizarPlaca({ formato: 'x' })); const mal = JSON.parse(JSON.stringify(p)); mal.fotos = { frente: { img: '"><script>', reta: 'a' } }; assert(!/[<>"]/.test(D.normalizarPlaca(mal).fotos.frente.img)); });
console.log(`\n${ok} de ${ok + ruim} testes passaram`); process.exit(ruim ? 1 : 0);
