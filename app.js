'use strict';
/* PRF 2027 — app de estudos offline (PWA). Todo o progresso fica salvo no próprio aparelho. */
const C = window.CONTEUDO;
const $ = (s, el = document) => el.querySelector(s);
const tela = $('#tela');
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LETRAS = 'abcde';

/* ---------- índice do conteúdo ---------- */
const LICOES = {};      // id -> lição
const ORDEM = [];       // ids na ordem das apostilas
const QUESTOES = [];    // todas as questões {key, q, licao, materia, fase}
C.fases.forEach(f => {
  f.materias.forEach(m => m.licoes.forEach(l => {
    l.fase = f; l.materia = m; LICOES[l.id] = l; ORDEM.push(l.id);
    l.q.forEach(q => QUESTOES.push({ key: l.id + '-' + q.n, q, licao: l, materia: m.nome, fase: f }));
  }));
  const s = f.simulado; s.fase = f; s.materia = { nome: 'Simulado' }; LICOES[s.id] = s;
});
const MATERIAS = [...new Set(QUESTOES.map(x => x.materia))];
const CARTOES = {};     // id -> {id, f, v, licao}
ORDEM.forEach(id => (LICOES[id].fc || []).forEach((c, i) => { const k = id + '-c' + (i + 1); CARTOES[k] = { id: k, f: c[0], v: c[1], licao: LICOES[id] }; }));

