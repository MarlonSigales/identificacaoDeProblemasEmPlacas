/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * IA (LLM): três conversas com formato fixo de resposta (JSON):
 *   1. placas-nos          confere os componentes e os nós vistos na foto (com o esquemático, se houver);
 *   2. placas-pedido       a partir do sintoma, diz quais medições fazer na placa com defeito;
 *   3. placas-diagnostico  compara a placa boa com a defeituosa e propõe a solução.
 * Dois caminhos: copiar o pedido para qualquer assistente (ChatGPT, Claude, Gemini…) e colar a resposta, ou enviar direto
 * com a chave de API de quem usa. A chave não entra no banco, no arquivo exportado nem na nuvem.
 */
'use strict';

const F_ = typeof module !== 'undefined' ? require('./pecas.js').funcaoDe : (c, t) => funcaoDe(c, t);
const D_ = typeof module !== 'undefined' ? require('./dados.js') : { comparar, nosComDC, textoRef, nomeNo, textoTerminais, TIPOS_MED, TIPOS_NO, TIPOS_COMP, formatar, numero };
const LISTA_TIPOS_MED = Object.entries(D_.TIPOS_MED).map(([k, t]) => `"${k}" = ${t.nome} (placa ${t.ligada ? 'ligada' : 'desligada'})`).join('; ');
const REGRA_JSON = 'Responda em português do Brasil **somente** com um bloco de código JSON válido, no formato abaixo, sem comentários dentro do JSON. Não invente medição, valor ou componente: o que não der para saber, diga que falta.';

const ficha = p => `- Placa: ${p.nome || 'sem nome'}${p.modelo ? `, modelo ${p.modelo}` : ''}${p.revisao ? `, revisão ${p.revisao}` : ''}
- Função: ${p.funcao || 'não informada'}
- Alimentação: ${p.alimentacao || 'não informada'}
- Cuidados: ${p.cuidados || 'nenhum informado'}`;
const tabelaNos = p => '| Nó | Tipo | Tensão contínua de referência (contra GND) | Terminais ligados | Observação |\n|---|---|---|---|---|\n' + p.nos.map(n => `| ${n.nome} | ${D_.TIPOS_NO[n.tipo]} | ${n.tipo === 'terra' ? '0 V' : D_.numero(n.vcc) == null ? '—' : D_.formatar(D_.numero(n.vcc), 'V')} | ${D_.textoTerminais(p, n.id) || 'ilha sem componente'} | ${n.nota || ''} |`).join('\n');
const tabelaComp = p => '| Componente | Tipo | Valor | Ligações |\n|---|---|---|---|\n' + p.componentes.map(c => `| ${c.ref} | ${D_.TIPOS_COMP[c.tipo]} | ${c.valor || '?'} | ${c.terminais.map(t => `${t.nome}${F_(c, t) ? ` (${F_(c, t)})` : ''}→${D_.nomeNo(p, t.no)}`).join(', ')} |`).join('\n');
/** Tensões estimadas pela simulação SPICE (só o resumo guardado). */
const tabelaSim = p => { const s = p.sim; if (!s || !Object.keys(s.nos).length) return ''; const f = (v, u) => (v == null ? '—' : D_.formatar(v, u)); return `\n## Simulação SPICE da placa (estimativa pelo netlist lido da foto; não é medição)\n${(p.fontes || []).map(x => `- ${x.tipo === 'dc' ? `Alimentação ${x.v} V` : x.tipo === 'carga' ? `Carga ${x.v} Ω` : `Sinal ${x.forma}, ${x.amp} V de pico, ${x.freq} Hz`}: ${D_.nomeNo(p, x.pos)} contra ${D_.nomeNo(p, x.neg)}`).join('\n')}\n${s.faltam.length ? '- Fora da simulação: ' + s.faltam.join('; ') + '\n' : ''}\n| Nó | Vpp | Tensão média | Ganho desde a entrada |\n|---|---|---|---|\n${p.nos.filter(n => s.nos[n.id]).map(n => { const x = s.nos[n.id]; return `| ${n.nome} | ${f(x.vpp, 'V')} | ${f(x.vmed, 'V')} | ${x.ganho == null ? '—' : D_.formatar(x.ganho)} |`; }).join('\n')}\n`; };
const valores = m => D_.TIPOS_MED[m.tipo].campos.filter(([k]) => m.valores[k] != null && m.valores[k] !== '').map(([k, r, u]) => `${r} = ${D_.formatar(D_.numero(m.valores[k]), u)}`).join('; ');
const linhaMed = (p, m, i, pref) => `| ${pref}${i + 1} | ${D_.nomeNo(p, m.no)} | ${D_.TIPOS_MED[m.tipo].nome} | ${D_.textoRef(p, m.ref)} | ${m.condicao || '—'} | ${valores(m) || '—'} | ${m.escala || '—'} | ${m.imagem ? `imagem ${pref}${i + 1}` : '—'} | ${m.nota || ''} |`;
const CAB_MED = '| Nº | Nó | Tipo | Referência (ponta preta) | Condição | Valores | Escala | Print | Observação |\n|---|---|---|---|---|---|---|---|---|\n';
const casosAnteriores = (casos, atual) => { const r = casos.filter(c => c.situacao === 'resolvido' && c.causaReal && (!atual || c.id !== atual.id)); return r.length ? '\n## Defeitos já confirmados neste modelo\n' + r.slice(-12).map(c => `- Sintoma: ${c.sintoma || '—'} → causa: ${c.causaReal}${c.reparo ? `; reparo: ${c.reparo}` : ''}`).join('\n') + '\n' : ''; };

