/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * PEÇAS: pinagem por encapsulamento e modelo SPICE dos transistores e CIs mais comuns. Parâmetros típicos, para estimar o
 * comportamento da placa; confira a pinagem na folha de dados do fabricante. Os modelos básicos e os CIs LM358, LM324, 555,
 * CD4066, ULN2003/2803 e PC817 vêm do Simulador de Circuitos do mesmo autor (lib/simulador).
 */
'use strict';

const MODELOS_PLACA = `
.model BC337 NPN(IS=41.3f BF=350 BR=16 VAF=145)
.model BC327 PNP(IS=33.7f BF=300 BR=14 VAF=80)
.model 2N5088 NPN(IS=5.9f BF=650 BR=1.2 VAF=62)
.model 2N5551 NPN(IS=2.5f BF=160 BR=3.2 VAF=100)
.model 2N5401 PNP(IS=21.5f BF=130 BR=3.7 VAF=100)
.model 2N2222 NPN(IS=14.3f BF=200 BR=6 VAF=74)
.model 2SC1815 NPN(IS=20f BF=250 BR=4 VAF=100)
.model TIP31 NPN(IS=5p BF=80 BR=5 VAF=100)
.model TIP32 PNP(IS=5p BF=80 BR=5 VAF=100)
.model BD139 NPN(IS=0.1p BF=120 BR=8 VAF=100)
.model BD140 PNP(IS=0.1p BF=120 BR=8 VAF=60)
.model NPN_GENERICO NPN(IS=10f BF=200 BR=4 VAF=80)
.model PNP_GENERICO PNP(IS=10f BF=200 BR=4 VAF=60)
.model 2N7000 NMOS(VTO=2.1 KP=0.12 LAMBDA=0.01)
.model BSS138 NMOS(VTO=1.3 KP=0.3 LAMBDA=0.01)
.model IRFZ44 NMOS(VTO=3.2 KP=30 LAMBDA=0.002)
.model IRF540 NMOS(VTO=3.5 KP=20 LAMBDA=0.002)
.model IRF9540 PMOS(VTO=-3.5 KP=10 LAMBDA=0.002)
.model AO3400 NMOS(VTO=1 KP=30 LAMBDA=0.01)
.model AO3401 PMOS(VTO=-0.9 KP=20 LAMBDA=0.01)
.model J201 NJF(VTO=-0.7 BETA=1.1m LAMBDA=2m)
.model 2N5457 NJF(VTO=-1.8 BETA=0.9m LAMBDA=2.3m)
.model MPF102 NJF(VTO=-3.2 BETA=1m LAMBDA=2m)
.model 1N34A D(IS=2u N=1.6 RS=7 BV=60 IBV=18u)
.model BAT41 D(IS=60n N=1.1 RS=1 BV=100 IBV=10u)
.model LED_BRANCO D(IS=1e-28 N=2 RS=5)
.subckt AOP_1M INP INM VCC VEE OUT
RIN INP INM 2MEG
G1 VEE N1 INP INM 1m
R1 N1 VEE 200MEG
C1 N1 VEE 159p
VP VCC NA 2
VN NB VEE 0.8
D1 N1 NA DAOP
D2 NB N1 DAOP
E1 N2 VEE N1 VEE 1
BOUT N2 OUT I=0.03*tanh(V(N2,OUT)/2)
RQ VCC VEE 10k
.model DAOP D(IS=1e-15 N=1)
.ends AOP_1M
.subckt AOP_RAPIDO INP INM VCC VEE OUT
RIN INP INM 1000MEG
G1 VEE N1 INP INM 1m
R1 N1 VEE 200MEG
C1 N1 VEE 40p
VP VCC NA 2
VN NB VEE 0.8
D1 N1 NA DAOP
D2 NB N1 DAOP
E1 N2 VEE N1 VEE 1
BOUT N2 OUT I=0.03*tanh(V(N2,OUT)/2)
RQ VCC VEE 8k
.model DAOP D(IS=1e-15 N=1)
.ends AOP_RAPIDO
.subckt AOP_RR INP INM VCC VEE OUT
RIN INP INM 1000MEG
G1 VEE N1 INP INM 1m
R1 N1 VEE 200MEG
C1 N1 VEE 159p
VP VCC NA 0.72
VN NB VEE 0.72
D1 N1 NA DAOP
D2 NB N1 DAOP
E1 N2 VEE N1 VEE 1
BOUT N2 OUT I=0.02*tanh(V(N2,OUT)/2)
RQ VCC VEE 50k
.model DAOP D(IS=1e-15 N=1)
.ends AOP_RR
.subckt LM386 G1 INM INP GND OUT VS BYP G8
RP INP GND 50k
RN INM GND 50k
EV X G8 INP INM 1
VI X X1 0
RI X1 G1 150
RG G1 G8 1350
RF G8 GND 10MEG
RB BYP GND 100k
BO O GND V=V(VS,GND)/2+(V(VS,GND)/2-0.6)*tanh(30000*I(VI)/(V(VS,GND)/2-0.6))
RO O OUT 0.05
RQ VS GND 2.2k
.ends LM386
`;
/** Regulador linear: tensão, queda mínima aproximada. Mesma estrutura do REG_5V do simulador. */
const modeloRegulador = (nome, v, queda) => `.subckt ${nome} IN GND OUT
VREF R GND ${v}
BO X GND V=min(V(R,GND),max(0,V(IN,GND)-${queda}))
VS X Y 0
RO Y OUT 0.1
BI IN GND I=I(VS)
RQ IN GND 5k
.ends ${nome}
`;