/* ---------- dados salvos no aparelho ---------- */
/* Login simples para separar os perfis da casa. Só os hashes ficam no código. */
const USUARIOS = {
  paulo: { nome: 'Paulo', hash: 'ffb6a97f9a282b99775487f426dc40ad5182d19d4b6405902c489c2c66656054' },
  luana: { nome: 'Luana', hash: '6ac4fd06b6dcc00e03047d40888163e41afb771303d7414f1eedc68d0588424b' }
};
const SESSAO = 'estudos2027-sessao';
let USER = USUARIOS[localStorage.getItem(SESSAO)] ? localStorage.getItem(SESSAO) : null;
let CHAVE = 'estudos2027-' + (USER || 'ninguem');
// progresso salvo antes do login passa a ser do Paulo
if (localStorage.getItem('estudos2027') && !localStorage.getItem('estudos2027-paulo')) {
  localStorage.setItem('estudos2027-paulo', localStorage.getItem('estudos2027')); localStorage.removeItem('estudos2027');
}
let D = carregar();
async function hashSenha(u, s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('estudos2027|' + u + '|' + s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function entrar(u) { USER = u; localStorage.setItem(SESSAO, u); CHAVE = 'estudos2027-' + u; D = carregar(); mostrarUsuario(); }
function sair() { localStorage.removeItem(SESSAO); USER = null; mostrarUsuario(); location.hash = '#/hoje'; ir(); }
function mostrarUsuario() {
  const el = $('#usuario'); el.hidden = !USER; el.textContent = USER ? USUARIOS[USER].nome + ' · Sair' : '';
  $('#abas').hidden = !USER;
}
function carregar() {
  try { const d = JSON.parse(localStorage.getItem(CHAVE)); if (d && d.v === 1) return completar(d); } catch (e) {}
  return completar({ v: 1, feitas: {}, resp: {}, sims: [], opc: { cebraspe: false } });
}
function completar(d) {
  d.sims = d.sims || []; d.opc = d.opc || {};
  d.fc = d.fc || {};       // estado de cada cartão: {i: intervalo em dias, e: facilidade, p: próxima data, n: revisões, l: erros}
  d.meus = d.meus || [];   // cartões criados pela pessoa
  d.fcDia = d.fcDia || { d: '', n: 0 }; // quantos cartões novos já começaram hoje
  d.provas = d.provas || { r: {}, h: [] }; // provas reais: r = prova em andamento, h = histórico
  return d;
}
function salvar() { localStorage.setItem(CHAVE, JSON.stringify(D)); }
function registrar(key, ok) {
  const r = D.resp[key] || { t: 0, a: 0 };
  r.t++; if (ok) r.a++; r.ult = ok ? 1 : 0; r.d = Date.now();
  D.resp[key] = r; salvar();
}
function stats(filtro) {
  let t = 0, a = 0, vistas = 0, total = 0;
  QUESTOES.forEach(x => { if (filtro && !filtro(x)) return; total++; const r = D.resp[x.key]; if (r) { vistas++; t += r.t; a += r.a; } });
  return { t, a, vistas, total, pct: t ? Math.round(100 * a / t) : null };
}
const erradas = () => QUESTOES.filter(x => D.resp[x.key] && D.resp[x.key].ult === 0);

/* ---------- cronograma ---------- */
const dt = s => new Date(s + 'T00:00:00');
const hojeD = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const fmt = d => d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '');
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
// [início, fim, {dia da semana: [itens]}]  item = id de lição ou texto
const SEM0 = [['P1', 'M1', 'I1', 'Diagnóstico: 20 questões de Português e 20 de Matemática (provas antigas do PCI Concursos)'],
  ['P2', 'M2', 'I1', '20 questões mistas'], ['P3', 'M3', 'I2'], ['P4', 'M4', 'I2', '20 questões mistas'], ['P5', 'M5', 'I3'],
  ['P6', 'M6', 'I3', '20 questões mistas'], ['P7', 'Revisão de M1 a M6', 'I4'], ['Revisão de P1 a P7', 'Revisão + caderno de erros', 'SIM-f0']];
const CRONO = [];
SEM0.forEach((w, i) => {
  const ini = new Date(dt('2027-01-11').getTime() + i * 7 * 864e5), fim = new Date(ini.getTime() + 4 * 864e5);
  CRONO.push({ ini, fim, fase: 'f0', sem: 'Semana ' + (i + 1) + ' da Fase 0', dias: { 1: [w[0]], 2: [w[1]], 3: [w[0]], 4: [w[1]], 5: [w[2]].concat(w[3] ? [w[3]] : []) } });
});
// Fase 1: cada matéria tem seus períodos
const F1 = {
  1: [['P8', '03-08'], ['P9', '03-22'], ['P10', '04-05'], ['P11', '04-19'], ['P12', '05-03'], ['P13', '05-17'], ['P14', '05-31'], ['Revisão de Português + simulado da Parte 1', '06-14']],
  2: [['R1', '03-08'], ['R2', '03-22'], ['R3', '04-05'], ['R4', '04-19'], ['R5', '05-03'], ['R6', '05-17'], ['Revisão de R1 a R6', '05-31'], ['Revisão de Raciocínio Lógico + simulado da Parte 1', '06-14']],
  c: [['C1', '03-08'], ['C2', '03-22'], ['C3', '04-19'], ['C4', '05-03'], ['C5', '05-17'], ['C6', '06-07'], ['Revisão de Direito Constitucional', '06-21']],
  i: [['I5', '03-08'], ['I6', '04-05'], ['I7', '05-10'], ['I8', '06-07'], ['Revisão de Informática + simulado da Parte 2', '06-28']],
  a: [['A1', '03-08'], ['A2', '03-22'], ['A3', '04-05'], ['A4', '04-26'], ['A5', '05-24'], ['A6', '06-07'], ['Revisão de Direito Administrativo + simulado da Parte 2', '06-28']],
  e: [['E1', '03-08'], ['E2', '04-19'], ['E3', '05-31'], ['Revisão de Ética + simulado da Parte 2', '06-28']]
};
function vigente(lista, d) { let r = null; lista.forEach(([it, ini]) => { if (d >= dt('2027-' + ini)) r = it; }); return r; }
const F2 = [['07-12', 'AD1', 'AR1', 'L1'], ['07-26', 'AD2', 'AR2', 'L2'], ['08-09', 'AD3', 'AR3', 'L3'], ['08-23', 'AD4', 'AR4', 'L4']];
function tarefasDoDia(d) {
  const w = d.getDay(); if (w === 0 || w === 6) return { fim: true };
  for (const s of CRONO) if (d >= s.ini && d <= s.fim) return { fase: 'f0', titulo: s.sem, itens: s.dias[w] };
  if (d >= dt('2027-03-08') && d <= dt('2027-07-02')) {
    const ini = dt('2027-03-08'), sem = Math.floor((d - ini) / 6048e5) + 1;
    const b2 = { 1: vigente(F1.c, d), 2: vigente(F1.i, d), 3: vigente(F1.a, d), 4: vigente(F1.e, d) };
    let itens;
    if (w === 5) itens = ['30 questões misturadas da semana', 'Correção e reforço da matéria mais fraca'];
    else itens = [vigente(F1[w % 2 ? 1 : 2], d), b2[w]];
    if (w === 5 && d >= dt('2027-06-28')) itens = ['SIM-f1a', 'SIM-f1b'];
    return { fase: 'f1', titulo: 'Semana ' + sem + ' da Fase 1', itens };
  }
  if (d >= dt('2027-07-12') && d <= dt('2027-09-03')) {
    let p = F2[0]; F2.forEach(x => { if (d >= dt('2027-' + x[0])) p = x; });
    const sem = Math.floor((d - dt('2027-07-12')) / 6048e5) + 1;
    const rev = { 1: 'Questões de Português', 2: 'Questões de Raciocínio Lógico', 3: 'Questões de Direito Constitucional ou Administrativo', 4: 'Questões de Informática ou Ética' };
    let itens = w === 5 ? [p[3], '30 questões misturadas e correção'] : [w % 2 ? p[1] : p[2], rev[w]];
    if (w === 5 && p[0] === '08-23' && d >= dt('2027-09-03')) itens = ['L4', 'SIM-f2'];
    return { fase: 'f2', titulo: 'Semana ' + sem + ' da Fase 2', itens };
  }
  if (d < dt('2027-01-11')) return { antes: true };
  if (d > dt('2027-09-03')) return { depois: true };
  return { pausa: true };
}

/* ---------- navegação ---------- */
const rotas = { provas: telaProvas, prova: telaProva, cartoes: telaCartoes, revisar: telaRevisar, novocartao: telaNovoCartao, baralho: telaBaralho, hoje: telaHoje, estudar: telaEstudar, fase: telaFase, licao: telaLicao, questoes: telaQuestoes, treino: telaTreino, simulado: telaSimulado, progresso: telaProgresso, backup: telaBackup };
let aoSair = null;
function ir() {
  if (aoSair) { aoSair(); aoSair = null; }
  if (!USER) { tela.innerHTML = ''; $('#voltar').hidden = true; return telaLogin(); }
  const [nome, ...args] = (location.hash.replace(/^#\/?/, '') || 'hoje').split('/').map(decodeURIComponent);
  const f = rotas[nome] || telaHoje;
  const aba = { fase: 'estudar', licao: 'estudar', treino: 'questoes', simulado: 'questoes', backup: 'progresso', revisar: 'cartoes', novocartao: 'cartoes', baralho: 'cartoes', prova: 'provas' }[nome] || nome;
  document.querySelectorAll('.abas a').forEach(a => a.classList.toggle('ativa', a.dataset.aba === aba));
  $('#voltar').hidden = !['fase', 'licao', 'treino', 'simulado', 'backup', 'revisar', 'novocartao', 'baralho', 'prova'].includes(nome);
  tela.innerHTML = ''; window.scrollTo(0, 0);
  f(...args);
}
function titulo(t) { $('#titulo').textContent = t; document.title = t === 'PRF 2027' ? t : t + ' · PRF 2027'; }
$('#voltar').addEventListener('click', () => history.length > 1 ? history.back() : (location.hash = '#/hoje'));
window.addEventListener('hashchange', ir);
function h(html) { tela.insertAdjacentHTML('beforeend', html); }

function linhaLicao(id, extra) {
  const l = LICOES[id];
  if (!l) return `<div class="item"><span class="selo">•</span><div class="info"><div class="t">${esc(id)}</div>${extra ? `<div class="s">${esc(extra)}</div>` : ''}</div></div>`;
  const feito = D.feitas[id];
  const ehSim = id.startsWith('SIM');
  return `<a class="item" href="#/${ehSim ? 'simulado' : 'licao'}/${id}"><span class="selo ${feito ? 'feito' : ''}">${feito ? '✓' : ehSim ? '★' : esc(id)}</span>
    <div class="info"><div class="t">${esc(ehSim ? l.titulo : l.titulo)}</div><div class="s">${esc(extra || (ehSim ? l.fase.nome : l.materia.nome + ' · ' + l.fase.nome))}</div></div><span class="seta">›</span></a>`;
}

/* ---------- HOJE ---------- */
function telaHoje() {
  titulo('PRF 2027');
  const d = hojeD(), t = tarefasDoDia(d);
  const dataTxt = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  h(`<div class="cartao"><div class="suave peq">${esc(dataTxt.charAt(0).toUpperCase() + dataTxt.slice(1))}</div><h2 style="margin-top:2px">${esc(saudacao())}, ${esc(USUARIOS[USER].nome)}!</h2><div id="resumo" class="peq suave"></div></div>`);
  const r = $('#resumo');
  if (t.antes) {
    const dias = Math.round((dt('2027-01-11') - d) / 864e5);
    r.textContent = `Faltam ${dias} ${dias === 1 ? 'dia' : 'dias'} para começar o plano (segunda, 11 de janeiro). Já dá para dar uma olhada na primeira semana abaixo.`;
    semana(dt('2027-01-11'));
  } else if (t.fim) {
    r.textContent = 'Hoje é fim de semana: dia de descanso. Se quiser, revise as questões que você errou.';
    const prox = new Date(d); while (prox.getDay() !== 1) prox.setDate(prox.getDate() + 1);
    semana(prox, 'Próxima semana');
  } else if (t.pausa) {
    r.textContent = 'Semana de revisão livre entre as fases. Aproveite para refazer as questões que você errou e reler as lições mais difíceis.';
  } else if (t.depois) {
    r.textContent = 'Você chegou ao fim das apostilas! Agora repita o ciclo com 70% do tempo em questões e 30% em teoria até o edital sair.';
  } else {
    r.textContent = t.titulo + '. Siga a rotina de 2 horas: lição + videoaula, exercícios, questões e caderno de erros.';
    h(`<h2 class="secao">Para estudar hoje</h2>`);
    h(t.itens.map(x => linhaLicao(x)).join(''));
    const seg = new Date(d); seg.setDate(d.getDate() - (d.getDay() - 1));
    semana(seg);
  }
  const e = erradas().length;
  h(`<h2 class="secao">Revisão</h2>`);
  h(`<a class="item" href="#/treino/erros"><span class="selo">${e}</span><div class="info"><div class="t">Refazer questões que errei</div><div class="s">${e ? 'Seu caderno de erros dentro do app' : 'Nenhuma pendente por enquanto'}</div></div><span class="seta">›</span></a>`);
  const fq = filaDoDia().fila.length;
  h(`<a class="item" href="#/${fq ? 'revisar' : 'cartoes'}"><span class="selo">${fq}</span><div class="info"><div class="t">Flashcards do dia</div><div class="s">${fq ? 'Cerca de ' + Math.max(1, Math.round(fq * 0.4)) + ' min de revisão' : 'Nenhum cartão para hoje'}</div></div><span class="seta">›</span></a>`);
  h(`<a class="item" href="#/treino/misto"><span class="selo">10</span><div class="info"><div class="t">Treino rápido</div><div class="s">10 questões sorteadas do que você já estudou</div></div><span class="seta">›</span></a>`);
  const prox = ORDEM.find(id => !D.feitas[id]);
  if (prox) { h(`<h2 class="secao">Próxima lição não concluída</h2>`); h(linhaLicao(prox)); }
  h(`<p class="peq suave" style="text-align:center;margin-top:24px">App pessoal de estudos para concursos. Não é um app oficial e não tem ligação com a Polícia Rodoviária Federal.</p>`);
}
function saudacao() { const hr = new Date().getHours(); return hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite'; }
function semana(seg, rotulo) {
  const hoje = hojeD().getTime();
  let html = '';
  for (let i = 0; i < 5; i++) {
    const d = new Date(seg); d.setDate(seg.getDate() + i);
    const t = tarefasDoDia(d); if (!t.itens) continue;
    const ids = t.itens.filter(x => LICOES[x]);
    const txt = t.itens.map(x => LICOES[x] ? x + ' ' + LICOES[x].titulo : x).join(' · ');
    const feito = ids.length && ids.every(x => D.feitas[x]);
    const alvo = ids[0];
    html += `<${alvo ? `a href="#/${alvo.startsWith('SIM') ? 'simulado' : 'licao'}/${alvo}"` : 'div'} class="item tarefa"><span class="dia ${d.getTime() === hoje ? 'hoje' : ''}">${DIAS[i + 1]}<br><span class="peq">${d.getDate()}/${d.getMonth() + 1}</span></span>
      <div class="info s" style="color:var(--texto);font-size:14px">${esc(txt)}</div>${feito ? '<span class="selo feito">✓</span>' : ''}</${alvo ? 'a' : 'div'}>`;
  }
  if (html) { h(`<h2 class="secao">${esc(rotulo || 'Esta semana')}</h2><div class="semana">${html}</div>`); }
}

/* ---------- ESTUDAR ---------- */
function telaEstudar() {
  titulo('Estudar');
  C.fases.forEach(f => {
    const ids = f.materias.flatMap(m => m.licoes.map(l => l.id));
    const feitas = ids.filter(id => D.feitas[id]).length;
    h(`<a class="item" href="#/fase/${f.id}"><div class="info"><div class="t">${esc(f.nome)}: ${esc(f.desc)}</div>
      <div class="s">${esc(f.periodo)} de 2027 · ${feitas} de ${ids.length} lições concluídas</div><div class="barra verde"><i style="width:${100 * feitas / ids.length}%"></i></div></div><span class="seta">›</span></a>`);
  });
  h(`<div class="aviso">As lições seguem as apostilas em PDF do seu plano. Toque em uma fase para ver as matérias, a teoria, as videoaulas e os exercícios.</div>`);
}
function blocos(lista) {
  return lista.map(b => {
    if (b[0] === 'h') return `<h3>${esc(b[1])}</h3>`;
    if (b[0] === 'p') return `<p>${esc(b[1])}</p>`;
    if (b[0] === 'ul') return `<ul>${b[1].map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    if (b[0] === 'box') return `<div class="caixa">${esc(b[1])}</div>`;
    if (b[0] === 'v') return video(b[1], b[2]);
    if (b[0] === 'table') return `<div class="tabela"><table><tr>${b[1][0].map(x => `<th>${esc(x)}</th>`).join('')}</tr>${b[1].slice(1).map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</table></div>`;
    return '';
  }).join('');
}
function video(t, u) {
  if (!/^https:\/\//.test(u)) return '';
  const yt = /youtube\.com|youtu\.be/.test(u);
  return `<a class="video" href="${esc(u)}" target="_blank" rel="noopener"><span class="play ${yt ? '' : 'lei'}">${yt ? '▶' : '§'}</span><div><div style="font-weight:600">${esc(t)}</div><div class="peq suave">${yt ? 'Abrir no YouTube' : 'Abrir o texto oficial'}</div></div></a>`;
}
function telaFase(id) {
  const f = C.fases.find(x => x.id === id); if (!f) return telaEstudar();
  titulo(f.nome);
  h(`<div class="cartao"><h2>${esc(f.desc)}</h2><div class="peq suave">${esc(f.periodo)} de 2027</div></div>`);
  h(`<h2 class="secao">Como usar esta fase</h2><div class="cartao licao">${blocos(f.intro)}</div>`);
  f.materias.forEach(m => {
    const st = stats(x => x.materia === m.nome && x.fase === f);
    h(`<h2 class="secao">${esc(m.nome)}${st.pct !== null ? ` · ${st.pct}% de acertos` : ''}</h2>`);
    h(m.licoes.map(l => linhaLicao(l.id, `${l.q.length} exercícios · ${l.videos.length} ${l.videos.length === 1 ? 'link' : 'links'}`)).join(''));
  });
  h(`<h2 class="secao">Simulado</h2>`); h(linhaLicao(f.simulado.id, `${f.simulado.q.length} questões com cronômetro`));
}
function telaLicao(id) {
  const l = LICOES[id]; if (!l || id.startsWith('SIM')) return telaEstudar();
  titulo(l.id + ': ' + l.titulo);
  h(`<div class="peq suave" style="margin:0 2px 8px">${esc(l.fase.nome)} · ${esc(l.materia.nome)}</div><h2 style="margin:0 2px 10px;font-size:21px">${esc(l.titulo)}</h2>`);
  if (l.videos.length) h(`<h2 class="secao">Videoaulas e links</h2>` + l.videos.map(v => video(v[0], v[1])).join(''));
  h(`<h2 class="secao">Teoria</h2><div class="cartao licao">${blocos(l.blocos)}</div>`);
  h(`<h2 class="secao">Exercícios (${l.q.length})</h2><div id="qs"></div>`);
  const qs = $('#qs');
  l.q.forEach(q => qs.appendChild(cartaoQuestao({ key: l.id + '-' + q.n, q, licao: l }, { num: q.n })));
  if ((l.fc || []).length) h(`<h2 class="secao">Flashcards (${l.fc.length})</h2><a class="item" href="#/baralho/${id}"><span class="selo">❏</span><div class="info"><div class="t">Cartões desta lição</div><div class="s">${D.feitas[id] ? 'Já entram na sua revisão diária' : 'Entram na revisão diária quando você concluir a lição'}</div></div><span class="seta">›</span></a>`);
  const i = ORDEM.indexOf(id), prox = ORDEM[i + 1];
  h(`<div class="btns" style="margin-top:16px"><button class="btn largo ${D.feitas[id] ? 'sec' : 'ok'}" id="marcar"></button></div>`);
  const b = $('#marcar');
  const atual = () => { b.textContent = D.feitas[id] ? '✓ Lição concluída (toque para desmarcar)' : 'Marcar lição como concluída'; b.className = 'btn largo ' + (D.feitas[id] ? 'sec' : 'ok'); };
  atual();
  b.addEventListener('click', () => { if (D.feitas[id]) delete D.feitas[id]; else D.feitas[id] = Date.now(); salvar(); atual(); });
  if (prox && LICOES[prox].fase === l.fase) h(`<h2 class="secao">Próxima lição</h2>` + linhaLicao(prox));
}

/* ---------- cartão de questão ---------- */
// modo imediato: corrige ao tocar. modo prova: só marca (correção no fim).
function cartaoQuestao(x, o = {}) {
  const q = x.q, el = document.createElement('div'); el.className = 'q'; el.dataset.licao = x.licao && x.licao.id || '';
  const tag = o.tag ? `<div class="tag">${esc(o.tag)}</div><br>` : '';
  el.innerHTML = `${tag}<div class="enun">${o.num ? esc(o.num) + '. ' : ''}${q.ce ? '<span class="suave">Julgue: </span>' : ''}${esc(q.t)}</div>` +
    (q.ce ? `<div class="ce"><button class="op" data-v="C">Certo</button><button class="op" data-v="E">Errado</button></div>`
      : q.o.map((t, i) => `<button class="op" data-v="${i}"><span class="l">${LETRAS[i]})</span><span>${esc(t)}</span></button>`).join('')) + `<div class="fb"></div>`;
  const ops = [...el.querySelectorAll('.op')];
  ops.forEach(b => b.addEventListener('click', () => {
    const v = q.ce ? b.dataset.v : +b.dataset.v;
    if (o.prova) { ops.forEach(z => z.classList.remove('marcada')); b.classList.add('marcada'); o.prova(v); return; }
    corrigir(el, q, v); registrar(x.key, v === q.a); if (o.depois) o.depois(v === q.a);
  }));
  return el;
}
function corrigir(el, q, v) {
  const ops = [...el.querySelectorAll('.op')];
  ops.forEach(z => { z.disabled = true; z.classList.remove('marcada'); const zv = q.ce ? z.dataset.v : +z.dataset.v; if (zv === q.a) z.classList.add('certa'); else if (zv === v) z.classList.add('errada'); });
  const ok = v === q.a, resp = q.ce ? (q.a === 'C' ? 'Certo' : 'Errado') : 'a letra ' + LETRAS[q.a];
  const em = v === undefined || v === null;
  const cab = em ? 'Em branco. A resposta certa é ' + resp + '.' : ok ? 'Você acertou! A resposta é ' + resp + '.' : 'Você errou. A resposta certa é ' + resp + '.';
  const expl = q.x || (q.c ? q.c.charAt(0).toUpperCase() + q.c.slice(1) + '.' : '');
  el.querySelector('.fb').innerHTML = `<div class="coment ${ok ? 'ok' : 'erro'}"><b>${esc(cab)}</b></div>` + (expl ? `<div class="explica"><div class="explica-t">Por quê?</div>${esc(expl)}</div>` : '') +
    (ok ? '' : `<div class="btns"><button class="btn sec" data-fc>+ Criar flashcard desta questão</button></div>`);
  const b = el.querySelector('[data-fc]');
  if (b) b.addEventListener('click', () => formCartaoAqui(b.parentNode, el.dataset.licao, {
    f: (q.ce ? 'Certo ou errado? ' : '') + q.t,
    v: 'Resposta: ' + (q.ce ? resp : LETRAS[q.a] + ') ' + q.o[q.a]) + (expl ? '\n\n' + expl : '')
  }));
}
// cria o cartão ali mesmo, embaixo da questão, sem sair da tela
function formCartaoAqui(box, licao, r) {
  const lic = LICOES[licao] && !licao.startsWith('SIM') ? licao : '';
  const campo = 'width:100%;font:inherit;font-size:15px;padding:9px;border-radius:10px;border:1px solid var(--borda);background:var(--cartao);color:var(--texto);margin:4px 0 10px;resize:vertical';
  const f = document.createElement('div'); f.className = 'fc-aqui';
  f.innerHTML = `<div class="explica-t">Novo flashcard</div>
    <label class="peq suave">Frente (pergunta)</label><textarea rows="3" style="${campo}" data-f></textarea>
    <label class="peq suave">Verso (resposta)</label><textarea rows="5" style="${campo}" data-v></textarea>
    <div class="btns" style="margin-top:0"><button class="btn" data-salvar>Salvar cartão</button><button class="btn sec" data-cancelar>Cancelar</button></div>`;
  box.replaceWith(f);
  $('[data-f]', f).value = r.f; $('[data-v]', f).value = r.v;
  const volta = html => { const d = document.createElement('div'); d.className = 'btns'; d.innerHTML = html; f.replaceWith(d); return d; };
  $('[data-cancelar]', f).addEventListener('click', () => {
    const d = volta(`<button class="btn sec">+ Criar flashcard desta questão</button>`);
    d.firstChild.addEventListener('click', () => formCartaoAqui(d, licao, r));
  });
  $('[data-salvar]', f).addEventListener('click', () => {
    const fr = $('[data-f]', f).value.trim(), vs = $('[data-v]', f).value.trim(); if (!fr || !vs) return;
    D.meus.push({ id: 'meu-' + Date.now(), f: fr, v: vs, licao: lic, c: Date.now() }); salvar();
    volta(`<div class="coment ok" style="width:100%">✓ Cartão criado. Ele entra na sua revisão de hoje, na aba Cartões.</div>`);
  });
}

/* ---------- QUESTÕES ---------- */
let filtroMat = null, soCE = false;
function telaQuestoes() {
  titulo('Questões');
  const e = erradas().length;
  h(`<h2 class="secao" style="margin-top:4px">Treinar</h2>`);
  h(`<div class="cartao"><div class="peq suave">Matéria</div><div class="chips" id="chips"></div>
     <label class="opcao"><input type="checkbox" id="soce" ${soCE ? 'checked' : ''}> Só itens Certo ou Errado (estilo Cebraspe)</label>
     <div class="btns"><a class="btn" id="ir10">Treinar 10 questões</a><a class="btn sec" id="irtodas">Todas desta matéria</a></div></div>`);
  const ch = $('#chips');
  const pinta = () => { ch.innerHTML = [null, ...MATERIAS].map(m => `<button class="chip ${m === filtroMat ? 'on' : ''}" data-m="${esc(m || '')}">${esc(m || 'Todas')}</button>`).join(''); };
  pinta();
  ch.addEventListener('click', ev => { const b = ev.target.closest('.chip'); if (!b) return; filtroMat = b.dataset.m || null; pinta(); });
  $('#soce').addEventListener('change', ev => { soCE = ev.target.checked; });
  const go = n => { location.hash = `#/treino/${encodeURIComponent(filtroMat || 'todas')}/${n}/${soCE ? 'ce' : 'tudo'}`; };
  $('#ir10').addEventListener('click', () => go(10)); $('#irtodas').addEventListener('click', () => go(0));
  h(`<a class="item" href="#/treino/erros"><span class="selo">${e}</span><div class="info"><div class="t">Refazer questões que errei</div><div class="s">Some da lista quando você acerta</div></div><span class="seta">›</span></a>`);
  h(`<h2 class="secao">Simulados com cronômetro</h2>`);
  C.fases.forEach(f => {
    const ult = D.sims.filter(s => s.id === f.simulado.id).pop();
    h(linhaLicao(f.simulado.id, `${f.simulado.q.length} questões · ${minutos(f.simulado)} min${ult ? ` · último: ${ult.acertos}/${ult.total}` : ''}`));
  });
  h(`<div class="aviso">Total no app: ${QUESTOES.length + C.fases.reduce((s, f) => s + f.simulado.q.length, 0)} questões das apostilas. Para mais treino, use as provas anteriores gratuitas do PCI Concursos (pciconcursos.com.br/provas).</div>`);
}
const minutos = s => { const m = (s.blocos.map(b => b[1]).join(' ').match(/em até (\d+) minutos/) || [])[1]; return +m || Math.round(s.q.length * 3); };
function embaralhar(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function telaTreino(tipo, n, ce) {
  let lista, nome;
  if (tipo === 'erros') { lista = erradas(); nome = 'Refazer erros'; }
  else if (tipo === 'misto') {
    const estudadas = QUESTOES.filter(x => D.feitas[x.licao.id] || D.resp[x.key]);
    lista = embaralhar(estudadas.length >= 10 ? estudadas : QUESTOES.filter(x => x.fase.id === 'f0')).slice(0, 10); nome = 'Treino rápido';
  } else {
    lista = QUESTOES.filter(x => (tipo === 'todas' || x.materia === tipo) && (ce !== 'ce' || x.q.ce));
    lista = +n ? embaralhar(lista).slice(0, +n) : lista; nome = tipo === 'todas' ? 'Treino' : tipo;
  }
  titulo(nome);
  if (!lista.length) { h(`<div class="vazio">${tipo === 'erros' ? 'Nenhuma questão errada para refazer. Muito bem!' : 'Nenhuma questão encontrada com esse filtro.'}</div>`); return; }
  let feitas = 0, acertos = 0;
  h(`<div class="relogio"><span id="placar">0 de ${lista.length}</span><span id="acertos">0 acertos</span></div><div id="qs"></div>`);
  const qs = $('#qs');
  lista.forEach((x, i) => qs.appendChild(cartaoQuestao(x, {
    num: i + 1, tag: x.licao.id + ' · ' + x.materia,
    depois: ok => { feitas++; if (ok) acertos++; $('#placar').textContent = `${feitas} de ${lista.length}`; $('#acertos').textContent = `${acertos} ${acertos === 1 ? 'acerto' : 'acertos'}`; if (feitas === lista.length) fimTreino(acertos, lista.length); }
  })));
}
function fimTreino(a, t) {
  h(`<div class="cartao" style="text-align:center"><div class="num">${Math.round(100 * a / t)}%</div><div>${a} de ${t} certas</div>
    <div class="btns" style="justify-content:center"><a class="btn" href="#/questoes">Voltar às questões</a>${erradas().length ? '<a class="btn sec" href="#/treino/erros">Refazer erros</a>' : ''}</div></div>`);
}

/* ---------- SIMULADO ---------- */
function telaSimulado(id) {
  const s = LICOES[id]; if (!s) return telaQuestoes();
  titulo(s.titulo);
  const min = minutos(s);
  h(`<div class="cartao licao">${blocos(s.blocos)}${(s.fase.fim || []).length ? `<div class="caixa">${esc(s.fase.fim[0])}</div>` : ''}</div>`);
  const temCE = s.q.some(q => q.ce);
  h(`<div class="cartao"><div>${s.q.length} questões · ${min} minutos</div>${temCE ? `<label class="opcao"><input type="checkbox" id="cb" ${D.opc.cebraspe ? 'checked' : ''}> Correção estilo Cebraspe: cada item Certo/Errado errado anula um certo</label>` : ''}
    <div class="btns"><button class="btn largo" id="comecar">Começar simulado</button></div></div>`);
  const hist = D.sims.filter(x => x.id === id);
  if (hist.length) h(`<h2 class="secao">Suas tentativas</h2>` + hist.slice(-5).reverse().map(x => `<div class="item"><span class="selo">${Math.round(100 * x.acertos / x.total)}%</span><div class="info"><div class="t">${x.acertos} de ${x.total} certas</div><div class="s">${new Date(x.d).toLocaleDateString('pt-BR')} · ${Math.round(x.seg / 60)} min</div></div></div>`).join(''));
  if (temCE) $('#cb').addEventListener('change', ev => { D.opc.cebraspe = ev.target.checked; salvar(); });
  $('#comecar').addEventListener('click', () => prova(s, min));
}
function prova(s, min) {
  tela.innerHTML = ''; window.scrollTo(0, 0);
  const resp = {}, ini = Date.now(), limite = min * 60;
  h(`<div class="relogio"><span id="rest"></span><span id="marc">0/${s.q.length} marcadas</span></div><div id="qs"></div><button class="btn largo ok" id="entregar">Entregar e corrigir</button>`);
  const qs = $('#qs'), cards = [];
  s.q.forEach(q => { const c = cartaoQuestao({ key: s.id + '-' + q.n, q, licao: s }, { num: q.n, prova: v => { resp[q.n] = v; $('#marc').textContent = `${Object.keys(resp).length}/${s.q.length} marcadas`; } }); cards.push(c); qs.appendChild(c); });
  const tic = () => { const r = limite - Math.floor((Date.now() - ini) / 1000); const el = $('#rest'); if (!el) return; el.textContent = r >= 0 ? `⏱ ${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')} restantes` : `⏱ tempo esgotado (+${Math.floor(-r / 60)} min)`; };
  tic(); const iv = setInterval(tic, 1000); aoSair = () => clearInterval(iv);
  $('#entregar').addEventListener('click', () => {
    const faltam = s.q.length - Object.keys(resp).length;
    if (faltam && !$('#entregar').dataset.conf) { $('#entregar').dataset.conf = 1; $('#entregar').textContent = `Faltam ${faltam} em branco. Toque de novo para entregar.`; return; }
    clearInterval(iv); aoSair = null;
    let a = 0, errCE = 0, ceCert = 0;
    s.q.forEach((q, i) => { const v = resp[q.n]; const ok = v === q.a; if (ok) a++; if (q.ce && ok) ceCert++; if (q.ce && v !== undefined && !ok) errCE++; if (v !== undefined) registrar(s.id + '-' + q.n, ok); corrigir(cards[i], q, v); });
    const seg = Math.round((Date.now() - ini) / 1000);
    D.sims.push({ id: s.id, d: Date.now(), acertos: a, total: s.q.length, seg }); salvar();
    $('#entregar').remove(); $('.relogio').remove();
    const pct = Math.round(100 * a / s.q.length);
    const meta = (s.blocos.map(b => b[1]).join(' ').match(/Meta: (\d+)%/) || [])[1];
    const liq = D.opc.cebraspe && s.q.some(q => q.ce) ? `<div class="peq suave">Pontuação estilo Cebraspe nos itens Certo/Errado: ${ceCert - errCE} (acertos ${ceCert} − erros ${errCE})</div>` : '';
    qs.insertAdjacentHTML('beforebegin', `<div class="cartao" style="text-align:center"><div class="num">${pct}%</div><div>${a} de ${s.q.length} certas em ${Math.round(seg / 60)} min</div>${liq}
      ${meta ? `<div class="peq" style="margin-top:6px;color:${pct >= +meta ? 'var(--ok)' : 'var(--aviso)'}">${pct >= +meta ? 'Meta de ' + meta + '% atingida!' : 'A meta é ' + meta + '%. Revise as lições com mais erros.'}</div>` : ''}
      <div class="peq suave" style="margin-top:6px">A correção de cada questão está logo abaixo.</div></div>`);
    window.scrollTo(0, 0);
  });
}

/* ---------- PROGRESSO ---------- */
function telaProgresso() {
  titulo('Progresso');
  const tot = ORDEM.length, feitas = ORDEM.filter(id => D.feitas[id]).length, st = stats();
  h(`<div class="grade"><div class="cartao"><div class="num">${feitas}<span class="peq suave">/${tot}</span></div><div class="peq">lições concluídas</div></div>
    <div class="cartao"><div class="num">${st.t}</div><div class="peq">respostas dadas</div></div>
    <div class="cartao"><div class="num">${st.pct === null ? '–' : st.pct + '%'}</div><div class="peq">de acertos</div></div>
    <div class="cartao"><div class="num">${erradas().length}</div><div class="peq">no caderno de erros</div></div></div>`);
  h(`<h2 class="secao">Acertos por matéria</h2>`);
  const linhas = MATERIAS.map(m => ({ m, s: stats(x => x.materia === m) })).sort((a, b) => (a.s.pct ?? 101) - (b.s.pct ?? 101));
  h(`<div class="cartao">${linhas.map(({ m, s }) => `<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:8px"><span>${esc(m)}</span><span class="peq ${s.pct === null ? 'suave' : ''}">${s.pct === null ? 'sem respostas' : s.pct + '% · ' + s.vistas + '/' + s.total + ' questões'}</span></div>
     <div class="barra ${s.pct === null ? '' : s.pct >= 70 ? 'verde' : s.pct < 50 ? 'verm' : ''}"><i style="width:${s.pct ?? 0}%"></i></div></div>`).join('')}
     <div class="peq suave">As matérias com menos acertos aparecem primeiro. Verde: 70% ou mais. Vermelho: menos de 50%.</div></div>`);
  if (D.sims.length) {
    h(`<h2 class="secao">Simulados feitos</h2>`);
    h(D.sims.slice().reverse().map(x => `<div class="item"><span class="selo">${Math.round(100 * x.acertos / x.total)}%</span><div class="info"><div class="t">${esc(LICOES[x.id] ? LICOES[x.id].titulo : x.id)}</div><div class="s">${x.acertos} de ${x.total} · ${new Date(x.d).toLocaleDateString('pt-BR')}</div></div></div>`).join(''));
  }
  h(`<h2 class="secao">Seus dados</h2><a class="item" href="#/backup"><span class="selo">⇅</span><div class="info"><div class="t">Copiar progresso para outro aparelho</div><div class="s">O progresso fica salvo neste aparelho. Use isto para levar ao celular, tablet ou notebook.</div></div><span class="seta">›</span></a>`);
}
function telaBackup() {
  titulo('Copiar progresso');
  h(`<div class="cartao"><h2>1. No aparelho de origem</h2><p class="peq">Toque para gerar o código do seu progresso. Depois copie e mande para você mesmo (WhatsApp, e-mail ou Google Drive).</p>
    <div class="btns"><button class="btn" id="gerar">Gerar código</button><button class="btn sec" id="baixar">Baixar arquivo</button></div>
    <textarea id="cod" readonly style="width:100%;height:90px;margin-top:10px;font:12px monospace;border-radius:8px;border:1px solid var(--borda);background:var(--caixa);color:var(--texto);display:none"></textarea></div>
    <div class="cartao"><h2>2. No aparelho de destino</h2><p class="peq">Cole aqui o código (ou escolha o arquivo) e toque em Restaurar. Isso substitui o progresso deste aparelho.</p>
    <textarea id="cola" style="width:100%;height:90px;font:12px monospace;border-radius:8px;border:1px solid var(--borda);background:var(--cartao);color:var(--texto)" placeholder="Cole o código aqui"></textarea>
    <div class="btns"><button class="btn" id="rest">Restaurar</button><label class="btn sec">Escolher arquivo<input type="file" id="arq" accept=".json,application/json,text/plain" hidden></label></div><div id="msg" class="peq" style="margin-top:8px"></div></div>
    <div class="cartao"><h2>Apagar tudo</h2><p class="peq">Zera lições concluídas, respostas e simulados deste aparelho.</p><button class="btn sec" id="zerar">Apagar meu progresso</button></div>`);
  const cod = $('#cod'), msg = $('#msg');
  $('#gerar').addEventListener('click', async () => {
    cod.style.display = 'block'; cod.value = JSON.stringify(D); cod.select();
    try { await navigator.clipboard.writeText(cod.value); $('#gerar').textContent = 'Copiado!'; } catch (e) { $('#gerar').textContent = 'Selecione e copie o texto abaixo'; }
  });
  $('#baixar').addEventListener('click', () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(D)], { type: 'application/json' }));
    a.download = 'estudos2027-progresso-' + USER + '-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
  });
  const restaurar = txt => {
    try { const d = JSON.parse(txt); if (!d || d.v !== 1 || typeof d.feitas !== 'object' || typeof d.resp !== 'object') throw 0; D = completar(d); salvar(); msg.style.color = 'var(--ok)'; msg.textContent = 'Progresso restaurado!'; }
    catch (e) { msg.style.color = 'var(--erro)'; msg.textContent = 'Código inválido. Confira se copiou o texto inteiro.'; }
  };
  $('#rest').addEventListener('click', () => restaurar($('#cola').value.trim()));
  $('#arq').addEventListener('change', ev => { const f = ev.target.files[0]; if (f) f.text().then(restaurar); });
  $('#zerar').addEventListener('click', ev => {
    const b = ev.target; if (!b.dataset.conf) { b.dataset.conf = 1; b.textContent = 'Tem certeza? Toque de novo para apagar'; return; }
    localStorage.removeItem(CHAVE); D = carregar(); b.textContent = 'Progresso apagado'; b.disabled = true;
  });
}

/* ---------- FLASHCARDS (repetição espaçada no estilo do Anki) ---------- */
const NOVOS_DIA = 20;           // cartões novos por dia, no máximo
let RASCUNHO = null;            // cartão pré-preenchido a partir de uma questão errada
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const hojeIso = () => iso(hojeD());
const somaDias = n => { const d = hojeD(); d.setDate(d.getDate() + n); return iso(d); };
const fmtIso = t => { const [y, m, d] = t.split('-'); return +d + '/' + +m; };
function meusCartoes() { return D.meus.map(m => ({ id: m.id, f: m.f, v: m.v, licao: LICOES[m.licao] || null, meu: true })); }
function cartao(id) { return CARTOES[id] || meusCartoes().find(c => c.id === id); }
function liberado(c) { return c.meu || D.feitas[c.licao.id] || D.fc[c.id]; }
function todosCartoes() { return Object.values(CARTOES).concat(meusCartoes()); }
function novosHoje() { return D.fcDia.d === hojeIso() ? D.fcDia.n : 0; }
function filaDoDia() {
  const hj = hojeIso(), todos = todosCartoes();
  const vencidos = todos.filter(c => D.fc[c.id] && D.fc[c.id].p <= hj).sort((a, b) => D.fc[a.id].p < D.fc[b.id].p ? -1 : 1);
  const novos = todos.filter(c => !D.fc[c.id] && liberado(c)).slice(0, Math.max(0, NOVOS_DIA - novosHoje()));
  return { vencidos, novos, fila: vencidos.concat(novos) };
}
// calcula o próximo estado do cartão. nota: 1 errei, 2 difícil, 3 bom, 4 fácil
function agendar(st, nota) {
  const e0 = st ? st.e : 2.5, i0 = st ? st.i : 0;
  let i, e = e0;
  if (nota === 1) { i = 0; if (st && st.n) e = Math.max(1.3, e0 - 0.2); }
  else if (i0 === 0) { i = nota === 4 ? 4 : 1; if (nota === 4) e = e0 + 0.15; }
  else if (nota === 2) { i = Math.max(i0 + 1, Math.round(i0 * 1.2)); e = Math.max(1.3, e0 - 0.15); }
  else if (nota === 3) i = Math.max(i0 + 1, Math.round(i0 * e0));
  else { i = Math.max(i0 + 2, Math.round(i0 * e0 * 1.3)); e = e0 + 0.15; }
  i = Math.min(i, 365);
  return { i, e: Math.round(e * 100) / 100, p: somaDias(i), n: (st ? st.n : 0) + 1, l: (st ? st.l : 0) + (nota === 1 ? 1 : 0) };
}
const rotuloDias = i => i === 0 ? 'agora' : i === 1 ? '1 dia' : i < 30 ? i + ' dias' : i < 365 ? Math.round(i / 30) + (Math.round(i / 30) === 1 ? ' mês' : ' meses') : '1 ano';

function telaCartoes() {
  titulo('Flashcards');
  const { vencidos, novos, fila } = filaDoDia();
  const lib = todosCartoes().filter(liberado), maduros = lib.filter(c => D.fc[c.id] && D.fc[c.id].i >= 21).length;
  h(`<div class="cartao"><h2>${fila.length ? `${fila.length} ${fila.length === 1 ? 'cartão' : 'cartões'} para hoje` : 'Nada para revisar agora'}</h2>
    <div class="peq suave">${vencidos.length} para revisar · ${novos.length} ${novos.length === 1 ? 'novo' : 'novos'}${fila.length ? ` · cerca de ${Math.max(1, Math.round(fila.length * 0.4))} min` : ''}</div>
    ${fila.length ? `<div class="btns"><a class="btn largo" href="#/revisar">Revisar agora</a></div>` : `<div class="peq" style="margin-top:8px">${lib.length ? 'Volte amanhã: os cartões aparecem no dia certo de revisar.' : 'Os cartões de cada lição são liberados quando você marca a lição como concluída. Você também pode abrir os cartões de qualquer lição pela tela da lição.'}</div>`}</div>`);
  h(`<div class="grade"><div class="cartao"><div class="num">${lib.length}</div><div class="peq suave">cartões liberados</div></div><div class="cartao"><div class="num">${maduros}</div><div class="peq suave">bem guardados (21+ dias)</div></div></div>`);
  h(`<div class="aviso"><b>Como funciona:</b> leia a pergunta, tente lembrar e só então toque em "Mostrar resposta". Depois diga como foi: o que você erra volta logo, e o que acerta volta em alguns dias, depois semanas.</div>`);
  h(`<h2 class="secao">Meus cartões</h2>`);
  h(`<a class="item" href="#/novocartao"><span class="selo">+</span><div class="info"><div class="t">Criar um cartão</div><div class="s">Escreva sua pergunta e resposta, ou crie a partir de uma questão que errou</div></div><span class="seta">›</span></a>`);
  if (D.meus.length) h(`<a class="item" href="#/baralho/meus"><span class="selo">${D.meus.length}</span><div class="info"><div class="t">Cartões que eu criei</div><div class="s">Ver, revisar ou apagar</div></div><span class="seta">›</span></a>`);
  const lic = ORDEM.filter(id => (LICOES[id].fc || []).length && (D.feitas[id] || LICOES[id].fc.some((c, i) => D.fc[id + '-c' + (i + 1)])));
  h(`<h2 class="secao">Cartões por lição</h2>`);
  if (!lic.length) h(`<div class="vazio">Nenhuma lição concluída ainda.</div>`);
  h(lic.map(id => { const l = LICOES[id], ps = pendentesDe(id).length; return `<a class="item" href="#/baralho/${id}"><span class="selo">${esc(id)}</span><div class="info"><div class="t">${esc(l.titulo)}</div><div class="s">${l.fc.length} cartões${ps ? ` · ${ps} para hoje` : ''}</div></div><span class="seta">›</span></a>`; }).join(''));
}
function cartoesDe(id) { return id === 'meus' ? meusCartoes() : (LICOES[id] && LICOES[id].fc || []).map((c, i) => CARTOES[id + '-c' + (i + 1)]); }
function pendentesDe(id) { const hj = hojeIso(); return cartoesDe(id).filter(c => !D.fc[c.id] || D.fc[c.id].p <= hj); }

function telaBaralho(id) {
  const meus = id === 'meus', l = LICOES[id];
  if (!meus && !l) return telaCartoes();
  titulo(meus ? 'Meus cartões' : id + ': flashcards');
  if (!meus) h(`<div class="peq suave" style="margin:0 2px 8px">${esc(l.fase.nome)} · ${esc(l.materia.nome)}</div><h2 style="margin:0 2px 10px;font-size:21px">${esc(l.titulo)}</h2>`);
  const lista = cartoesDe(id), ps = pendentesDe(id).length;
  h(`<div class="btns" style="margin-bottom:12px">${ps ? `<a class="btn" href="#/revisar/${id}">Revisar ${ps} ${ps === 1 ? 'pendente' : 'pendentes'}</a>` : ''}${lista.length ? `<a class="btn sec" href="#/revisar/${id}/treino">Praticar todos</a>` : ''}</div>`);
  if (!lista.length) h(`<div class="vazio">Nenhum cartão aqui ainda.</div>`);
  h(lista.map(c => { const st = D.fc[c.id];
    return `<details class="fc-item"><summary><span>${esc(c.f)}</span><span class="peq suave">${st ? (st.p <= hojeIso() ? 'para hoje' : 'revisa em ' + fmtIso(st.p)) : 'novo'}</span></summary><div class="fc-verso">${esc(c.v)}</div>${c.meu ? `<button class="btn sec" data-apagar="${esc(c.id)}">Apagar este cartão</button>` : ''}</details>`; }).join(''));
  tela.addEventListener('click', ev => {
    const b = ev.target.closest('[data-apagar]'); if (!b) return;
    if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Toque de novo para apagar'; return; }
    const k = b.dataset.apagar; D.meus = D.meus.filter(m => m.id !== k); delete D.fc[k]; salvar(); ir();
  });
}

function telaRevisar(id, modo) {
  const treino = modo === 'treino';
  titulo(treino ? 'Praticar' : 'Revisar');
  let fila = id ? (treino ? cartoesDe(id).slice() : pendentesDe(id)) : filaDoDia().fila;
  if (treino) fila.sort(() => Math.random() - 0.5);
  let feitos = 0, errados = 0;
  h(`<div class="relogio"><span id="fcres"></span><span id="fcok"></span></div><div id="fcarea"></div>`);
  const area = $('#fcarea');
  const placar = () => { $('#fcres').textContent = fila.length ? `${fila.length} ${fila.length === 1 ? 'restante' : 'restantes'}` : 'Fim'; $('#fcok').textContent = treino ? 'Treino: não muda as datas' : `${feitos} feitos`; };
  const fim = () => {
    placar();
    area.innerHTML = `<div class="cartao" style="text-align:center"><div class="num">✓</div><h2>${feitos ? 'Revisão concluída!' : 'Nada para revisar agora'}</h2><div class="peq suave">${feitos ? `${feitos} ${feitos === 1 ? 'cartão' : 'cartões'}${errados ? `, ${errados} ${errados === 1 ? 'voltou' : 'voltaram'} para revisar de novo` : ''}.` : 'Os próximos cartões aparecem no dia certo.'}</div><div class="btns" style="justify-content:center"><a class="btn" href="#/cartoes">Voltar aos flashcards</a></div></div>`;
  };
  const mostrar = () => {
    if (!fila.length) return fim();
    placar();
    const c = fila[0], st = D.fc[c.id];
    const tag = c.meu ? 'Meu cartão' + (c.licao ? ' · ' + c.licao.id : '') : c.licao.id + ' · ' + c.licao.materia.nome;
    area.innerHTML = `<div class="fc"><div class="q"><span class="tag">${esc(tag)}${st ? '' : ' · novo'}</span><div class="fc-frente">${esc(c.f)}</div><div id="fcv"></div></div>
      <div class="btns" id="fcbt"><button class="btn largo" id="fcmostra">Mostrar resposta</button></div></div>`;
    $('#fcmostra').addEventListener('click', () => {
      $('#fcv').innerHTML = `<div class="fc-verso">${esc(c.v)}</div>`;
      const ops = [[1, 'Errei'], [2, 'Difícil'], [3, 'Bom'], [4, 'Fácil']];
      $('#fcbt').innerHTML = `<div class="fc-notas">${ops.map(([n, t]) => `<button class="btn ${n === 1 ? 'nota-erro' : n === 3 ? '' : 'sec'}" data-n="${n}"><b>${t}</b>${treino ? '' : `<span class="peq">${rotuloDias(agendar(st, n).i)}</span>`}</button>`).join('')}</div>`;
      $('#fcbt').addEventListener('click', ev => {
        const b = ev.target.closest('[data-n]'); if (!b) return;
        const n = +b.dataset.n; fila.shift(); feitos++;
        if (n === 1) { errados++; fila.push(c); }
        if (!treino) {
          if (!st) { if (D.fcDia.d !== hojeIso()) D.fcDia = { d: hojeIso(), n: 0 }; D.fcDia.n++; }
          D.fc[c.id] = agendar(st, n); salvar();
        }
        mostrar();
      });
    });
  };
  mostrar();
}

function telaNovoCartao() {
  titulo('Novo cartão');
  const r = RASCUNHO || { f: '', v: '' }; RASCUNHO = null;
  const opts = ORDEM.map(id => `<option value="${id}">${esc(id + ': ' + LICOES[id].titulo)}</option>`).join('');
  const campo = 'width:100%;font:inherit;padding:11px;border-radius:10px;border:1px solid var(--borda);background:var(--cartao);color:var(--texto);margin:4px 0 12px;resize:vertical';
  h(`<form class="cartao" id="fnovo">
    <label class="peq suave" for="nf">Frente (pergunta)</label><textarea id="nf" rows="3" required style="${campo}"></textarea>
    <label class="peq suave" for="nv">Verso (resposta)</label><textarea id="nv" rows="5" required style="${campo}"></textarea>
    <label class="peq suave" for="nl">Lição (opcional)</label><select id="nl" style="margin:4px 0 14px"><option value="">Nenhuma</option>${opts}</select>
    <button class="btn largo" type="submit">Salvar cartão</button></form>
    <p class="peq suave">Dica: uma pergunta curta por cartão funciona melhor. O cartão entra na revisão de hoje.</p>`);
  $('#nf').value = r.f; $('#nv').value = r.v;
  $('#fnovo').addEventListener('submit', ev => {
    ev.preventDefault();
    const f = $('#nf').value.trim(), v = $('#nv').value.trim(); if (!f || !v) return;
    D.meus.push({ id: 'meu-' + Date.now(), f, v, licao: $('#nl').value, c: Date.now() }); salvar();
    location.hash = '#/cartoes';
  });
}

/* ---------- PROVAS REAIS ---------- */
// O texto das questões fica no PDF original da prova; aqui ficam o gabarito oficial e as explicações.
const PROVAS = {}; (C.provas || []).forEach(p => { PROVAS[p.id] = p; });
const materiasDe = p => [...new Set(p.q.map(q => q.m))];
const pontosMax = p => p.q.reduce((t, q) => t + (p.pesos ? p.pesos[q.m] || 1 : 1), 0);
const fmtNum = n => String(Math.round(n * 10) / 10).replace('.', ',');
const hhmm = ms => { const m = Math.floor(ms / 60000); return Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
function telaProvas() {
  titulo('Provas reais');
  h(`<div class="aviso"><b>Como funciona:</b> as questões são da prova real, aplicada no concurso. Abra o caderno de questões (PDF original) e marque suas respostas no cartão-resposta do app. Ao entregar, o app corrige pelo gabarito oficial e mostra o "Por quê?" de cada questão.</div>`);
  const ps = C.provas || [];
  if (!ps.length) h(`<div class="vazio">Nenhuma prova cadastrada ainda.</div>`);
  h(ps.map(p => { const ult = D.provas.h.filter(x => x.id === p.id).pop(), and = D.provas.r[p.id];
    return `<a class="item" href="#/prova/${p.id}"><span class="selo">${p.ano}</span><div class="info"><div class="t">${esc(p.titulo)}</div><div class="s">${esc(p.banca)} · ${p.q.length} questões${and ? ' · em andamento' : ult ? ` · último: ${ult.acertos}/${ult.total}` : ''}</div></div><span class="seta">›</span></a>`; }).join(''));
  h(`<p class="peq suave" style="text-align:center;margin-top:18px">Questões cujo gabarito mudou por causa de leis novas aparecem com um aviso na correção.</p>`);
}
function telaProva(id, modo, idx) {
  const p = PROVAS[id]; if (!p) return telaProvas();
  if (modo === 'fazer') return folhaProva(p);
  if (modo === 'res') return resultadoProva(p, +idx);
  titulo(p.titulo);
  const and = D.provas.r[p.id], avisos = p.q.filter(q => q.aviso).length;
  h(`<div class="cartao"><h2>${esc(p.orgao)}</h2><div class="peq">${esc(p.cargo)}</div><div class="peq suave">${esc(p.banca)} · aplicada em ${esc(p.data)} · ${p.q.length} questões · ${hhmm(p.duracao * 60000)}</div>
    <div class="btns"><a class="btn" href="#/prova/${p.id}/fazer">${and ? 'Continuar a prova' : 'Começar a prova'}</a><a class="btn sec" href="${esc(p.pdf)}" target="_blank" rel="noopener">Caderno de questões (PDF)</a></div></div>`);
  h(`<h2 class="secao">Matérias</h2><div class="cartao"><table><tr><th>Matéria</th><th>Questões</th>${p.pesos ? '<th>Pontos cada</th>' : ''}</tr>${materiasDe(p).map(m => { const qs = p.q.filter(q => q.m === m); return `<tr><td>${esc(m)}</td><td>${qs[0].n} a ${qs[qs.length - 1].n}</td>${p.pesos ? `<td>${fmtNum(p.pesos[m] || 1)}</td>` : ''}</tr>`; }).join('')}</table></div>`);
  if (avisos) h(`<div class="aviso">${avisos} ${avisos === 1 ? 'questão tem' : 'questões têm'} gabarito de 2014 que mudou com leis novas. Elas aparecem com um aviso na correção.</div>`);
  const hist = D.provas.h.map((x, i) => [x, i]).filter(([x]) => x.id === p.id).reverse();
  if (hist.length) { h(`<h2 class="secao">Suas tentativas</h2>`); h(hist.map(([x, i]) => `<a class="item" href="#/prova/${p.id}/res/${i}"><span class="selo ${x.acertos / x.total >= 0.7 ? 'feito' : ''}">${Math.round(100 * x.acertos / x.total)}%</span><div class="info"><div class="t">${x.acertos} de ${x.total} acertos${x.pontos !== undefined ? ` · ${fmtNum(x.pontos)} pontos` : ''}</div><div class="s">${new Date(x.d).toLocaleDateString('pt-BR')} · ${hhmm(x.tempo)}</div></div><span class="seta">›</span></a>`).join('')); }
  h(`<p class="peq suave">Fonte: ${esc(p.fonte)}. <a href="${esc(p.gabpdf)}" target="_blank" rel="noopener">Ver o gabarito oficial (PDF)</a></p>`);
}
function folhaProva(p) {
  titulo(p.titulo);
  const r = D.provas.r[p.id] || (D.provas.r[p.id] = { ini: Date.now(), resp: {} }); salvar();
  h(`<div class="relogio"><span id="pvt"></span><span id="pvn"></span></div>`);
  h(`<div class="aviso">Leia as questões no caderno (PDF) e marque aqui. Pode sair e voltar: suas marcações e o tempo ficam salvos.<div class="btns"><a class="btn sec" href="${esc(p.pdf)}" target="_blank" rel="noopener">Abrir o caderno de questões (PDF)</a></div></div>`);
  materiasDe(p).forEach(m => {
    h(`<h2 class="secao">${esc(m)}</h2>`);
    h(`<div class="cartao folha">${p.q.filter(q => q.m === m).map(q => `<div class="linha-resp" data-n="${q.n}"><span class="nq">${q.n}</span>${'ABCDE'.split('').map(l => `<button class="bolha ${r.resp[q.n] === l ? 'on' : ''}" data-l="${l}">${l}</button>`).join('')}</div>`).join('')}</div>`);
  });
  h(`<div class="btns" style="margin-top:14px"><button class="btn largo ok" id="pventrega">Entregar e corrigir</button><button class="btn sec largo" id="pvdesc">Recomeçar do zero</button></div>`);
  const placar = () => {
    const ms = Date.now() - r.ini, resta = p.duracao * 60000 - ms;
    $('#pvt').textContent = resta > 0 ? 'Resta ' + hhmm(resta) : 'Tempo esgotado (' + hhmm(ms) + ')';
    $('#pvn').textContent = Object.keys(r.resp).length + ' de ' + p.q.length + ' marcadas';
  };
  placar(); const tm = setInterval(placar, 20000); aoSair = () => clearInterval(tm);
  tela.addEventListener('click', ev => {
    const b = ev.target.closest('.bolha'); if (!b) return;
    const n = b.closest('.linha-resp').dataset.n, l = b.dataset.l;
    if (r.resp[n] === l) delete r.resp[n]; else r.resp[n] = l;
    b.parentNode.querySelectorAll('.bolha').forEach(z => z.classList.toggle('on', r.resp[n] === z.dataset.l));
    salvar(); placar();
  });
  const confirma = (b, txt, fn) => b.addEventListener('click', () => { if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = txt; return; } fn(); });
  const falta = () => p.q.length - Object.keys(r.resp).length;
  confirma($('#pventrega'), 'Toque de novo para entregar' , () => {
    let acertos = 0, pontos = 0;
    p.q.forEach(q => { if (r.resp[q.n] === q.a) { acertos++; pontos += p.pesos ? p.pesos[q.m] || 1 : 1; } });
    D.provas.h.push({ id: p.id, d: Date.now(), tempo: Date.now() - r.ini, acertos, total: p.q.length, pontos, resp: r.resp });
    delete D.provas.r[p.id]; salvar();
    location.hash = `#/prova/${p.id}/res/${D.provas.h.length - 1}`;
  });
  $('#pventrega').addEventListener('click', () => { if ($('#pventrega').dataset.ok && falta()) $('#pventrega').textContent = `Faltam ${falta()} em branco. Toque de novo para entregar`; });
  confirma($('#pvdesc'), 'Toque de novo para apagar as marcações', () => { delete D.provas.r[p.id]; salvar(); ir(); });
}
let soErradasProva = false;
function resultadoProva(p, i) {
  const x = D.provas.h[i]; if (!x || x.id !== p.id) return telaProva(p.id);
  titulo('Correção: ' + p.titulo);
  h(`<div class="cartao" style="text-align:center"><div class="num">${x.acertos}/${x.total}</div><div class="peq suave">${Math.round(100 * x.acertos / x.total)}% de acertos${p.pesos ? ` · ${fmtNum(x.pontos)} de ${fmtNum(pontosMax(p))} pontos` : ''} · ${hhmm(x.tempo)} de prova</div></div>`);
  h(`<div class="cartao"><table><tr><th>Matéria</th><th>Acertos</th></tr>${materiasDe(p).map(m => { const qs = p.q.filter(q => q.m === m), a = qs.filter(q => x.resp[q.n] === q.a).length; return `<tr><td>${esc(m)}</td><td>${a} de ${qs.length}</td></tr>`; }).join('')}</table></div>`);
  h(`<div class="chips" id="pvf"><button class="chip ${soErradasProva ? '' : 'on'}" data-f="">Todas</button><button class="chip ${soErradasProva ? 'on' : ''}" data-f="1">Só as que errei</button></div><div id="pvl"></div>`);
  const lista = () => {
    $('#pvl').innerHTML = '';
    p.q.filter(q => !soErradasProva || x.resp[q.n] !== q.a).forEach(q => {
      const v = x.resp[q.n], ok = v === q.a, el = document.createElement('div'); el.className = 'q';
      el.innerHTML = `<span class="tag">Questão ${q.n} · ${esc(q.m)}</span><div class="enun">${esc(q.t)}</div>
        <div class="coment ${ok ? 'ok' : 'erro'}"><b>${ok ? 'Você acertou: ' + q.a : v ? `Você marcou ${v}. Gabarito oficial: ${q.a}` : `Em branco. Gabarito oficial: ${q.a}`}</b></div>
        ${q.aviso ? `<div class="aviso" style="margin:8px 0 0">⚠ ${esc(q.aviso)}</div>` : ''}
        <div class="explica"><div class="explica-t">Por quê?</div>${esc(q.x)}</div>${ok ? '' : '<div class="btns"><button class="btn sec" data-fcp>+ Criar flashcard desta questão</button></div>'}`;
      const b = el.querySelector('[data-fcp]');
      if (b) b.addEventListener('click', () => formCartaoAqui(b.parentNode, '', { f: `${p.titulo}, questão ${q.n} (${q.m}): ${q.t}`, v: 'Resposta: ' + q.a + '\n\n' + q.x }));
      $('#pvl').appendChild(el);
    });
    if (!$('#pvl').children.length) $('#pvl').innerHTML = '<div class="vazio">Nenhuma questão errada. Parabéns!</div>';
  };
  lista();
  $('#pvf').addEventListener('click', ev => { const b = ev.target.closest('.chip'); if (!b) return; soErradasProva = !!b.dataset.f; $('#pvf').querySelectorAll('.chip').forEach(z => z.classList.toggle('on', z === b)); lista(); });
  h(`<div class="btns" style="margin-top:14px"><a class="btn sec" href="${esc(p.pdf)}" target="_blank" rel="noopener">Rever o caderno (PDF)</a><a class="btn" href="#/prova/${p.id}">Voltar à prova</a></div>`);
}

/* ---------- LOGIN ---------- */
function telaLogin() {
  titulo('PRF 2027');
  h(`<div class="cartao" style="max-width:420px;margin:24px auto 12px"><div style="text-align:center;margin-bottom:10px"><img src="icon-192.png" alt="" width="84" height="84" style="border-radius:18px"></div>
    <h2 style="text-align:center">Entrar</h2>
    <form id="flogin" autocomplete="on">
      <label class="peq suave" for="lu">Usuário</label>
      <input id="lu" name="username" autocomplete="username" autocapitalize="none" required style="width:100%;font:inherit;padding:11px;border-radius:10px;border:1px solid var(--borda);background:var(--cartao);color:var(--texto);margin:4px 0 12px">
      <label class="peq suave" for="ls">Senha</label>
      <input id="ls" name="password" type="password" inputmode="numeric" autocomplete="current-password" required style="width:100%;font:inherit;padding:11px;border-radius:10px;border:1px solid var(--borda);background:var(--cartao);color:var(--texto);margin:4px 0 14px">
      <button class="btn largo" type="submit">Entrar</button>
      <div id="lmsg" class="peq" style="color:var(--erro);margin-top:8px;min-height:20px"></div>
    </form></div>
    <p class="peq suave" style="text-align:center">Cada pessoa tem o seu próprio progresso neste aparelho.</p>`);
  $('#flogin').addEventListener('submit', async ev => {
    ev.preventDefault();
    const u = $('#lu').value.trim().toLowerCase(), s = $('#ls').value.trim();
    if (USUARIOS[u] && await hashSenha(u, s) === USUARIOS[u].hash) { entrar(u); location.hash = '#/hoje'; ir(); }
    else { $('#lmsg').textContent = 'Usuário ou senha incorretos.'; $('#ls').value = ''; }
  });
}

/* ---------- início ---------- */
$('#usuario').addEventListener('click', sair);
mostrarUsuario();
ir();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