const FORMATO_MEDICOES = `[
    { "ordem": 1, "no": "nome exato do nó", "tipo": "osc | tensao | tensao_ca | diodo | resistencia | corrente", "referencia": "nome exato do nó onde fica a ponta preta", "condicao": "igual à da medição boa, se houver", "motivo": "o que esta medição separa", "esperado": "valor ou forma de onda na placa boa", "se_diferente": "o que concluir" }
  ]`;

/** 1. Conferência dos componentes e nós. Coordenadas em milésimos da largura e da altura da frente endireitada. */
function promptNos(p) {
    const k = v => Math.round(v), X = x => k(x / p.largura * 1000), Y = y => k(y / p.altura * 1000);
    const lista = { componentes: p.componentes.map(c => ({ id: c.id, ref: c.ref, tipo: c.tipo, valor: c.valor, encapsulamento: c.fp ? c.fp.nome : undefined, lado: c.lado, terminais: c.terminais.map(t => ({ nome: t.nome, x: X(t.x), y: Y(t.y), lado: t.lado, no: D_.nomeNo(p, t.no) })) })), nos: p.nos.map(n => ({ nome: n.nome, tipo: n.tipo })) };
    return `# Conferir componentes e nós de uma placa eletrônica
${ficha(p)}

Imagens anexadas: \`frente\` e \`verso\` (fotos endireitadas), \`frente-marcada\` e \`verso-marcado\` (com o que o programa achou)${p.esquematicos.length ? ' e o esquemático' : ''}.
Coordenadas: x de 0 a 1000 da esquerda para a direita e y de 0 a 1000 de cima para baixo, **sempre como visto pela frente**, inclusive os pontos do verso (o verso é fotografado espelhado${p.viradaPor === 'cima' ? ' de cima para baixo' : ' na horizontal'}).

O programa achou isto sozinho e pode ter errado:
\`\`\`json
${JSON.stringify(lista)}
\`\`\`

Tarefa:
1. Corrija tipo, referência (use a serigrafia ou o esquemático) e valor dos componentes; inclua os resistores, capacitores, diodos, transistores e CIs que faltam; tire o que não é componente.
2. Corrija os nós seguindo as trilhas dos dois lados e as vias${p.esquematicos.length ? '; **o esquemático manda** quando discordar da foto' : ''}. Dois terminais no mesmo nó têm o mesmo nome de nó. Trilha que troca de camada numa via, passa por um jumper ou resistor de 0 Ω, ou segue em linha reta por baixo de um componente sem cruzar pad nem ilha continua sendo o mesmo nó.
3. Dê nomes úteis aos nós (GND, +5V, VRET…). Mantenha o \`id\` dos componentes que continuam.
4. Em transistores e CIs, "valor" é o código da peça (BC547, TL072…), "encapsulamento" é SOT-23, SOIC-8, DIP-8, TO-92… e o nome do terminal é o **número do pino** (confira a marca do pino 1). Em diodos, os terminais são A e K.

${REGRA_JSON}
\`\`\`json
{ "formato": "placas-nos",
  "componentes": [ { "id": "id recebido ou vazio se for novo", "ref": "R1", "tipo": "R | C | D | L | Q | U | J | F | W (jumper, fio ou 0 Ω) | X", "valor": "10k", "encapsulamento": "só em Q e U", "lado": "frente | verso", "terminais": [ { "nome": "1", "x": 0, "y": 0, "lado": "frente | verso", "no": "GND" } ] } ],
  "nos": [ { "nome": "GND", "tipo": "terra | alimentacao | sinal", "nota": "" } ],
  "duvidas": [ "o que conferir com o multímetro em continuidade" ] }
\`\`\``;
}

