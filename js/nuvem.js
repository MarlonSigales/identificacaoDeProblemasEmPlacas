/**
 * © 2026 Identificação de Problemas em Placas — Marlon Soares Sigales. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização do autor (ver LICENSE).
 *
 * NUVEM DA EQUIPE (MEGA), no mesmo esquema do Sistema de Projeto Conceitual: a conta é da equipe, só entra quem tem a senha,
 * nada fica público e não há servidor nosso.
 *   IdentificacaoDeProblemasEmPlacas/Placas/<nome>-<id>/<data>.json   (placa, casos e imagens; guarda as 5 últimas versões)
 * A senha fica com o gerenciador de senhas do navegador. Biblioteca: megajs (MIT), em lib/, carregada só quando se usa a nuvem.
 */
'use strict';

const NUVEM = { pastaRaiz: 'IdentificacaoDeProblemasEmPlacas', storage: null, email: '', conectando: null };

function nuvemConectada() { return !!NUVEM.storage; }
function emailLembrado() { try { return localStorage.getItem('placas_nuvem_email') || ''; } catch (e) { return ''; } }

async function carregarMega() {
    if (typeof mega === 'undefined') await carregarScript('lib/megajs.umd.js');
    if (typeof mega === 'undefined' || !mega.Storage) throw new Error('Não consegui carregar o acesso ao MEGA.');
    return mega;
}

/** Entra na conta da equipe. */
async function nuvemEntrar(email, senha) {
    const M = await carregarMega();
    const st = new M.Storage({ email, password: senha, userAgent: 'IdentificacaoDeProblemasEmPlacas/1.0', keepalive: false });
    try { await st.ready; }
    catch (e) { throw new Error(/EBLOCKED|ENOENT|EKEY|-9|-16|password|senha/i.test(String(e && e.message)) ? 'E-mail ou senha da nuvem não conferem.' : 'O MEGA recusou a entrada: ' + (e && e.message || e)); }
    NUVEM.storage = st; NUVEM.email = email;
    try { localStorage.setItem('placas_nuvem_email', email); } catch (e) { /* ok */ }
    return st;
}

function nuvemSair() {
    try { if (NUVEM.storage && NUVEM.storage.close) NUVEM.storage.close(); } catch (e) { /* ok */ }
    NUVEM.storage = null; NUVEM.email = '';
    try { localStorage.removeItem('placas_nuvem_email'); } catch (e) { /* ok */ }
    try { if (navigator.credentials && navigator.credentials.preventSilentAccess) { const r = navigator.credentials.preventSilentAccess(); if (r && r.catch) r.catch(() => {}); } } catch (e) { /* ok */ }
}

/** Pede ao navegador a senha guardada (Chrome/Edge); nos outros, o formulário é preenchido pelo próprio navegador. */
async function senhaDoNavegador() {
    try {
        if (!window.PasswordCredential || !navigator.credentials) return null;
        const c = await navigator.credentials.get({ password: true, mediation: 'optional' });
        return c && c.password ? { email: c.id, senha: c.password } : null;
    } catch (e) { return null; }
}
async function guardarNoNavegador(email, senha) {
    try { if (window.PasswordCredential && navigator.credentials) await navigator.credentials.store(new PasswordCredential({ id: email, password: senha, name: 'Nuvem da equipe (MEGA)' })); } catch (e) { /* o navegador oferece pelo formulário */ }
}

/** Garante a conexão: usa a senha guardada pelo navegador; se não houver, abre o formulário de entrada. */
async function nuvemGarantir() {
    if (NUVEM.storage) return NUVEM.storage;
    if (NUVEM.conectando) return NUVEM.conectando;
    NUVEM.conectando = (async () => {
        const g = await senhaDoNavegador();
        if (g) { try { return await nuvemEntrar(g.email, g.senha); } catch (e) { /* senha mudou: pede de novo */ } }
        return formularioEntrada();
    })();
    try { return await NUVEM.conectando; } finally { NUVEM.conectando = null; }
}

function formularioEntrada() {
    return new Promise((resolve, reject) => {
        const fundo = document.createElement('div');
        fundo.className = 'esb-fundo';
        fundo.innerHTML = `<form class="esb-janela nuvem-form" method="post" action="#" autocomplete="on">
            <h2>${icone('nuvem')} Nuvem da equipe (MEGA)</h2>
            <p class="nota">Entre com a conta MEGA <b>da equipe</b>. Só quem tem esta senha vê o banco de placas. O navegador vai oferecer para lembrar a senha.</p>
            <label>E-mail da conta <input type="email" name="username" autocomplete="username" required value="${esc(emailLembrado())}"></label>
            <label>Senha <input type="password" name="password" autocomplete="current-password" required></label>
            <p class="nuvem-erro" role="alert"></p>
            <div class="esb-rodape">
                <button type="button" class="btn btn-secondary" data-n="cancelar">Cancelar</button>
                <button type="submit" class="btn btn-primary">Entrar</button>
            </div>
            <p class="nota">Não tem conta? Crie uma conta grátis em mega.io com um e-mail da equipe, baixe a chave de recuperação e passe a senha só para quem é da equipe. Quando alguém sair, troque a senha.</p>
            ${htmlPorQueMega()}
        </form>`;
        document.body.appendChild(fundo);
        const form = fundo.querySelector('form'), erro = fundo.querySelector('.nuvem-erro');
        (form.username.value ? form.password : form.username).focus();
        const fechar = () => fundo.remove();
        fundo.querySelector('[data-n=cancelar]').addEventListener('click', () => { fechar(); reject(new Error('Entrada na nuvem cancelada.')); });
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const email = form.username.value.trim(), senha = form.password.value;
            erro.textContent = 'Entrando…';
            form.querySelector('[type=submit]').disabled = true;
            try {
                const st = await nuvemEntrar(email, senha);
                await guardarNoNavegador(email, senha);
                fechar(); resolve(st);
            } catch (er) { erro.textContent = er.message; form.querySelector('[type=submit]').disabled = false; }
        });
    });
}

