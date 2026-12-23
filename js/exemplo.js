/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * EXEMPLO COMPLETO: fonte de 5 V com ponte de diodos. As medições saem de uma simulação do retificador (não são digitadas):
 * placa boa com os 4 diodos e placa com defeito com o D2 aberto. As telas de osciloscópio são desenhadas a partir dela.
 */
'use strict';

const EXEMPLO = (() => {
    /** Retificador com capacitor: 9 Vef, 60 Hz, 100 µF, 35 mA. d2Aberto tira um semiciclo. */
    function simular(d2Aberto) {
        const pico = 9 * Math.SQRT2, C = 100e-6, I = 0.035, dt = 2e-5, vret = [], v5 = []; let v = 10;
        for (let i = 0; i < 0.3 / dt; i++) { const s = pico * Math.sin(2 * Math.PI * 60 * i * dt), e = (d2Aberto ? s : Math.abs(s)) - 1.4; v = Math.max(e, v - I / C * dt, 0); if (i * dt >= 0.2) { vret.push(v); v5.push(Math.max(0, Math.min(5, v - 1.9))); } }
        const med = a => { const mx = Math.max(...a), mn = Math.min(...a); return { vpp: mx - mn, vmed: a.reduce((x, y) => x + y, 0) / a.length }; };
        return { dt, vret, v5, mret: Object.assign(med(vret), { freq: d2Aberto ? 60 : 120 }), m5: med(v5) };
    }
    const br = (n, c = 2) => n.toFixed(c).replace('.', ',');

    /** Tela de osciloscópio. on: { dados, dt, vdiv, sdiv, zero (div abaixo do centro), linhas: [texto] } */
    function telaOsc(on) {
        const c = document.createElement('canvas'), W = 800, H = 520, x0 = 20, y0 = 20, gw = 760, gh = 400, g = c.getContext('2d'); c.width = W; c.height = H;
        g.fillStyle = '#0b1114'; g.fillRect(0, 0, W, H); g.strokeStyle = '#26343a'; g.lineWidth = 1;
        for (let i = 0; i <= 10; i++) { g.beginPath(); g.moveTo(x0 + gw * i / 10, y0); g.lineTo(x0 + gw * i / 10, y0 + gh); g.stroke(); } for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(x0, y0 + gh * i / 8); g.lineTo(x0 + gw, y0 + gh * i / 8); g.stroke(); }
        const yz = y0 + gh / 2 + on.zero * gh / 8; g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(x0 - 14, yz - 6); g.lineTo(x0 - 2, yz); g.lineTo(x0 - 14, yz + 6); g.fill();
        g.save(); g.beginPath(); g.rect(x0, y0, gw, gh); g.clip(); g.strokeStyle = '#ffd23f'; g.lineWidth = 2.4; g.beginPath();
        for (let x = 0; x <= gw; x++) { const i = Math.round(x / gw * 10 * on.sdiv / on.dt), y = yz - (on.dados[i % on.dados.length] / on.vdiv) * gh / 8; x ? g.lineTo(x0 + x, y) : g.moveTo(x0, y); } g.stroke(); g.restore();
        g.font = '18px Consolas, monospace'; g.fillStyle = '#ffd23f'; g.fillText(`CH1 ${br(on.vdiv, on.vdiv < 1 ? 1 : 0)} V/div DC`, 24, 452); g.fillStyle = '#dfe9ea'; g.fillText(`${br(on.sdiv * 1000, 0)} ms/div`, 280, 452); on.linhas.forEach((l, i) => g.fillText(l, 24 + (i % 3) * 250, 486 + Math.floor(i / 3) * 24));
        return c;
    }
    const blob = (c, t = 'image/png') => new Promise(r => c.toBlob(r, t, 0.9));

    function foto(tela, lado, semente, textos) {
        const { W, H, TEXTOS } = PLACA_EXEMPLO, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
        g.putImageData(new ImageData(tela.data, W, H), 0, 0);
        if (lado === 'frente') { g.fillStyle = '#eef0ea'; g.font = '600 19px Arial, sans-serif'; (textos || TEXTOS).forEach(([t, x, y]) => g.fillText(t, x, y)); }
        let d = g.getImageData(0, 0, W, H).data, img = { w: W, h: H, data: d }; if (lado === 'verso') img = VISAO.espelhar(img, 'lado');
        const f = PLACA_EXEMPLO.fotografar(VISAO, img, semente).img, o = document.createElement('canvas'); o.width = f.w; o.height = f.h; o.getContext('2d').putImageData(new ImageData(f.data, f.w, f.h), 0, 0); return blob(o, 'image/jpeg');
    }

    /** Monta placa e caso. "preparar" e "reconhecer" são as mesmas funções usadas com fotos de verdade. */
    /** Pré de guitarra: alimentação de 9 V, senoide na entrada e corte por diodos na saída. */
    async function montarGuitarra({ preparar, reconhecer }) {
        const p = novaPlaca(), B = PLACA_EXEMPLO.guitarra; Object.assign(p, { nome: 'Pré de guitarra com distorção (exemplo)', modelo: 'PRE GUITARRA', revisao: '1.0', funcao: 'Amplifica o sinal da guitarra em um emissor comum (Q1) e corta os picos em D1 e D2.', alimentacao: '9 V CC (bateria)', larguraMm: 60, exemplo: true });
        await preparar(p, 'frente', await foto(PLACA_EXEMPLO.frenteDe(B), 'frente', 5, B.TEXTOS)); await preparar(p, 'verso', await foto(PLACA_EXEMPLO.versoDe(B), 'verso', 6)); await reconhecer(p);
        const fx = p.largura / PLACA_EXEMPLO.W, fy = p.altura / PLACA_EXEMPLO.H, id = {}, valor = { C1: '100 nF', C2: '1 µF', C3: '10 µF', R1: '470 kΩ', R2: '100 kΩ', R3: '4,7 kΩ', R4: '1 kΩ', R5: '10 kΩ', Q1: 'MMBT3904', D1: '1N4148', D2: '1N4148' }, tipo = { GND: 'terra', '9V': 'alimentacao' }, bom = { SAIDA: 'SAÍDA', IN: 'ENTRADA' };
        for (const [ref, , x, y, n] of B.T) p.componentes.forEach(c => { const t = c.terminais.find(q => Math.hypot(q.x - x * fx, q.y - y * fy) < 14 * fx); if (t) { c._r = ref; id[n] = t.no; } }); p.componentes.forEach(c => { if (c._r) { c.ref = c._r; c.valor = valor[c.ref]; c.conferido = true; } delete c._r; });
        p.nos.forEach(n => { const k = Object.keys(id).find(k => id[k] === n.id); if (k) { n.nome = bom[k] || k; n.tipo = tipo[k] || 'sinal'; if (k === '9V') n.vcc = '9'; } });
        p.fontes = [novaFonte('dc', { pos: id['9V'], neg: id.GND, v: '9' }), novaFonte('sinal', { pos: id.IN, neg: id.GND, amp: '0,3', freq: '440', rs: '10k' })]; p.saida = id.SAIDA; return { placa: p, caso: null };
    }
    async function montar({ preparar, reconhecer }) {
        const p = novaPlaca(); Object.assign(p, { nome: 'Fonte 5 V com ponte de diodos (exemplo)', modelo: 'FONTE 5V', revisao: '1.0', funcao: 'Retifica 9 V alternados, filtra e regula em 5 V; o divisor R2/R3 mede a tensão retificada.', alimentacao: '9 V CA pelo borne CA, vindo de transformador isolado', cuidados: 'Saída isolada pelo transformador. O terminal CA não é GND: não prenda a garra do osciloscópio nele.', larguraMm: 60, exemplo: true });
        await preparar(p, 'frente', await foto(PLACA_EXEMPLO.frente(), 'frente', 1)); await preparar(p, 'verso', await foto(PLACA_EXEMPLO.verso(), 'verso', 2));
        await reconhecer(p);
        // dá os nomes certos pelo gabarito (a visão acha as ligações; os nomes viriam da serigrafia ou do esquemático)
        const fx = p.largura / PLACA_EXEMPLO.W, fy = p.altura / PLACA_EXEMPLO.H, perto = (x, y) => q => Math.hypot(q.x - x * fx, q.y - y * fy) < 18 * fx, idNo = {}, info = { GND: ['terra', ''], '+5V': ['alimentacao', 'Saída do regulador'], VRET: ['alimentacao', 'Positivo da ponte e do capacitor'], CA1: ['sinal', 'Entrada alternada'], CA2: ['sinal', 'Entrada alternada'], N_LED: ['sinal', ''], VMED: ['sinal', 'Divisor R2/R3'] };
        const valor = { C1: '100 µF', C2: '10 µF', C3: '100 nF', D1: 'S1M', D2: 'S1M', D3: 'S1M', D4: 'S1M', D5: 'LED', R1: '330 Ω', R2: '10 kΩ', R3: '3,3 kΩ', U1: '7805' };
        for (const [ref, nome, x, y, n] of PLACA_EXEMPLO.T) p.componentes.forEach(c => { const t = c.terminais.find(perto(x, y)); if (!t) return; c.ref = ref; c.valor = valor[ref]; c.conferido = true; if (ref === 'D5' || ref === 'U1') t.nome = nome; idNo[n] = t.no; });
        p.componentes.filter(c => c.ref === 'U1').forEach(c => c.terminais.forEach(t => { if (/^\d$/.test(t.nome) && Math.abs(t.y / fy - 330) > 40) t.nome = 'aba'; }));
        for (const n of p.nos) { const k = Object.keys(idNo).find(k => idNo[k] === n.id); if (k) { n.nome = k; [n.tipo, n.nota] = info[k]; if (k === '+5V') { n.vcc = '5'; n.vccTol = '5'; } } }
        const B = simular(false), T = simular(true), R = no => ({ no: idNo[no], texto: '', x: null, y: null, lado: '' }), med = async (no, tipo, ref, condicao, valores, tela, escala, extra) => novaMedicao(idNo[no], Object.assign({ tipo, ref: R(ref), condicao, valores, escala: escala || '', imagem: tela ? await Banco.guardarImagem(await blob(tela)) : '' }, extra));
        const cond = 'Ligada, 9 V CA, sem carga externa', des = 'Desligada e C1 descarregado', vo = m => ({ vpp: br(m.vpp), vmed: br(m.vmed), freq: String(m.freq) });
        const osc = s => telaOsc({ dados: s.vret, dt: s.dt, vdiv: 2, sdiv: 0.005, zero: 3.5, linhas: [`Vpp ${br(s.mret.vpp)} V`, `Vmed ${br(s.mret.vmed)} V`, `Freq ${s.mret.freq} Hz`] }), o5 = s => telaOsc({ dados: s.v5, dt: s.dt, vdiv: 1, sdiv: 0.005, zero: 3, linhas: [`Vpp ${br(s.m5.vpp)} V`, `Vmed ${br(s.m5.vmed)} V`] });
        const div = m => br(m.vmed * 3.3 / 13.3), v5 = s => ({ vpp: br(s.m5.vpp), vmed: br(s.m5.vmed) });
        p.medicoes = [
            await med('VRET', 'osc', 'GND', cond, vo(B.mret), osc(B), '2 V/div, 5 ms/div', { tolerancia: 15 }), await med('+5V', 'osc', 'GND', cond, v5(B), o5(B), '1 V/div, 5 ms/div', { tolerancia: 5 }),
            await med('CA1', 'tensao_ca', 'CA2', cond, { v: '9,0' }), await med('VMED', 'tensao', 'GND', cond, { v: div(B.mret) }),
            await med('CA1', 'diodo', 'VRET', des, { v: '0,56' }), await med('CA2', 'diodo', 'VRET', des, { v: '0,56' }), await med('GND', 'diodo', 'CA1', des, { v: '0,56' }), await med('GND', 'diodo', 'CA2', des, { v: '0,55' })
        ];
        p.fontes = [novaFonte('sinal', { pos: idNo.CA1, neg: idNo.CA2, amp: '12,7', freq: '60', rs: '1' })];
        const c = novoCaso(p.id); Object.assign(c, { identificacao: 'Placa nº 14', sintoma: 'O LED acende fraco e os 5 V oscilam; o microcontrolador ligado na saída reinicia.', historico: 'Trocado o transformador, sem mudança.' });
        c.pedido = lerPedido(p, { origem: 'exemplo', hipoteses: [{ causa: 'Um diodo da ponte aberto (retificação de meia onda)', componentes: ['D1', 'D2', 'D3', 'D4'], probabilidade: 'alta', porque: 'A tensão retificada cai entre os picos e o regulador perde a folga.' }, { causa: 'Capacitor C1 com capacitância baixa', componentes: ['C1'], probabilidade: 'média', porque: 'Também aumenta a ondulação, mas mantém 120 Hz.' }], seguranca: ['Descarregue o C1 antes do teste de diodo.'], medicoes: [
            { ordem: 1, no: 'VRET', tipo: 'osc', referencia: 'GND', condicao: cond, motivo: 'Separa diodo aberto (60 Hz) de capacitor fraco (120 Hz).', esperado: '120 Hz', se_diferente: '60 Hz indica um braço da ponte aberto.' }, { ordem: 2, no: '+5V', tipo: 'osc', referencia: 'GND', condicao: cond, motivo: 'Confirma se o regulador sai da regulação.', esperado: '5 V sem ondulação' },
            { ordem: 3, no: 'CA1', tipo: 'diodo', referencia: 'VRET', condicao: des, motivo: 'Testa o D1.', esperado: '0,56 V' }, { ordem: 4, no: 'CA2', tipo: 'diodo', referencia: 'VRET', condicao: des, motivo: 'Testa o D2.', esperado: '0,56 V' }] });
        c.medicoes = [await med('VRET', 'osc', 'GND', cond, vo(T.mret), osc(T), '2 V/div, 5 ms/div'), await med('+5V', 'osc', 'GND', cond, v5(T), o5(T), '1 V/div, 5 ms/div'), await med('CA1', 'diodo', 'VRET', des, { v: '0,56' }), await med('CA2', 'diodo', 'VRET', des, { v: 'OL' })];
        c.diagnostico = lerDiagnostico(p, { origem: 'exemplo', resumo: `O D2 está aberto. A ponte virou meia onda: a ondulação no VRET foi de ${br(B.mret.vpp)} para ${br(T.mret.vpp)} V e a frequência caiu de 120 para 60 Hz. Nos vales falta folga para o U1 e os 5 V afundam.`, causa_provavel: 'D2 aberto', confianca: 95, suspeitos: [{ componente: 'D2', defeito: 'aberto', probabilidade: 95, evidencia: 'T4 × B6: OL no lugar de 0,56 V; T1 × B1: 60 Hz no lugar de 120 Hz', como_confirmar: 'Soltar um terminal do D2 e repetir o teste de diodo.' }, { componente: 'Solda ou trilha do D2', defeito: 'aberta', probabilidade: 5, evidencia: 'Daria o mesmo resultado medido nas ilhas', como_confirmar: 'Continuidade do terminal do D2 até o CA2 e até o VRET.' }], solucao: ['Desligar a placa e descarregar o C1.', 'Refazer a solda do D2 e repetir o teste de diodo.', 'Se continuar OL, trocar o D2 por S1M, com a faixa (catodo) no lado do VRET.'], depois_do_reparo: ['VRET em 120 Hz e com a ondulação da placa boa.', '+5V sem ondulação.'], seguranca: ['Trabalhe com a placa desligada na troca do diodo.'] });
        return { placa: p, caso: c };
    }
    return { montar, montarGuitarra, simular, telaOsc };
})();