/** 2. Quais medições fazer na placa com defeito. */
function promptPedido(p, caso, casos = []) {
    return `# Que medições fazer para achar o defeito de uma placa
Você é um técnico experiente em reparo de placas. Tenho uma placa **boa** já medida e uma placa igual **com defeito**. Diga o que medir na placa com defeito, na ordem que acha a causa com menos medições.

## Placa
${ficha(p)}

## Placa com defeito
- Identificação: ${caso.identificacao || 'não informada'}
- Sintoma: ${caso.sintoma || 'não informado'}
- O que já foi feito: ${caso.historico || 'nada informado'}
${casosAnteriores(casos, caso)}
## Componentes
${tabelaComp(p)}

## Nós
${tabelaNos(p)}

## Medições da placa boa
${p.medicoes.length ? CAB_MED + p.medicoes.map((m, i) => linhaMed(p, m, i, 'B')).join('\n') : 'Nenhuma ainda.'}
${tabelaSim(p)}${caso.medicoes.length ? `\n## Já medido na placa com defeito\n${CAB_MED + caso.medicoes.map((m, i) => linhaMed(p, m, i, 'T')).join('\n')}\n` : ''}
## Regras
- Comece pelo que é seguro e com a placa desligada (curto na alimentação, fusível, diodos) e depois passe às alimentações e aos sinais.
- **Prefira os nós, a referência e a condição que já têm medição boa**, para dar para comparar. A tensão contínua de referência do nó também serve de comparação. Se pedir um nó sem nenhuma das duas, escreva no "motivo" que falta a medição da placa boa.
- Tipos de medição: ${LISTA_TIPOS_MED}.
- De 3 a 10 medições. Use só nomes de nós da tabela.
- Em "seguranca", avise sobre rede elétrica, capacitores carregados e a garra de terra do osciloscópio, quando for o caso desta placa.

${REGRA_JSON}
\`\`\`json
{ "formato": "placas-pedido",
  "hipoteses": [ { "causa": "", "componentes": ["D1"], "probabilidade": "alta | média | baixa", "porque": "" } ],
  "seguranca": [ "" ],
  "medicoes": ${FORMATO_MEDICOES} }
\`\`\``;
}