// ---------------------------------------------------------------- pastas e arquivos

const filhosDe = pasta => (pasta && pasta.children) || [];
/**
 * Pasta pelo nome: usa a que existe; se duas chamadas pedirem a mesma pasta ao mesmo tempo, cria uma só
 * (antes, salvamentos simultâneos criavam pastas repetidas com o mesmo nome).
 */
const CRIANDO_PASTA = new Map();
async function pasta(mae, nome) {
    const ja = filhosDe(mae).find(f => f.directory && f.name === nome);
    if (ja) return ja;
    const chave = mae, porNome = CRIANDO_PASTA.get(chave) || new Map();
    CRIANDO_PASTA.set(chave, porNome);
    if (porNome.has(nome)) return porNome.get(nome);
    const pr = (async () => { try { return await mae.mkdir(nome); } finally { setTimeout(() => porNome.delete(nome), 2000); } })();
    porNome.set(nome, pr);
    return pr;
}
/** Uma operação de gravação na nuvem por vez. */
let filaNuvem = Promise.resolve();
function naFilaNuvem(f) { const r = filaNuvem.then(f, f); filaNuvem = r.catch(() => {}); return r; }
async function pastaPlacas() { const st = await nuvemGarantir(); return pasta(await pasta(st.root, NUVEM.pastaRaiz), 'Placas'); }
async function enviar(pastaDestino, nome, blob) {
    const dados = new Uint8Array(await blob.arrayBuffer());
    const up = pastaDestino.upload({ name: nome, size: dados.length }, dados);
    return up.complete;
}
async function baixar(arquivo) {
    const b = await arquivo.downloadBuffer();
    return new Blob([b]);
}
/** Envia as placas. A versão da nuvem mais nova que a daqui não é sobrescrita: vira aviso para trazer antes. */
function enviarBanco(pacotes) {
    return naFilaNuvem(async () => {
        const raiz = await pastaPlacas(), r = { enviadas: 0, iguais: 0, maisNovas: [] };
        for (const { id, nome, quando, blob } of pacotes) {
            const nova = `${nomeSeguro(nome)}-${id}`; let dir = filhosDe(raiz).find(f => f.directory && f.name.endsWith('-' + id));
            if (!dir) dir = await pasta(raiz, nova);
            const vs = versoesDe(dir), carimbo = quando.replace(/[:.]/g, '-');
            if (vs[0] && vs[0].name === carimbo + '.json') { r.iguais++; continue; }
            if (vs[0] && vs[0].name > carimbo + '.json') { r.maisNovas.push(nome); continue; }
            await enviar(dir, carimbo + '.json', await blob()); r.enviadas++;
            for (const v of vs.slice(4)) { try { await v.delete(true); } catch (e) { /* fica */ } }
        }
        return r;
    });
}
const versoesDe = dir => filhosDe(dir).filter(f => !f.directory && /\.json$/i.test(f.name)).sort((a, b) => (a.name < b.name ? 1 : -1));
/** Versão mais nova de cada placa: [{ nome, quando (nome do arquivo), arquivo }] */
async function listarNuvem() { return filhosDe(await pastaPlacas()).filter(f => f.directory).map(d => ({ nome: d.name, id: d.name.split('-').pop(), v: versoesDe(d)[0] })).filter(x => x.v).map(x => ({ nome: x.nome, id: x.id, quando: x.v.name.replace(/\.json$/i, ''), arquivo: x.v })); }

/** Balão "Por que o MEGA?": motivo da escolha e cuidados (termos de uso conforme o conhecimento de out/2026; podem mudar). */
function htmlPorQueMega() {
    return `<details class="balao-info"><summary title="Por que usamos o MEGA?">Por que o MEGA?</summary><div class="balao-info-corpo">
        <p><b>Os arquivos continuam seus.</b> Nos termos de uso do Google Drive, OneDrive, Dropbox e MEGA você mantém a propriedade e só dá uma licença para o serviço guardar e processar os arquivos.</p>
        <p><b>A diferença é quem consegue ler.</b> Google Drive, OneDrive e Dropbox criptografam, mas guardam a chave: tecnicamente podem ler o conteúdo (para procurar vírus e material ilegal, aplicar as regras de uso ou atender ordem judicial). No MEGA a criptografia é de ponta a ponta: a chave vem da senha da equipe e o MEGA não consegue ler os arquivos nem os nomes deles — é uma limitação técnica, não só uma promessa.</p>
        <p><b>O que o MEGA ainda vê:</b> o e-mail da conta, o endereço de acesso (IP), o espaço usado e quando os arquivos foram enviados; isso pode ser entregue por ordem judicial.</p>
        <p><b>Cuidados:</b></p>
        <ul>
            <li>Perdeu a senha sem a chave de recuperação, perdeu os dados (o MEGA não consegue recuperar). Ao criar a conta, baixe a <b>chave de recuperação</b> e guarde em lugar seguro.</li>
            <li>Link público do MEGA leva a chave junto: este sistema nunca cria link; não crie links para estas pastas.</li>
            <li>Contas grátis muito tempo sem uso podem ser apagadas pelo MEGA: entre de vez em quando.</li>
            <li>Uma conta por equipe; quando alguém sair, troque a senha.</li>
        </ul>
        <p class="balao-info-fonte">Baseado nos termos de uso e na forma como cada serviço funciona (out/2026). Os termos mudam: confira os atuais antes de guardar dados sigilosos.</p>
    </div></details>`;
}
