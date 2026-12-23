/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * TELA "ALIMENTAÇÃO E SINAL": onde entram a alimentação CC e o sinal, simulação ao vivo, caminho do sinal nó a nó, saída
 * provável e netlist SPICE. Aqui ficam também o footprint dos CIs e transistores e a orientação do pino 1.
 */
'use strict';

// ---------------------------------------------------------------- footprint
function htmlFootprint(p, c) {
    const q = acharPeca(c.valor), n = c.terminais.length, ops = Object.keys(ENCAPS.lista);
    return `<datalist id="pecas">${Object.entries(PECAS).map(([k, v]) => `<option value="${esc(k)}">${esc(v.desc)}</option>`).join('')}</datalist><div class="grade-campos"><label>Footprint<select data-footprint aria-label="Footprint">${c.fp ? '' : '<option value="">Escolha</option>'}${ops.map(o => `<option ${c.fp && c.fp.nome === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label></div>
    <div class="botoes"><button type="button" class="btn btn-secondary btn-sm" data-acao="girar-fp" ${c.fp ? '' : 'disabled'}>${icone('girar')} Girar o pino 1</button></div>
    <p class="nota">${c.fpIncerto || !n ? 'Só o corpo apareceu na foto. Escolha o footprint para criar os pinos. ' : ''}${q ? esc(q.desc) + '. ' : c.valor ? 'Sem modelo para esta peça: ela fica fora da simulação. ' : 'Com o código da peça, o programa preenche a função dos pinos. '}O pino 1 aparece em verde na foto: confira na placa e na folha de dados.</p>`;
}
/** Troca ou gira o footprint. Pinos que caem onde já havia terminal mantêm o nó; os outros são lidos na foto. */
async function aplicarFootprint(p, c, nome, giro) {
    const px = pxmmDe(p), e = ENCAPS.encaixar(nome, c, px), fp = Object.assign({}, e.fp); if (giro != null) { fp.giro = giro & 3; if (c.fp && c.fp.nome === nome) { fp.x = c.fp.x; fp.y = c.fp.y; } }
    const def = ENCAPS.lista[nome], ps = ENCAPS.pinosDe(fp, px), velhos = c.terminais.slice(), novos = ps.map(q => { let m = null, md = Math.max(q.w, q.h) * .75; velhos.forEach(t => { const d = Math.hypot(t.x - q.x, t.y - q.y); if (d < md) { md = d; m = t; } }); if (m) velhos.splice(velhos.indexOf(m), 1); return m ? { nome: q.nome, x: m.x, y: m.y, lado: m.lado, no: m.no } : { nome: q.nome, x: q.x, y: q.y, lado: def.furo && p.fotos.verso ? (c.lado === 'frente' ? 'verso' : 'frente') : c.lado, no: '', q }; }), faltam = novos.filter(t => !t.no);
    if (faltam.length) {
        const con = p.nos.flatMap(n => pontosDoNo(p, n).map(t => ({ x: t.x, y: t.y, lado: t.lado, no: n.id }))), le = async l => (p.fotos[l] ? pixels(await abrirImagem(await Banco.imagem(p.fotos[l].reta))) : null), f = await le('frente'); let v = await le('verso'); if (v) v = VISAO.espelhar(v, p.viradaPor);
        const r = await visao('amostrar', f, v, { pxmm: px, sensibilidade: +p.sensibilidade || 0, sensibilidadeVerso: +p.sensibilidadeVerso || 0, trilhaEscura: p.trilhaEscura }, faltam.map(t => ({ x: t.q.x, y: t.q.y, w: t.q.w, h: t.q.h, lado: t.lado, furo: !!def.furo })), con), grupos = new Map();
        faltam.forEach((t, i) => { const s = r[i]; let no = s.no >= 0 ? con[s.no].no : s.grupo >= 0 ? grupos.get(s.grupo) : ''; if (!no) { const n = { id: uid('n'), nome: nomeLivre(p, 'N'), tipo: 'sinal', nota: '', vcc: '', vccTol: '', pontos: [] }; p.nos.push(n); no = n.id; if (s.grupo >= 0) grupos.set(s.grupo, no); } t.no = no; delete t.q; });
    }
    c.fp = fp; c.fpIncerto = false; c.terminais = novos; c.conferido = true; limparNos(p);
}
/** Só a numeração muda quando a peça gira meia volta. */
function girarNomes(c, px, giro) { const fp = Object.assign({}, c.fp, { giro: giro & 3 }), ps = ENCAPS.pinosDe(fp, px), livres = c.terminais.slice(), par = ps.map(q => { let m = null, md = Infinity; livres.forEach(t => { const d = Math.hypot(t.x - q.x, t.y - q.y); if (d < md) { md = d; m = t; } }); if (!m || md > Math.max(q.w, q.h)) return null; livres.splice(livres.indexOf(m), 1); return [m, q.nome]; }); if (livres.length || par.some(x => !x)) return null; return { fp, terminais: par.map(([t, nome]) => ({ nome, x: t.x, y: t.y, lado: t.lado, no: t.no })) }; }
/** Em peças simétricas, escolhe o lado do pino 1 em que GND cai no terra e V+ na alimentação. */
function orientarPelaPeca(p, c) {
    const q = acharPeca(c.valor); if (!q || !c.fp || c.terminais.some(t => t.func)) return; const nota = x => { const d = pinosDaPeca(q, c.fp.nome); return x.reduce((s, t) => { const f = d[t.nome] || '', n = p.nos.find(k => k.id === t.no) || {}; return s + (/^(GND|V-|VSS)$/.test(f) ? (n.tipo === 'terra' ? 2 : -1) : /^(V\+|VCC|VDD|VS)$/.test(f) ? (n.tipo === 'alimentacao' ? 2 : n.tipo === 'terra' ? -2 : 0) : 0); }, 0); };
    const g = girarNomes(c, pxmmDe(p), c.fp.giro + 2); if (g && nota(g.terminais) > nota(c.terminais)) { c.fp = g.fp; c.terminais = g.terminais; avisar(`Pino 1 de ${c.ref} virado: assim GND e alimentação caem nos nós certos.`); }
}
/** Footprints sugeridos pela IA: só quando batem com o número de pinos. */
function encapsDaIA(p) { p.componentes.forEach(c => { const n = c.encaps && Object.keys(ENCAPS.lista).find(k => k.toUpperCase().replace(/[\s-]/g, '') === c.encaps.toUpperCase().replace(/[\s-]/g, '').replace(/^SO8/, 'SOIC8')); delete c.encaps; if (n && ENCAPS.lista[n].pinos.length === c.terminais.length && (!c.fp || c.fp.nome !== n)) { const e = ENCAPS.encaixar(n, c, pxmmDe(p)); if (e.erro < 1.5) c.fp = e.fp; } }); }

// ---------------------------------------------------------------- tela
const terraDe = p => (p.nos.find(n => n.tipo === 'terra') || {}).id || '';
const opNos = (p, v, vazio) => [['', vazio], ...p.nos.map(n => [n.id, n.nome])];
function paginaSimular() {
    const p = App.p; if (!p) return titulo('simular') + semPlaca; if (!p.nos.length) return titulo('simular') + `<div class="vazio">Faltam os nós da placa.<br><a class="btn btn-primary" href="#nos">Ir para Nós</a></div>`;
    return titulo('simular', 'Marque onde entra a alimentação e onde entra o sinal. O programa simula o circuito lido da placa e mostra como o sinal muda de nó em nó até a saída.') + `
    <div class="duas"><section class="card fixo"><div id="modo"></div><div id="mapa"></div><p class="nota">Vermelho: positivo da alimentação. Preto: negativo. Azul: entrada de sinal.</p></section>
    <section class="card"><div id="fontes"></div></section></div><div id="sim-resultado"></div>`;
}
function htmlFontes(p) {
    const pontos = f => campo(f.tipo === 'dc' ? 'Positivo (+)' : f.tipo === 'carga' ? 'Ponto' : 'Entra em', 'f', 'pos', f.pos, { id: f.id, op: opNos(p, f.pos, 'Escolha o nó') }) + campo(f.tipo === 'dc' ? 'Negativo (−)' : 'Referência', 'f', 'neg', f.neg, { id: f.id, op: opNos(p, f.neg, 'Escolha o nó') });
    const topo = (f, t, ic) => `<div class="med-topo"><b>${icone(ic)} ${t}</b><div class="botoes"><button type="button" class="btn btn-secondary btn-sm" data-acao="marcar-fonte" data-id="${esc(f.id)}">${icone('mira')} Marcar na placa</button><button type="button" class="btn-icone perigo" data-acao="apagar-fonte" data-id="${esc(f.id)}" aria-label="Tirar ${t.toLowerCase()}" title="Tirar">${icone('lixo')}</button></div></div>`, num = (r, k, f, ph) => campo(r, 'f', k, f[k], { id: f.id, ph });
    const g = t => p.fontes.filter(f => f.tipo === t);
    return `<h2>${icone('bateria')} Alimentação CC</h2>${g('dc').map(f => `<div class="fonte">${topo(f, 'Alimentação', 'bateria')}<div class="grade-campos">${num('Tensão (V)', 'v', f, 'Ex.: 9')}${pontos(f)}</div></div>`).join('')}<div class="botoes"><button type="button" class="btn btn-secondary btn-sm" data-acao="nova-fonte" data-tipo="dc">${icone('mais')} Alimentação CC</button></div>
    <h2 style="margin-top:1rem">${icone('senoide')} Entrada de sinal</h2>${g('sinal').map(f => `<div class="fonte fonte-sinal">${topo(f, 'Sinal', 'senoide')}<div class="grade-campos"><label>Pronto<select data-preset="${esc(f.id)}"><option value="">Escolha</option>${Object.entries(PRESETS_SINAL).map(([k, v]) => `<option value="${k}">${esc(v.nome)}</option>`).join('')}</select></label>${campo('Forma', 'f', 'forma', f.forma, { id: f.id, op: Object.entries(FORMAS) })}${num('Amplitude (V de pico)', 'amp', f, 'Ex.: 0,2')}${num('Frequência (Hz)', 'freq', f, 'Ex.: 440')}${num('Nível médio (V)', 'offset', f, '0')}${num('Resistência da fonte (Ω)', 'rs', f, 'Ex.: 10k')}${pontos(f)}</div></div>`).join('')}<div class="botoes"><button type="button" class="btn btn-secondary btn-sm" data-acao="nova-fonte" data-tipo="sinal">${icone('mais')} Entrada de sinal</button></div>
    <h2 style="margin-top:1rem">${icone('osc')} Saída</h2><div class="grade-campos">${campo('Nó de saída', 'p', 'saida', p.saida, { op: opNos(p, p.saida, 'Descobrir sozinho') })}</div>${g('carga').map(f => `<div class="fonte fonte-carga">${topo(f, 'Carga', 'ref')}<div class="grade-campos">${num('Resistência (Ω)', 'v', f, 'Ex.: 10k')}${pontos(f)}</div></div>`).join('')}<div class="botoes"><button type="button" class="btn btn-link" data-acao="nova-fonte" data-tipo="carga">Ligar uma carga na saída</button></div>
    <div class="botoes" style="margin-top:.8rem"><button type="button" class="btn btn-primary" data-acao="simular" ${p.fontes.some(f => f.tipo !== 'carga') ? '' : 'disabled'}>${icone('exemplo')} Simular</button><label class="chk"><input type="checkbox" id="do-zero" ${App.doZero ? 'checked' : ''}> Mostrar a placa sendo ligada</label></div>`;
}

const COR_ENT = '#3fd0ff', COR_SAI = '#ffd23f';
/** Gráfico de forma de onda com um eixo de tensão. series: [{ y, cor, nome }] */
function ondaSVG(t, series, o = {}) {
    const W = o.w || 640, H = o.h || 240, l = 50, b = 20, r = 8, tp = 8; let mn = Infinity, mx = -Infinity; series.forEach(s => { for (const v of s.y) { if (v < mn) mn = v; if (v > mx) mx = v; } });
    const vao = Math.max(mx - mn, 1e-3, Math.abs(mx) * 1e-3), pass = v => { const e = Math.pow(10, Math.floor(Math.log10(v))); return v / e < 1.5 ? e : v / e < 3.5 ? 2 * e : v / e < 7.5 ? 5 * e : 10 * e; }, dv = pass(vao / (H > 160 ? 4 : 2)); mn = Math.floor((mn - vao * .06) / dv) * dv; mx = Math.ceil((mx + vao * .06) / dv) * dv; const T = t[t.length - 1], X = v => l + (W - l - r) * v / T, Y = v => tp + (H - tp - b) * (mx - v) / (mx - mn), f = x => x.toFixed(1), g = [];
    for (let v = mn; v <= mx + dv / 2; v += dv) { const z = Math.abs(v) < dv / 1e3 ? 0 : v; g.push(`<line class="${z ? 'grade' : 'zero'}" x1="${l}" x2="${W - r}" y1="${f(Y(v))}" y2="${f(Y(v))}"/><text x="${l - 5}" y="${f(Y(v) + 4)}" text-anchor="end">${esc(formatar(z, 'V'))}</text>`); }
    const dt = pass(T / 4); for (let v = 0; v <= T * 1.001; v += dt) g.push(`<line class="grade" y1="${tp}" y2="${H - b}" x1="${f(X(v))}" x2="${f(X(v))}"/>${v ? `<text x="${f(Math.min(X(v), W - r - 14))}" y="${H - 5}" text-anchor="middle">${esc(formatar(v, 's'))}</text>` : ''}`);
    series.forEach(s => { const n = s.y.length, k = Math.max(1, Math.floor(n / 900)); let d = ''; for (let i = 0; i < n; i += k) d += (i ? 'L' : 'M') + f(X(t[i])) + ' ' + f(Y(s.y[i])); g.push(`<path d="${d}" stroke="${s.cor}"/>`); });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.alt || 'Forma de onda')}">${g.join('')}</svg>`;
}
const ganhoTxt = g => (g == null ? '—' : g >= 0.995 ? `${formatar(Number(g.toPrecision(3)))} ×` : `${formatar(Number((g * 100).toPrecision(3)))} %`);
/** O que mudou entre um nó do caminho e o anterior. */
function efeito(r, x) {
    const a = r.nos[x.de], b = r.nos[x.no]; if (!a || !b) return ''; const o = []; if (a.h && b.h && a.h.amp > 1e-6) { const g = b.h.amp / a.h.amp; if (g < 1e-3) o.push('o sinal some'); else if (g > 1.1) o.push(`amplifica ${ganhoTxt(g)}`); else if (g < 0.9) o.push(`cai para ${ganhoTxt(g)}`); else o.push('mantém a amplitude'); const d = Math.abs(((b.h.fase - a.h.fase + 540) % 360) - 180); if (g > 1e-3 && d > 150) o.push('inverte'); if (g > 1e-3 && (b.h.thd || 0) - (a.h.thd || 0) > 3) o.push(`distorce (${formatar(Math.round(b.h.thd))} % de harmônicas)`); }
    const dc = b.vmed - a.vmed; if (Math.abs(dc) > 0.05) o.push(Math.abs(b.vmed) < 0.05 ? 'tira o nível contínuo' : `nível contínuo vai a ${formatar(Number(b.vmed.toPrecision(3)), 'V')}`); return o.join(', ');
}
const grandezas = x => `Vpp ${esc(formatar(x.vpp < 1e-6 ? 0 : x.vpp, 'V'))} · média ${esc(formatar(Math.abs(x.vmed) < Math.max(1e-6, x.vpp * 2e-3) ? 0 : x.vmed, 'V'))}`;
function htmlResultado(p, r) {
    const nm = id => esc(nomeNo(p, id)), ent = r.entrada && r.nos[r.entrada], sai = r.nos[r.saida], sel = App.sel && r.nos[App.sel] && App.sel !== r.saida ? r.nos[App.sel] : null, mostra = sel || sai, idm = sel ? App.sel : r.saida, ser = []; if (ent && idm !== r.entrada) ser.push({ y: ent.y, cor: COR_ENT, nome: 'Entrada: ' + nomeNo(p, r.entrada) }); if (mostra) ser.push({ y: mostra.y, cor: COR_SAI, nome: (sel ? 'Nó ' : r.saidaEscolhida ? 'Saída: ' : 'Saída provável: ') + nomeNo(p, idm) });
    const al = [...r.faltam.map(x => 'Fora da simulação: ' + x), ...r.avisos]; if (!r.regime && r.f) al.push('O circuito ainda estava se acomodando quando a janela foi mostrada.'); if (r.naoConvergiu > 5) al.push('Alguns instantes não convergiram: desconfie do resultado.');
    return `<section class="card"><div class="card-topo"><h2>${icone('osc')} ${mostra ? (sel ? 'Nó ' + nm(idm) : (r.saidaEscolhida ? 'Saída: ' : 'Saída provável: ') + nm(r.saida)) : 'Resultado'}</h2><button type="button" class="btn btn-secondary btn-sm" data-acao="csv-sim">${icone('baixar')} CSV</button></div>
    ${al.length ? `<div class="aviso-inline">${al.map(esc).join('<br>')}</div>` : ''}
    ${mostra ? `<div class="legenda">${ser.map(s => `<span><i style="background:${s.cor === COR_SAI ? '#c79a00' : '#1c9bc6'}"></i>${esc(s.nome)}</span>`).join('')}</div><div class="onda" data-onda>${ondaSVG(r.t, ser, { w: 1000, h: 300, alt: ser.map(s => s.nome).join(' e ') })}<div class="onda-leitura" aria-live="off">${grandezas(mostra)}${mostra.freq ? ` · ${esc(formatar(Number(mostra.freq.toPrecision(4)), 'Hz'))}` : ''}${mostra.ganho != null && idm !== r.entrada ? ` · ganho ${esc(ganhoTxt(mostra.ganho))}` : ''}${mostra.h && mostra.h.thd != null && mostra.vpp > 1e-4 ? ` · harmônicas ${esc(formatar(Number(mostra.h.thd.toPrecision(3))))} %` : ''}</div></div>` : '<p class="nota">Não achei uma saída. Escolha o nó de saída acima.</p>'}</section>
    ${r.caminho.length > 1 ? `<section class="card"><h2>${icone('seta')} O sinal ao longo do caminho</h2><p class="nota">Da entrada para a saída. Cada quadro tem a sua escala. Clique para ver o nó na placa.</p><ol class="caminho">${r.caminho.map((x, i) => { const n = r.nos[x.no]; return `<li class="${x.no === App.sel ? 'sel' : ''}" data-acao="sel-no" data-id="${esc(x.no)}"><button type="button">${i + 1}. ${nm(x.no)}${x.no === r.saida ? ' (saída)' : ''}</button><div class="via">${x.de ? `de ${nm(x.de)}, por ${esc(x.via.join(', '))}` : 'entrada'}</div><div class="onda">${ondaSVG(r.t, [{ y: n.y, cor: x.no === r.entrada ? COR_ENT : COR_SAI }], { w: 300, h: 120, alt: 'Forma de onda em ' + nomeNo(p, x.no) })}</div><div class="via">${grandezas(n)}</div>${x.de ? `<div class="efeito">${esc(efeito(r, x))}</div>` : ''}</li>`; }).join('')}</ol></section>` : ''}
    <section class="card"><details class="dicas"><summary>${icone('netlist')} Netlist SPICE</summary><div><div class="botoes"><button type="button" class="btn btn-secondary btn-sm" data-acao="copiar-netlist">${icone('copiar')} Copiar</button><button type="button" class="btn btn-secondary btn-sm" data-acao="baixar-netlist">${icone('baixar')} Baixar (.cir)</button></div><p class="nota">Abre no ngspice e no LTspice.</p><pre class="netlist" tabindex="0">${esc(r.netlist)}</pre></div></details>
    <details class="dicas"><summary>Todos os nós</summary><div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Nó</th><th>Repouso</th><th>Vpp</th><th>Média</th><th>Ganho</th><th>Harmônicas</th></tr></thead><tbody>${p.nos.filter(n => r.nos[n.id]).map(n => { const x = r.nos[n.id], z = v => (Math.abs(v) < 1e-6 ? 0 : v); return `<tr><td><b>${esc(n.nome)}</b></td><td class="col-num">${x.op == null ? '—' : esc(formatar(z(x.op), 'V'))}</td><td class="col-num">${esc(formatar(z(x.vpp), 'V'))}</td><td class="col-num">${esc(formatar(z(x.vmed), 'V'))}</td><td class="col-num">${x.ganho == null || n.tipo === 'terra' ? '—' : esc(ganhoTxt(x.ganho))}</td><td class="col-num">${x.h && x.h.thd != null && x.vpp > 1e-4 ? esc(formatar(Number(x.h.thd.toPrecision(3)))) + ' %' : '—'}</td></tr>`; }).join('')}</tbody></table></div></details>
    <p class="nota">Estimativa com modelos típicos e com os nós lidos da foto. Não substitui a medição da placa boa.</p></section>`;
}
async function montarSimular(vez) {
    const p = App.p; if (!p || !p.nos.length) return; const el = $('#fontes'); el.innerHTML = htmlFontes(p); await abrirMapa('#mapa', { sel: App.sel, fontes: true, aoClicar: q => { if (App.modo) return App.modo.clique(q); if (q.no) { App.sel = q.no; atualizarNos(); atualizarSim(); } } }, vez); faixaModo();
    if (App.sim && App.sim.placa === p.id) atualizarSim(); else if (p.fontes.some(f => f.tipo !== 'carga' && f.pos && f.neg)) await rodarSim(true);
}
function atualizarSim() { const el = $('#sim-resultado'); if (el && App.sim) { const ab = $$('details', el).map(d => d.open); el.innerHTML = htmlResultado(App.p, App.sim); $$('details', el).forEach((d, i) => { d.open = !!ab[i]; }); } }
let _simVez = 0, _tSim;
async function rodarSim(quieto) {
    const p = App.p, vez = ++_simVez, el = $('#sim-resultado'); clearTimeout(_tSim); if (el && !App.sim) el.innerHTML = '<div class="vazio">Simulando…</div>';
    try { const r = await simularPlaca(p, { doZero: App.doZero, cancelado: () => vez !== _simVez || App.p !== p }); if (vez !== _simVez || App.p !== p) return; r.placa = p.id; App.sim = r; const s = resumoSim(p, r), igual = p.sim && JSON.stringify(p.sim.nos) === JSON.stringify(s.nos); if (!igual) { p.sim = s; salvar(p); } atualizarSim(); }
    catch (e) { if (vez !== _simVez || e.message === 'Simulação cancelada.') return; App.sim = null; if (p.sim) { p.sim = null; salvar(p); } const d = $('#sim-resultado'); if (d) d.innerHTML = `<div class="aviso-inline">${esc(e.message)}</div>`; if (!quieto) avisar(e.message, 'erro'); }
}
function mudouFonte(fim) { if (App.mapa) App.mapa.desenhar(); clearTimeout(_tSim); _tSim = setTimeout(() => rodarSim(true), fim ? 60 : 500); }
/** Linha do relatório e do cartão de medição. */
function notaSim(p, m) { const x = p.sim && p.sim.nos[m.no], r = m.ref.no && (p.nos.find(n => n.id === m.ref.no) || {}).tipo === 'terra'; return x && r && /^(osc|tensao)$/.test(m.tipo) ? `<p class="nota">Simulado: média ${esc(formatar(x.vmed, 'V'))}${m.tipo === 'osc' ? `, Vpp ${esc(formatar(x.vpp, 'V'))}` : ''}.</p>` : ''; }
function htmlSimRelatorio(p) { const s = p.sim; if (!s) return ''; return `<h2>Simulação SPICE</h2><p>${p.fontes.map(f => esc(f.tipo === 'dc' ? `Alimentação de ${f.v} V em ${nomeNo(p, f.pos)}` : f.tipo === 'carga' ? `carga de ${f.v} Ω em ${nomeNo(p, f.pos)}` : `${FORMAS[f.forma].toLowerCase()} de ${f.amp} V de pico e ${f.freq} Hz em ${nomeNo(p, f.pos)}`)).join('; ')}.${s.saida ? ` ${s.saidaEscolhida ? 'Saída' : 'Saída provável'}: ${esc(nomeNo(p, s.saida))}.` : ''}</p>${s.faltam.length ? `<p class="nota">Fora da simulação: ${s.faltam.map(esc).join('; ')}.</p>` : ''}<div class="tabela-rolagem"><table class="tabela"><thead><tr><th>Nó</th><th>Vpp</th><th>Média</th><th>Ganho</th></tr></thead><tbody>${p.nos.filter(n => s.nos[n.id] && n.tipo !== 'terra').map(n => { const x = s.nos[n.id]; return `<tr><td>${esc(n.nome)}</td><td class="col-num">${esc(formatar(x.vpp, 'V'))}</td><td class="col-num">${esc(formatar(x.vmed, 'V'))}</td><td class="col-num">${x.ganho == null ? '—' : esc(ganhoTxt(x.ganho))}</td></tr>`; }).join('')}</tbody></table></div>`; }

document.addEventListener('change', e => {
    const el = e.target, p = App.p; if (el.id === 'do-zero') { App.doZero = el.checked; return void rodarSim(true); }
    if (el.dataset && el.dataset.preset) { const f = p.fontes.find(x => x.id === el.dataset.preset), q = PRESETS_SINAL[el.value]; if (f && q) { Object.assign(f, { amp: q.amp, freq: q.freq, rs: q.rs, forma: q.forma, offset: q.offset || '0' }); salvar(p); $('#fontes').innerHTML = htmlFontes(p); mudouFonte(true); } }
    if (el.dataset && 'footprint' in el.dataset && el.value) { const c = p.componentes.find(x => x.id === App.selComp); foto(); trabalhando('Lendo os pinos na foto…', () => aplicarFootprint(p, c, el.value)).then(() => { orientarPelaPeca(p, c); salvar(p); botaoDesfazer(); atualizarNos(); }).catch(falhou); }
});
document.addEventListener('pointermove', e => {
    const o = e.target.closest && e.target.closest('[data-onda] svg'), r = App.sim; if (!o || !r) return; const b = o.getBoundingClientRect(), k = Math.max(0, Math.min(1, ((e.clientX - b.left) / b.width * 1000 - 50) / 942)), i = Math.round(k * (r.t.length - 1)); let c = $('.cursor', o); if (!c) { c = document.createElementNS('http://www.w3.org/2000/svg', 'line'); c.setAttribute('class', 'cursor'); c.setAttribute('y1', 8); c.setAttribute('y2', 280); o.appendChild(c); } const x = 50 + 942 * k; c.setAttribute('x1', x); c.setAttribute('x2', x);
    const id = App.sel && r.nos[App.sel] ? App.sel : r.saida, l = o.parentElement.querySelector('.onda-leitura'); l.textContent = `t = ${formatar(Number(r.t[i].toPrecision(3)), 's')}${r.entrada && id !== r.entrada ? ` · ${nomeNo(App.p, r.entrada)} ${formatar(Number(r.nos[r.entrada].y[i].toPrecision(3)), 'V')}` : ''} · ${nomeNo(App.p, id)} ${formatar(Number(r.nos[id].y[i].toPrecision(3)), 'V')}`;
});