/** 3. Comparação e solução. */
function promptDiagnostico(p, caso, casos = []) {
    const st = { igual: 'dentro da tolerância', diferente: '**FORA**', imagem: 'comparar os prints', 'sem-valor': 'sem valor', 'sem-referencia': 'sem medição boa' };
    const comp = caso.medicoes.map((m, i) => { const r = D_.comparar(p, m), b = r.boa ? p.medicoes.indexOf(r.boa) + 1 : 0; return `| T${i + 1} | ${b ? 'B' + b : r.boa ? 'tensão de referência do nó' : '—'} | ${D_.nomeNo(p, m.no)} | ${r.campos.map(c => `${c.rot}: boa ${D_.formatar(c.boa, c.un)} × teste ${D_.formatar(c.medida, c.un)}${c.desvio == null ? '' : ` (${c.desvio === Infinity ? 'aberto/fechado' : (c.desvio > 0 ? '+' : '') + Math.round(c.desvio) + ' %'})`}`).join('; ') || '—'} | ${st[r.situacao]} |`; }).join('\n');
    const usadas = new Set(caso.medicoes.map(m => { const b = D_.comparar(p, m).boa; return b && b.id; }));
    return `# Diagnóstico de uma placa por comparação com uma placa boa
Você é um técnico experiente em reparo de placas. Compare as medições da placa **boa** (B) com as da placa **com defeito** (T), inclusive as formas de onda dos prints anexados, e proponha a solução.

## Placa
${ficha(p)}

## Placa com defeito
- Identificação: ${caso.identificacao || 'não informada'}
- Sintoma: ${caso.sintoma || 'não informado'}
- O que já foi feito: ${caso.historico || 'nada informado'}
${casosAnteriores(casos, caso)}
## Componentes
${tabelaComp(p)}

## Nós
${tabelaNos(p)}

## Medições da placa boa
${CAB_MED + p.medicoes.map((m, i) => linhaMed(p, m, i, 'B') + (usadas.has(m.id) ? '' : ' (não medida na placa com defeito)')).join('\n')}

## Medições da placa com defeito
${CAB_MED + caso.medicoes.map((m, i) => linhaMed(p, m, i, 'T')).join('\n')}

## Comparação já calculada
| Teste | Boa | Nó | Valores | Resultado |
|---|---|---|---|---|
${comp}
${tabelaSim(p)}${caso.pedido && caso.pedido.hipoteses.length ? '\n## Hipóteses levantadas antes de medir\n' + caso.pedido.hipoteses.map(h => `- ${h.causa} (${h.probabilidade})`).join('\n') + '\n' : ''}
## Como pensar
- Leia nos prints a forma, o período, a amplitude e o nível médio, usando V/div e s/div; confira se batem com os valores digitados e avise se não baterem.
- Siga a energia e o sinal pelos nós: a causa costuma estar no **primeiro** ponto errado do caminho, não no último.
- Cite as medições (T1, B3…) como evidência de cada suspeito. Considere também solda fria, trilha aberta e erro de medição.
- Se os dados não fecham uma causa, diga isso, baixe a confiança e peça medições em "medicoes_confirmacao" (mesmos nomes de nós; tipos: ${LISTA_TIPOS_MED}).

${REGRA_JSON}
\`\`\`json
{ "formato": "placas-diagnostico",
  "resumo": "o que está errado, em 1 a 3 frases",
  "causa_provavel": "",
  "confianca": 0,
  "suspeitos": [ { "componente": "D2", "defeito": "aberto", "probabilidade": 0, "evidencia": "T2 × B2: …", "como_confirmar": "" } ],
  "solucao": [ "passo do reparo" ],
  "depois_do_reparo": [ "o que medir para confirmar que ficou boa" ],
  "seguranca": [ "" ],
  "medicoes_confirmacao": ${FORMATO_MEDICOES},
  "falta": [ "informação que mudaria a conclusão" ] }
\`\`\`
"confianca" e "probabilidade" em % (0 a 100).`;
}

// ---------------------------------------------------------------- leitura das respostas
/** Acha o JSON do formato pedido dentro da resposta (com ou sem bloco de código e texto em volta). */
function acharJson(texto, formato) {
    const s = String(texto || '').replace(/[\u201c\u201d]/g, '"'); let erro = null;
    for (let i = s.indexOf('{'); i >= 0; i = s.indexOf('{', i + 1)) {
        let n = 0, str = false, esc = false;
        for (let j = i; j < s.length; j++) {
            const c = s[j];
            if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
            if (c === '"') str = true; else if (c === '{') n++; else if (c === '}' && --n === 0) {
                const t = s.slice(i, j + 1);
                for (const v of [t, t.replace(/,\s*([}\]])/g, '$1')]) try { const o = JSON.parse(v); if (o && o.formato === formato) return o; break; } catch (e) { erro = e; }
                break;
            }
        }
    }
    throw new Error(/\{/.test(s) ? `A resposta não traz o formato "${formato}"${erro ? ' ou o JSON veio com erro' : ''}. Peça para a IA repetir só o JSON completo.` : 'Não achei JSON na resposta. Cole a resposta inteira da IA.');
}
const tx = v => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)).trim();
const ls = v => (Array.isArray(v) ? v : v ? [v] : []);
const pc = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? Math.max(0, Math.min(100, Math.round(n > 0 && n < 1 ? n * 100 : n))) : null; };
const chave = s => tx(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/^NO\s+/, '').replace(/[\s_-]+/g, '');
const acharNo = (p, nome) => { if (!tx(nome)) return null; const k = chave(nome); return p.nos.find(n => n.nome === nome) || p.nos.find(n => n.id === nome) || p.nos.find(n => chave(n.nome) === k) || (/^(GND|TERRA|0V|MASSA)$/.test(k) && p.nos.find(n => n.tipo === 'terra')) || p.nos.find(n => D_.textoTerminais(p, n.id).split(', ').some(t => t && chave(t) === k)) || null; };