const PECAS = (() => {
    const L = {}, por = (nomes, o) => nomes.split(' ').forEach(n => { L[n] = Object.assign({ nome: n }, o); });
    // pinos: encapsulamento → funções na ordem 1, 2, 3… ('aba' por último); '*' = qualquer outro
    const bjt = (n, m, tipo, pin) => por(n, { classe: 'Q', modelo: m, desc: 'Transistor bipolar ' + tipo, pinos: pin }), SOT = 'B E C';
    bjt('BC546 BC547 BC548 BC549 BC550', 'BC548', 'NPN', { 'TO-92': 'C B E', '*': SOT }); bjt('BC556 BC557 BC558 BC559 BC560', 'BC558', 'PNP', { 'TO-92': 'C B E', '*': SOT }); bjt('BC846 BC847 BC848 BC849', 'BC548', 'NPN', { '*': SOT }); bjt('BC856 BC857 BC858 BC859', 'BC558', 'PNP', { '*': SOT });
    bjt('BC337 BC338', 'BC337', 'NPN', { '*': 'C B E' }); bjt('BC327 BC328', 'BC327', 'PNP', { '*': 'C B E' }); bjt('BC817', 'BC337', 'NPN', { '*': SOT }); bjt('BC807', 'BC327', 'PNP', { '*': SOT });
    bjt('2N3904', '2N3904', 'NPN', { 'TO-92': 'E B C', '*': SOT }); bjt('2N3906', '2N3906', 'PNP', { 'TO-92': 'E B C', '*': SOT }); bjt('MMBT3904', '2N3904', 'NPN', { '*': SOT }); bjt('MMBT3906', '2N3906', 'PNP', { '*': SOT }); bjt('MMBT2222', '2N2222', 'NPN', { '*': SOT }); bjt('2N2222 PN2222', '2N2222', 'NPN', { 'TO-92': 'E B C', '*': SOT });
    bjt('2N5088 2N5089', '2N5088', 'NPN', { 'TO-92': 'E B C', '*': SOT }); bjt('2N5551', '2N5551', 'NPN', { 'TO-92': 'E B C', '*': SOT }); bjt('2N5401', '2N5401', 'PNP', { 'TO-92': 'E B C', '*': SOT }); bjt('2SC1815 C1815', '2SC1815', 'NPN', { '*': 'E C B' });
    bjt('TIP31 TIP41', 'TIP31', 'NPN', { '*': 'B C E' }); bjt('TIP32 TIP42', 'TIP32', 'PNP', { '*': 'B C E' }); bjt('BD135 BD137 BD139', 'BD139', 'NPN', { '*': 'E C B' }); bjt('BD136 BD138 BD140', 'BD140', 'PNP', { '*': 'E C B' }); bjt('NPN', 'NPN_GENERICO', 'NPN (genérico)', { 'TO-92': 'C B E', '*': SOT }); bjt('PNP', 'PNP_GENERICO', 'PNP (genérico)', { 'TO-92': 'C B E', '*': SOT });
    const mos = (n, m, c, pin) => por(n, { classe: 'M', modelo: m, desc: 'MOSFET canal ' + c, pinos: pin }); mos('2N7000', '2N7000', 'N', { '*': 'S G D' }); mos('BS170', '2N7000', 'N', { '*': 'D G S' }); mos('2N7002', '2N7000', 'N', { '*': 'G S D' }); mos('BSS138', 'BSS138', 'N', { '*': 'G S D' }); mos('IRFZ44 IRFZ44N', 'IRFZ44', 'N', { '*': 'G D S' }); mos('IRF540 IRF530 IRF520', 'IRF540', 'N', { '*': 'G D S' }); mos('IRF9540', 'IRF9540', 'P', { '*': 'G D S' }); mos('AO3400 IRLML6344 SI2302', 'AO3400', 'N', { '*': 'G S D' }); mos('AO3401 IRLML6402 SI2301', 'AO3401', 'P', { '*': 'G S D' });
    const jf = (n, m) => por(n, { classe: 'J', modelo: m, desc: 'JFET canal N', pinos: { '*': 'D S G' } }); jf('J201 MMBFJ201', 'J201'); jf('2N5457 MMBF5457', '2N5457'); jf('MPF102', 'MPF102');
    const sub = (n, m, desc, pin, x) => por(n, Object.assign({ classe: 'X', modelo: m, desc, pinos: pin }, x));
    const DUPLO = 'OUTA INA- INA+ V- INB+ INB- OUTB V+', SIMPLES = 'NC1 IN- IN+ V- NC5 OUT V+ NC8', QUAD = 'OUTA INA- INA+ V+ INB+ INB- OUTB OUTC INC- INC+ V- IND+ IND- OUTD', op = (n, m) => { const g = m === 'AOP_1M' ? '1 MHz' : m === 'AOP_RR' ? 'rail-to-rail, 1 MHz' : '4 MHz'; return g; };
    const amp = (n, m, d, k) => sub(n, m, `Amp-op ${k > 1 ? (k === 2 ? 'duplo' : 'quádruplo') : 'simples'} (modelo de ${op(n, m)})`, d, { aops: k });
    amp('TL072 TL082 TL062 NE5532 RC4558 JRC4558 NJM4558 4558 4580 LM833 OPA2134', 'AOP_RAPIDO', { '*': DUPLO }, 2); amp('MC1458 LM1458', 'AOP_1M', { '*': DUPLO }, 2); amp('LM358 LM2904', 'LM358_CANAL', { '*': DUPLO }, 2); amp('MCP6002 TLV2372 LMV358', 'AOP_RR', { '*': DUPLO }, 2);
    amp('TL071 TL081 NE5534', 'AOP_RAPIDO', { '*': SIMPLES }, 1); amp('LM741 UA741 OP07 LM308 CA3140', 'AOP_1M', { '*': SIMPLES }, 1); amp('MCP6001 LMV321 TLV2371', 'AOP_RR', { 'SOT-23-5': 'OUT V- IN+ IN- V+', '*': SIMPLES }, 1); amp('TL074 TL084 TL064', 'AOP_RAPIDO', { '*': QUAD }, 4); amp('LM324 LM2902', 'LM358_CANAL', { '*': QUAD }, 4); amp('MCP6004 LMV324', 'AOP_RR', { '*': QUAD }, 4);
    sub('NE555 LM555 555 TLC555 SA555', 'LM555', 'Temporizador 555', { '*': 'GND TRIG OUT RESET CTRL THR DIS VCC' }, { ordem: 'GND TRIG OUT RESET CTRL THR DIS VCC', oscila: true }); sub('LM386', 'LM386', 'Amplificador de áudio LM386', { '*': 'G1 IN- IN+ GND OUT VS BYP G8' }, { ordem: 'G1 IN- IN+ GND OUT VS BYP G8' });
    sub('PC817 EL817 LTV817', 'PC817', 'Optoacoplador', { '*': 'A K E C' }, { ordem: 'A K E C' }); sub('ULN2003', 'ULN2003', 'Driver Darlington de 7 canais', { '*': 'IN1 IN2 IN3 IN4 IN5 IN6 IN7 GND COM OUT7 OUT6 OUT5 OUT4 OUT3 OUT2 OUT1' }, { ordem: 'IN1 IN2 IN3 IN4 IN5 IN6 IN7 GND COM OUT7 OUT6 OUT5 OUT4 OUT3 OUT2 OUT1' }); sub('CD4066 HEF4066', 'CD4066', 'Chave analógica quádrupla', { '*': 'A1 B1 B2 A2 C2 C3 VSS A3 B3 B4 A4 C4 C1 VDD' }, { ordem: 'A1 B1 B2 A2 C2 C3 VSS A3 B3 B4 A4 C4 C1 VDD' });
    const reg = (n, v, q, pin) => sub(n, 'REG_' + String(v).replace('.', 'V'), `Regulador de ${String(v).replace('.', ',')} V`, pin, { ordem: 'IN GND OUT', texto: modeloRegulador('REG_' + String(v).replace('.', 'V'), v, q), regulador: v });
    const R78 = { '*': 'IN GND OUT GND' }, R78L = { 'TO-92': 'OUT GND IN', 'SOT-89': 'OUT GND IN' }, R1117 = { '*': 'GND OUT IN OUT', 'TO-252': 'GND IN OUT', 'SOT-223': 'GND OUT IN OUT' };
    for (const v of [5, 6, 8, 9, 12, 15]) { const z = String(v).padStart(2, '0'); reg(`78${z} L78${z} LM78${z} 78M${z} UA78${z}`, v, 1.9, R78); reg(`78L${z}`, v, 1.7, R78L); }
    for (const [s, v] of [['3.3', 3.3], ['5.0', 5], ['1.8', 1.8], ['2.5', 2.5]]) reg(`AMS1117-${s} LM1117-${s} LD1117-${s}`, v, 1.1, R1117);
    return L;
})();
const _limpaPeca = s => String(s || '').toUpperCase().replace(/\s+/g, '').replace(/,/g, '.');
/** Acha a peça pelo texto (ignora sufixo do fabricante: LM358N, TL072CP, BC547B). */
function acharPeca(texto) { const s = _limpaPeca(texto); if (!s) return null; if (PECAS[s]) return PECAS[s]; const l = Object.keys(PECAS).filter(k => k.length > 3 && s.startsWith(k) && !/^\d/.test(s.slice(k.length))).sort((a, b) => b.length - a.length); return l[0] ? PECAS[l[0]] : null; }
/** Funções na ordem dos pinos para o encapsulamento. TO-252 dos reguladores/transistores: 1, 3 e aba = 1, 3 e 2. */
function pinosDaPeca(peca, encaps) {
    const e = String(encaps || '').replace(' aberto', ''), t = (peca.pinos[e] || peca.pinos['*']).split(' ');
    if (e === 'TO-252' && t.length >= 3) return { 1: t[0], 3: t[2], aba: t[1] };
    const o = {}; t.forEach((f, i) => { o[i + 1] = f; }); if (e === 'SOT-223') o.aba = t[3] || t[1]; else if (/^SOT-223|^TO-220|^SOT-89/.test(e)) delete o[4]; return o;
}
/** Função de um terminal: a corrigida à mão, ou a da peça. */
function funcaoDe(c, t) { if (t.func) return t.func; const p = /^[QU]$/.test(c.tipo) && acharPeca(c.valor); return p ? pinosDaPeca(p, c.fp && c.fp.nome)[t.nome] || '' : ''; }
if (typeof module !== 'undefined') module.exports = { PECAS, MODELOS_PLACA, acharPeca, pinosDaPeca, funcaoDe };
