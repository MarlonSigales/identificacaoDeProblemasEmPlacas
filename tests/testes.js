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

// ---------------- pré de guitarra: trilha por baixo do R5, SOT-23, simulação
function verG(exF, exV) { const G = P.guitarra, f = P.fotografar(V, P.frenteDe(G, exF), 1), v = P.fotografar(V, V.espelhar(P.versoDe(G, exV), 'lado'), 2), a = V.cantosAuto(f.img), b = V.cantosAuto(v.img), { W, H } = V.tamanho(a.cantos, 60); return { W, H, r: V.detectar(V.retificar(f.img, a.cantos, W, H), V.espelhar(V.retificar(v.img, b.cantos, W, H), 'lado'), { pxmm: W / 60 }) }; }
const noEm = ({ r, W, H }, x, y) => { const d = q => Math.hypot(q.x - x * W / P.W, q.y - y * H / P.H) < 18 * W / P.W, i = r.nos.findIndex((n, k) => n.pontos.some(d) || r.componentes.some(c => c.terminais.some(t => t.no === k && d(t)))); assert(i >= 0, `nada em ${x},${y}`); return i; };
const gui = verG();
teste('guitarra: 11 componentes e todos os nós iguais ao gabarito, SOT-23 numerado', () => { const no = {}, inv = {}; for (const [ref, nome, x, y, n] of P.guitarra.T) { const i = noEm(gui, x, y); if (n in no) assert.strictEqual(i, no[n], `${ref}.${nome}`); no[n] = i; assert(!(i in inv) || inv[i] === n, `${n} e ${inv[i]} em curto`); inv[i] = n; } assert.strictEqual(gui.r.componentes.length, 11); const q = gui.r.componentes.find(c => c.tipo === 'Q'); assert.strictEqual(q.fp.nome, 'SOT-23'); const pino = k => q.terminais.find(t => t.nome === k).no; assert(pino('1') === no.BASE && pino('2') === no.EMISSOR && pino('3') === no.COLETOR); });
teste('trilha que passa por baixo do componente, na mesma linha, é o mesmo nó', () => { assert.strictEqual(noEm(gui, 865, 640), noEm(gui, 80, 140)); assert.strictEqual(gui.r.porBaixo.length, 1); });
teste('por baixo, mas cruzando uma ilha: não liga', () => { const g = verG({}, { furos: [[865, 325, 'x']] }); assert.notStrictEqual(noEm(g, 865, 640), noEm(g, 80, 140)); });
teste('por baixo, mas fora da mesma linha: não liga', () => { const g = verG({ semTrilhas: [3], trilhas: [[[80, 140], [848, 140], [848, 325]], [[882, 325], [882, 600], [865, 640]]] }); assert.notStrictEqual(noEm(g, 865, 640), noEm(g, 80, 140)); });
teste('trilha contínua cortada por um risco de serigrafia: mesmo nó', () => { const g = verG({ riscos: [[[110, 370], [110, 430], 2], [[1090, 300], [1100, 350], 2]] }); assert.strictEqual(noEm(g, 80, 400), noEm(g, 200, 400)); assert.strictEqual(noEm(g, 1120, 325), noEm(g, 910, 325)); });