function lerMedicoes(p, v) {
    return ls(v).map((m, i) => {
        if (!m || typeof m !== 'object') return null; const n = acharNo(p, m.no), r = acharNo(p, m.ref && m.ref.no ? m.ref.no : m.referencia), t = D_.TIPOS_MED[m.tipo] ? m.tipo : /osc|onda/i.test(m.tipo) ? 'osc' : /altern|ca\b/i.test(m.tipo) ? 'tensao_ca' : /diodo/i.test(m.tipo) ? 'diodo' : /resist|contin(uidade)/i.test(m.tipo) ? 'resistencia' : /corrente/i.test(m.tipo) ? 'corrente' : 'tensao';
        return { id: tx(m.id).replace(/[^\w-]/g, '') || 'q' + (i + 1), ordem: +m.ordem || i + 1, no: n ? n.id : '', noTexto: tx(m.noTexto || m.no), tipo: t, ref: { no: r ? r.id : '', texto: r ? '' : tx(m.ref ? m.ref.texto : m.referencia), vcc: r || !m.ref ? '' : tx(m.ref.vcc), x: null, y: null, lado: '' }, condicao: tx(m.condicao), motivo: tx(m.motivo), esperado: tx(m.esperado), se_diferente: tx(m.se_diferente) };
    }).filter(Boolean).sort((a, b) => a.ordem - b.ordem);
}
function lerPedido(p, o) {
    if (typeof o === 'string') o = acharJson(o, 'placas-pedido');
    const r = { formato: 'placas-pedido', origem: tx(o.origem) || 'ia', em: tx(o.em) || new Date().toISOString(), hipoteses: ls(o.hipoteses).map(h => ({ causa: tx(h && h.causa), componentes: ls(h && h.componentes).map(tx), probabilidade: tx(h && h.probabilidade), porque: tx(h && h.porque) })).filter(h => h.causa), seguranca: ls(o.seguranca).map(tx).filter(Boolean), medicoes: lerMedicoes(p, o.medicoes) };
    if (!r.medicoes.length) throw new Error('A resposta não pediu nenhuma medição.');
    return r;
}
function lerDiagnostico(p, o) {
    if (typeof o === 'string') o = acharJson(o, 'placas-diagnostico');
    const r = { formato: 'placas-diagnostico', origem: tx(o.origem) || 'ia', em: tx(o.em) || new Date().toISOString(), resumo: tx(o.resumo), causa_provavel: tx(o.causa_provavel), confianca: pc(o.confianca),
        suspeitos: ls(o.suspeitos).filter(s => s && typeof s === 'object').map(s => ({ componente: tx(s.componente), defeito: tx(s.defeito), probabilidade: pc(s.probabilidade), evidencia: tx(s.evidencia), como_confirmar: tx(s.como_confirmar) })).sort((a, b) => (b.probabilidade || 0) - (a.probabilidade || 0)),
        solucao: ls(o.solucao).map(tx).filter(Boolean), depois_do_reparo: ls(o.depois_do_reparo).map(tx).filter(Boolean), seguranca: ls(o.seguranca).map(tx).filter(Boolean), medicoes_confirmacao: lerMedicoes(p, o.medicoes_confirmacao), falta: ls(o.falta).map(tx).filter(Boolean) };
    if (!r.resumo && !r.causa_provavel) throw new Error('A resposta veio sem resumo e sem causa provável.');
    return r;
}

/** Aplica a conferência da IA. Nós com o mesmo nome mantêm o id (e as medições). Devolve o que mudou e as dúvidas. */
function aplicarNos(p, texto, uidFn) {
    const o = acharJson(texto, 'placas-nos'), comps = ls(o.componentes).filter(c => c && ls(c.terminais).length); if (!comps.length) throw new Error('A resposta veio sem componentes.');
    const lado = v => (/verso|tr[aá]s/i.test(v) ? 'verso' : 'frente'), antes = p.componentes.length, porId = new Map(p.componentes.map(c => [c.id, c])), votos = new Map();
    // liga o nome novo do nó ao nó antigo que tem mais terminais em comum
    comps.forEach(c => { const v = porId.get(c.id); if (v) ls(c.terminais).forEach((t, i) => { const a = v.terminais.find(q => q.nome === tx(t.nome)) || v.terminais[i]; if (a && tx(t.no)) { const k = tx(t.no) + '\u0000' + a.no; votos.set(k, (votos.get(k) || 0) + 1); } }); });
    const nos = new Map(), usados = new Set(), info = new Map(ls(o.nos).filter(Boolean).map(n => [tx(n.nome), n]));
    const nomes = [...new Set([...comps.flatMap(c => ls(c.terminais).map(t => tx(t.no))), ...info.keys()])].filter(Boolean);
    const criar = (nome, v) => { const i = info.get(nome) || {}; if (v) usados.add(v.id); nos.set(nome, { id: v ? v.id : uidFn('n'), nome, tipo: D_.TIPOS_NO[i.tipo] ? i.tipo : v ? v.tipo : /^(gnd|terra|0v)$/i.test(nome) ? 'terra' : 'sinal', nota: tx(i.nota) || (v ? v.nota : ''), pontos: v ? v.pontos : [], vcc: v ? v.vcc || '' : '', vccTol: v ? v.vccTol || '' : '' }); };
    nomes.forEach(n => { const v = p.nos.find(x => x.nome === n); if (v) criar(n, v); });
    [...votos.entries()].sort((a, b) => b[1] - a[1]).forEach(([k]) => { const [n, id] = k.split('\u0000'); if (!nos.has(n) && !usados.has(id)) criar(n, p.nos.find(x => x.id === id)); });
    nomes.forEach(n => { if (!nos.has(n)) criar(n, null); });
    const lim = (v, m) => Math.max(0, Math.min(m, (parseFloat(v) || 0) / 1000 * m));
    const novos = comps.map(c => {
        const v = porId.get(c.id), ts = ls(c.terminais).map((t, i) => { const a = v && (v.terminais.find(q => q.nome === tx(t.nome)) || v.terminais[i]), x = lim(t.x, p.largura), y = lim(t.y, p.altura), n = nos.get(tx(t.no)) || (criar('?' + tx(c.ref) + '.' + (i + 1), null), nos.get('?' + tx(c.ref) + '.' + (i + 1)));
            const perto = a && a.nome === (tx(t.nome) || a.nome) && Math.hypot(a.x - x, a.y - y) < p.largura * 0.02; return { nome: tx(t.nome) || String(i + 1), x: perto ? a.x : x, y: perto ? a.y : y, lado: perto ? a.lado : lado(tx(t.lado) || tx(c.lado)), no: n.id, func: a && a.nome === tx(t.nome) ? a.func : undefined }; });
        const xs = ts.map(t => t.x), ys = ts.map(t => t.y), f = p.largura * 0.01, cx = v || { x: Math.min(...xs) - f, y: Math.min(...ys) - f, w: Math.max(...xs) - Math.min(...xs) + 2 * f, h: Math.max(...ys) - Math.min(...ys) + 2 * f };
        return { id: v ? v.id : uidFn('k'), ref: tx(c.ref) || '?', tipo: D_.TIPOS_COMP[c.tipo] ? c.tipo : 'X', valor: tx(c.valor), lado: lado(c.lado), x: cx.x, y: cx.y, w: cx.w, h: cx.h, confianca: 0.9, conferido: false, curso: v ? v.curso : undefined, fp: v ? v.fp : null, encaps: tx(c.encapsulamento), terminais: ts };
    });
    const medidos = new Set(p.medicoes.flatMap(m => [m.no, m.ref.no]));
    p.nos.forEach(n => { if (!usados.has(n.id) && (medidos.has(n.id) || D_.numero(n.vcc) != null || (n.pontos || []).length)) nos.set('\u0000' + n.id, n); });
    p.componentes = novos; p.nos = [...nos.values()];
    return { antes, depois: novos.length, nos: p.nos.length, duvidas: ls(o.duvidas).map(tx).filter(Boolean) };
}