function verVia(coberta, dx = 0) { // duas ilhas ligadas: metade da trilha na frente, metade no verso
    const lado = (l, v) => { const t = P.tela(P.W, P.H, P.COR.mascara); l.forEach(([a, b]) => t.linha(a, b, 8, P.COR.cobre)); for (const [x, y] of [[200, 200], [1000, 600], [200, 600]]) { t.circ(x, y, 32, P.COR.solda); t.circ(x, y, 13, P.COR.furo); } t.circ(v, 200, 14, P.COR.cobre); if (coberta === 'furo') t.circ(v, 200, 5, P.COR.mascara); return t; };
    const f = P.fotografar(V, lado([[[200, 200], [600, 200]]], 600), 1), v = P.fotografar(V, V.espelhar(lado([[[600 + dx, 200], [600 + dx, 600]], [[600 + dx, 600], [1000, 600]]], 600 + dx), 'lado'), 2), a = V.cantosAuto(f.img), b = V.cantosAuto(v.img), { W, H } = V.tamanho(a.cantos, 60);
    return { W, H, r: V.detectar(V.retificar(f.img, a.cantos, W, H), V.espelhar(V.retificar(v.img, b.cantos, W, H), 'lado'), { pxmm: W / 60 }) };
}
teste('troca de camada em via coberta: mesma trilha', () => { for (const k of ['furo', 'lisa']) { const g = verVia(k); assert.strictEqual(noEm(g, 200, 200), noEm(g, 1000, 600), k); assert.notStrictEqual(noEm(g, 200, 600), noEm(g, 200, 200)); } });
teste('pontas em lugares diferentes nos dois lados: não liga', () => { const g = verVia('lisa', 40); assert.notStrictEqual(noEm(g, 200, 200), noEm(g, 1000, 600)); });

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
// ---------------- simulação contra valores calculados
const Sm = require('../js/simulacao.js'), Pc = require('../js/pecas.js');
/** "R1 10k A B; Q1 BC547@TO-92 C B E; V 9 VCC GND; S 0,1 1000 IN GND" */
function circ(txt) { const p = D.novaPlaca(), n = {}, no = k => { if (!n[k]) { n[k] = D.uid('n'); p.nos.push({ id: n[k], nome: k, tipo: k === 'GND' ? 'terra' : 'sinal', pontos: [] }); } return n[k]; };
    txt.split(';').map(s => s.trim().split(/\s+/)).forEach(([r, v, ...x]) => { if (r === 'V') p.fontes.push(D.novaFonte('dc', { v, pos: no(x[0]), neg: no(x[1]) })); else if (r === 'S') p.fontes.push(D.novaFonte('sinal', { amp: v, freq: x[0], rs: '1', pos: no(x[1]), neg: no(x[2]) })); else { const [val, enc] = v.split('@'); p.componentes.push({ id: D.uid('k'), ref: r, tipo: r[0], valor: val, fp: enc ? { nome: enc } : null, terminais: x.map((k, i) => ({ nome: r[0] === 'D' ? 'AK'[i] : String(i + 1), no: no(k) })) }); } }); p._n = n; return p; }
const prox = (a, b, t, m) => assert(Math.abs(a - b) <= t, `${m || ''} ${a} deveria ser ${b} ± ${t}`);
module.exports = { circ, Sm };
const CASOS = {
    amp: 'U1 TL072@SOIC-8 OUT FB IN GND VCC2 VCC2 X VCC; R1 10k FB REF; R2 100k OUT FB; R3 10k VCC REF; R4 10k REF GND; C1 100u REF GND; C2 1u ENT IN; R5 1M IN REF; V 9 VCC GND; S 0,05 1000 ENT GND',
    reg: 'U1 7805@TO-220 VIN GND VO; R1 100 VO GND; C1 10u VO GND; V 12 VIN GND', reg33: 'U1 AMS1117-3.3@SOT-223 GND VO VIN VO; R1 100 VO GND; V 5 VIN GND',
    t555: 'U1 NE555@DIP-8 GND TR SAI VCC CT TR DIS VCC; R1 1k VCC DIS; R2 10k DIS TR; C1 100n TR GND; C2 10n CT GND; V 9 VCC GND',
    lm386: 'U1 LM386@DIP-8 G1 GND IN GND O VCC BY G8; C1 220u O SP; R1 8 SP GND; C2 10u BY GND; V 9 VCC GND; S 0,02 1000 IN GND',
    jfet: 'Q1 J201@TO-92 D S G; R1 10k VCC D; R2 1k S GND; R3 1M G GND; C1 100n IN G; V 9 VCC GND; S 0,05 1000 IN GND', mos: 'Q1 2N7000@TO-92 GND G D; R1 1k VCC D; R2 10k VG G; V 12 VCC GND; V 5 VG GND',
    pot: 'R1 100k IN MEIO GND; S 1 1000 IN GND'
};
module.exports.CASOS = CASOS;
teste('pinagens e códigos com sufixo', () => { assert.strictEqual(Pc.acharPeca('TL072CP').nome, 'TL072'); assert.strictEqual(Pc.acharPeca('bc547b').nome, 'BC547'); assert.strictEqual(Pc.acharPeca('LM358N').nome, 'LM358'); assert.strictEqual(Pc.acharPeca('78L05').nome, '78L05'); assert.strictEqual(Pc.acharPeca('XYZ1'), null); assert.strictEqual(Pc.pinosDaPeca(Pc.acharPeca('BC547'), 'TO-92')[1], 'C'); assert.strictEqual(Pc.pinosDaPeca(Pc.acharPeca('BC847'), 'SOT-23')[1], 'B'); assert.strictEqual(Pc.pinosDaPeca(Pc.acharPeca('AMS1117-3.3'), 'SOT-223').aba, 'OUT'); });
teste('valores: código de capacitor, 4k7, 1M, 100 µF/25V', () => { const v = (tipo, valor) => Sm.valorComp({ tipo, valor }); assert.deepStrictEqual([v('C', '104'), v('R', '4k7'), v('R', '1M'), v('R', '4R7'), v('C', '100 nF')].map(x => Number(x.toPrecision(6))), [1e-7, 4700, 1e6, 4.7, 1e-7]); prox(v('C', '100 µF/25V'), 1e-4, 1e-9); prox(v('C', '100uF 25V'), 1e-4, 1e-9); assert.strictEqual(v('R', 'abc'), null); });
teste('jumper e resistor de 0 Ω viram um nó só', () => { const p = circ('R1 0 A B; R2 10k B GND; W1 fio B C'); p.componentes[2].tipo = 'W'; assert.strictEqual(D.unirJumpers(p), 2); assert.strictEqual(p.nos.length, 2); });
const fila = []; const sim = (n, k, f) => fila.push(async () => { try { const p = circ(CASOS[k]), r = await Sm.simularPlaca(p); f(x => r.nos[p._n[x]], r, p); ok++; console.log('ok   ' + n); } catch (e) { ruim++; console.log('ERRO ' + n + '\n     ' + e.message); } });
sim('amp-op inversor/não inversor: ganho 11, repouso em 4,5 V', 'amp', (v, r) => { prox(v('OUT').ganho, 11, 0.2); prox(v('OUT').vmed, 4.5, 0.05); assert(r.regime); assert.strictEqual(r.faltam.length, 0); });
sim('7805: 5 V com 12 V na entrada', 'reg', (v, r, p) => { prox(v('VO').vmed, 5, 0.03); assert.strictEqual(r.saida, p._n.VO); }); sim('AMS1117-3.3: 3,3 V', 'reg33', v => prox(v('VO').vmed, 3.3, 0.03));
sim('555 astável: f = 1,44/((R1+2R2)C) = 686 Hz', 't555', v => { prox(v('SAI').freq, 686, 20); assert(v('SAI').vpp > 6); }); sim('LM386: ganho 20', 'lm386', v => prox(v('SP').ganho, 20, 0.6));
sim('J201 fonte comum: amplifica e inverte', 'jfet', v => { assert(v('D').ganho > 2 && v('D').ganho < 12, 'ganho ' + v('D').ganho); assert(Math.abs(v('D').defasagem) > 160); }); sim('2N7000 com 5 V na porta: dreno perto de 0', 'mos', v => assert(v('D').vmed < 0.2)); sim('potenciômetro no meio: metade', 'pot', v => prox(v('MEIO').ganho, 0.5, 0.01));
(async () => { for (const f of fila) await f(); console.log(`\n${ok} de ${ok + ruim} testes passaram`); process.exit(ruim ? 1 : 0); })();