/** Sem IA: mede tudo que tem medição boa, primeiro com a placa desligada, depois alimentação e por fim sinais. */
function pedidoBasico(p) {
    const peso = m => { const n = p.nos.find(x => x.id === m.no) || {}; return (D_.TIPOS_MED[m.tipo].ligada ? 10 : 0) + (n.tipo === 'alimentacao' ? 0 : 1); };
    const gnd = p.nos.find(n => n.tipo === 'terra'), extra = D_.nosComDC(p).filter(n => !p.medicoes.some(m => m.no === n.id && m.tipo === 'tensao')).map(n => ({ no: n.id, tipo: 'tensao', ref: { no: gnd ? gnd.id : '', texto: gnd ? '' : 'GND', vcc: gnd ? '' : '0', x: null, y: null, lado: '' }, condicao: 'Ligada', valores: { v: n.vcc } }));
    const ord = [...p.medicoes, ...extra].map((m, i) => ({ m, i })).sort((a, b) => peso(a.m) - peso(b.m) || a.i - b.i);
    return { formato: 'placas-pedido', origem: 'basico', em: new Date().toISOString(), hipoteses: [], seguranca: [], medicoes: ord.map(({ m }, i) => ({ id: 'q' + (i + 1), ordem: i + 1, no: m.no, noTexto: D_.nomeNo(p, m.no), tipo: m.tipo, ref: Object.assign({}, m.ref), condicao: m.condicao, boaId: m.id || '', motivo: m.id ? 'Comparar com a placa boa.' : 'Comparar com a tensão contínua de referência.', esperado: valores(m), se_diferente: '' })) };
}

// ---------------------------------------------------------------- envio direto (chave de quem usa)
const PROVEDORES = {
    anthropic: { nome: 'Anthropic (Claude)', url: 'https://api.anthropic.com/v1', modelo: 'claude-opus-5-6' },
    openai: { nome: 'Compatível com OpenAI (OpenAI, Gemini, OpenRouter, Ollama…)', url: 'https://api.openai.com/v1', modelo: '' }
};
/** cfg: { provedor, url, modelo, chave }; imagens: [{ nome, tipo, base64 }] */
async function enviarIA(cfg, prompt, imagens, sinal) {
    const base = String(cfg.url || PROVEDORES[cfg.provedor].url).replace(/\/+$/, '');
    if (!/^https:\/\//.test(base) && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(base)) throw new Error('O endereço da API precisa ser https (ou localhost).');
    if (!cfg.modelo) throw new Error('Informe o nome do modelo.');
    const partes = [], cab = { 'content-type': 'application/json' }; let url, corpo;
    if (cfg.provedor === 'anthropic') {
        imagens.forEach(i => partes.push({ type: 'text', text: 'Imagem ' + i.nome + ':' }, { type: 'image', source: { type: 'base64', media_type: i.tipo, data: i.base64 } })); partes.push({ type: 'text', text: prompt });
        Object.assign(cab, { 'x-api-key': cfg.chave, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }); url = base + '/messages'; corpo = { model: cfg.modelo, max_tokens: 16000, messages: [{ role: 'user', content: partes }] };
    } else {
        imagens.forEach(i => partes.push({ type: 'text', text: 'Imagem ' + i.nome + ':' }, { type: 'image_url', image_url: { url: `data:${i.tipo};base64,${i.base64}` } })); partes.push({ type: 'text', text: prompt });
        if (cfg.chave) cab.authorization = 'Bearer ' + cfg.chave; url = base + '/chat/completions'; corpo = { model: cfg.modelo, messages: [{ role: 'user', content: partes }] };
    }
    let r; try { r = await fetch(url, { method: 'POST', headers: cab, body: JSON.stringify(corpo), signal: sinal }); } catch (e) { if (e.name === 'AbortError') throw new Error('Envio cancelado.'); throw new Error('Não consegui falar com a API (internet, endereço ou bloqueio do navegador). Use "Copiar o pedido".'); }
    const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) { /* texto puro */ }
    if (!r.ok) { const m = (j.error && (j.error.message || j.error)) || t.slice(0, 200); throw new Error(r.status === 401 || r.status === 403 ? 'A API recusou a chave: ' + m : `A API respondeu ${r.status}: ${m}`); }
    const cortou = j.stop_reason === 'max_tokens' || (j.choices && j.choices[0] && j.choices[0].finish_reason === 'length'); if (cortou) throw new Error('A resposta da IA foi cortada por tamanho. Tente outro modelo.');
    const s = cfg.provedor === 'anthropic' ? ls(j.content).filter(c => c.type === 'text').map(c => c.text).join('\n') : j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    if (!s) throw new Error('A API respondeu sem texto.'); return s;
}

if (typeof module !== 'undefined') module.exports = { promptNos, promptPedido, promptDiagnostico, acharJson, lerPedido, lerDiagnostico, aplicarNos, pedidoBasico, enviarIA, acharNo, PROVEDORES };
