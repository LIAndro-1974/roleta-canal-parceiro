// Roleta do Canal Parceiro · BB Consórcios
// Telas do app. Toda regra que vale prêmio roda no banco (supabase/schema.sql).
{
const CFG = window.ROLETA_CONFIG || {};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl = n => Number(n || 0).toLocaleString('pt-BR', {style:'currency', currency:'BRL', maximumFractionDigits:0});
const dt = t => t ? new Date(t).toLocaleString('pt-BR', {dateStyle:'short', timeStyle:'short'}) : '';
const DIA = 864e5, pad = n => String(n).padStart(2,'0');
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const nomeMes = k => k ? MESES[+k.slice(5)-1] + ' de ' + k.slice(0,4) : '';
const isoLocal = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d).getTime(); };
const hojeISO = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()); };
const ddmm = t => { const d = new Date(t); return pad(d.getDate()) + '/' + pad(d.getMonth()+1); };
const semana = t => { const x = new Date(t); x.setHours(0,0,0,0); x.setDate(x.getDate() - ((x.getDay()+6)%7)); return x.getTime(); };
const mes = t => { const x = new Date(t); return x.getFullYear() + '-' + pad(x.getMonth()+1); };
const mesSemana = t => mes(semana(t) + 3*DIA);
const views = ['v-entrar','v-recuperar','v-cad','v-home','v-quiz','v-roda','v-fim','v-login','v-admin'];
const show = v => { document.body.classList.toggle('modo-roleta', v === 'v-roda'); views.forEach(x => $(x).classList.toggle('hide', x !== v)); $('status').classList.add('hide'); window.scrollTo(0,0); if (typeof renderTeaser === 'function') renderTeaser(); };
const msg = (el, t, ok) => { $(el).textContent = t; $(el).classList.toggle('hide', !t); $(el).classList.toggle('okmsg', !!ok); };
const reChaveP = /^P\d{7}$/, reLogin = /^F\d{7}$/, reSenha = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9]{8,}$/;
const DOM = CFG.EMAIL_DOMINIO || 'roleta-canalparceiro.com.br';
const emailVend = c => c.toLowerCase() + '@vendedor.' + DOM, emailAdm = c => c.toLowerCase() + '@admin.' + DOM;

const PREMIOS = [
 {id:'l500',label:'500 pontos Livelo'},{id:'brinde',label:'Brinde BB Consórcios'},{id:'l1000',label:'1.000 pontos Livelo'},
 {id:'again',label:'Gire de novo!'},{id:'l3000',label:'3.000 pontos Livelo'},{id:'cine',label:'Ingresso de cinema'},{id:'cel',label:'1 celular'},
 {id:'mt1',label:'Moto elétrica 32 km/h'},{id:'mt2',label:'Moto elétrica acima de 32 km/h'}];
// grandes prêmios: limite mensal e cor própria na roleta (o limite que vale é o do banco)
const GP=['cel','mt1','mt2'],GPN={cel:'Celular',mt1:'Moto elétrica 32 km/h',mt2:'Moto elétrica acima de 32 km/h'},GPC={cel:'#0a7d3b',mt1:'#f07c12',mt2:'#2563eb'};
const LIM_PADRAO = { cel: 1, mt1: 2, mt2: 2, cine: 30 };
const SEGS=['l500','brinde','l1000','again','l500','l3000','mt1','l1000','cine','again','brinde','l1000','cel','l500','l3000','brinde','l1000','mt2','cine','brinde','l3000','l1000','l500','again'];
const ROT={l500:'500 LIVELO',brinde:'BRINDE BBC',l1000:'1.000 LIVELO',again:'GIRE +1',l3000:'3.000 LIVELO',cine:'CINEMA',cel:'CELULAR',mt1:'MOTO 32 KM/H',mt2:'MOTO >32 KM/H'};
const STATUS = ['Aguardando validação','Validada – a entregar','Entregue','Recusada'];
const FOTO_ST = ['Em análise','Aprovada para o cartaz','Recusada: envie outra foto'];
const SELOS = [[4,'Estrela do Filme'],[3,'Protagonista'],[2,'Em Cena'],[1,'Estreia']];
const selo = n => n > 0 ? (SELOS.find(([m]) => n >= m) || SELOS[3])[1] : '';
const TCHAU=[
 n=>`${n}, você é protagonista de Parceiros: O Filme! Cada proposta é uma nova cena.`,
 n=>`Valeu, ${n}! Quem larga na frente escreve o roteiro. O próximo giro está na sua próxima venda.`,
 n=>`${n}, todo grande sucesso começa na estreia, e o seu filme já começou. Não perca a próxima sessão!`,
 n=>`Mandou bem, ${n}! A estreia é sua. Siga vendendo e volte para girar de novo.`
];

if (!window.supabase || !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY || CFG.SUPABASE_URL.includes('SEU-PROJETO')) {
  $('status').textContent = 'App não configurado: preencha o arquivo config.js com o endereço e a chave pública do Supabase.';
  throw new Error('config ausente');
}
// a sessão fica só nesta aba: ao fechar, o próximo acesso começa do zero (bom para aparelho compartilhado)
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { storage: window.sessionStorage, persistSession: true } });

let campanha = { aberta: false }, painel = null, perfil = null, temp = {nome:'Parte 1', ini:'2027-01-02', fim:'2027-03-31'};
let atual = null, quizSet = [], respostas = [], quizFase = 'responder', rot = 0, girando = false, fim = false, ultimoPremio = null, papel = null, adm = null;

async function rpc(nome, args) {
  const { data, error } = await sb.rpc(nome, args || {});
  if (error) throw new Error(error.message);
  if (data && data.erro) { const e = new Error(data.erro); e.negocio = true; throw e; }
  return data;
}
const erroTxt = e => e && e.negocio ? e.message : 'Não foi possível concluir agora. Verifique a conexão e tente de novo.';

// ---------- semanas e constância (exibição; as regras valem no servidor) ----------
function semanasDoMes(k) { const [y,m] = k.split('-').map(Number); let w = semana(new Date(y,m-1,1).getTime()); const out = [];
  for (let i = 0; i < 7; i++, w = semana(w + 7*DIA + DIA/2)) { const mk = mesSemana(w); if (mk === k) out.push(w); else if (mk > k) break; } return out; }
const girosValidos = () => (painel?.giros || []).filter(g => !g.bonus_mes && g.status !== 'Recusada').map(g => ({...g, t: isoLocal(g.dia)}));
function sequencia(gv, ref) { const at = new Set(gv.map(g => semana(g.t))); let w = semana(ref); if (!at.has(w)) w = semana(w - 7*DIA + DIA/2); let n = 0;
  while (at.has(w)) { n++; w = semana(w - 7*DIA + DIA/2); } return n; }
function semanasTemp() { const a = isoLocal(temp.ini), b = isoLocal(temp.fim); if (!(b >= a)) return []; let w = semana(a); const out = [];
  for (let i = 0; i < 60 && w <= b; i++, w = semana(w + 7*DIA + DIA/2)) { const q = w + 3*DIA; if (q >= a && q < b + DIA) out.push(w); } return out; }
function estadoTemp(gv) { const ws = semanasTemp(), agora = Date.now(), at = new Set(gv.map(g => semana(g.t)));
  const feitas = ws.filter(w => at.has(w)).length, perdida = ws.find(w => w + 7*DIA <= agora && !at.has(w));
  return { ws, feitas, perdida, acabou: agora >= isoLocal(temp.fim) + DIA, comecou: agora >= isoLocal(temp.ini) }; }
// sessão = semana da temporada (1, 2, 3...); 0 = fora da temporada
function episodio() { const a = isoLocal(temp.ini), b = isoLocal(temp.fim), hoje = Date.now(); if (hoje < a || hoje >= b + DIA) return 0;
  // se a temporada começa no meio da semana, esses dias entram no Sessão 1 junto com a semana seguinte (ex.: 02/01 a 10/01)
  const base = semana(a) === a ? a : semana(a) + 7*DIA;
  return hoje < base ? 1 : Math.floor((semana(hoje) - base) / (7*DIA) + 0.5) + 1; }
const tituloTemp = () => { if (!campanha.aberta) return temp.nome + ' · Estreia em ' + ddmm(isoLocal(temp.ini)); const e = episodio(); return temp.nome + (e ? ' · Sessão ' + e : ''); };
function atualizaCabecalho() { $('hdr-temp').textContent = tituloTemp();
  $('hdr-extra').textContent = ' · ' + ddmm(isoLocal(temp.ini)) + ' a ' + ddmm(isoLocal(temp.fim)) + '/' + temp.fim.slice(0,4) + ' · BB Consórcios'; }
const chamar = () => (perfil?.apelido || '').trim() || (perfil?.nome || '').split(' ')[0] || 'Vendedor';
const girosSemana = () => painel?.giros_semana || 0;

// ---------- roleta ----------
function desenha() {
  const n = SEGS.length, R = 88, r0 = 34, cx = 100, cy = 100, st = 360/n, P = (rr, ang) => { const t = (ang - 90)*Math.PI/180; return [(cx + rr*Math.cos(t)).toFixed(2), (cy + rr*Math.sin(t)).toFixed(2)]; };
  let h = `<circle cx="100" cy="100" r="99.5" fill="#2a1608" stroke="#d4af37" stroke-width="1.6"/><circle cx="100" cy="100" r="91" fill="#120a04" stroke="#d4af37" stroke-width="1"/>`;
  h += `<g>${Array.from({length:24}, (_, k) => { const [x,y] = P(95.5, k*15 + 7.5); return `<circle class="lamp" cx="${x}" cy="${y}" r="1.9"/>`; }).join('')}</g>`;
  SEGS.forEach((id, i) => {
    const a0 = i*st, a1 = (i+1)*st, [x0,y0] = P(R,a0), [x1,y1] = P(R,a1), [x2,y2] = P(r0,a1), [x3,y3] = P(r0,a0);
    const cor = GPC[id] || (i % 2 ? '#111111' : '#c8102e');
    h += `<path d="M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z" fill="${cor}" stroke="#d4af37" stroke-width=".6"/>`;
    const mid = a0 + st/2, ym = cy - (R + r0)/2 - 2;
    h += `<g transform="rotate(${mid} ${cx} ${cy})"><text x="${cx}" y="${ym}" transform="rotate(-90 ${cx} ${ym})" text-anchor="middle" dominant-baseline="central" font-family="Archivo" font-weight="800" font-size="${ROT[id].length > 9 ? 5.6 : 6.4}" fill="#fff">${esc(ROT[id])}</text></g>`;
  });
  h += `<circle cx="100" cy="100" r="${r0}" fill="#1a0f06" stroke="#d4af37" stroke-width="1.2"/><g stroke="#d4af37" stroke-width="3" stroke-linecap="round"><line x1="100" y1="80" x2="100" y2="120"/><line x1="80" y1="100" x2="120" y2="100"/></g><circle cx="100" cy="100" r="7" fill="#d4af37"/><circle cx="100" cy="100" r="3" fill="#fff6d0"/>`;
  $('wheel').innerHTML = h;
}
let ac = null;
function som(f, d, v, t0) { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (t0 || 0);
  o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); } catch (e) {} }
function confete() { const cores = ['#ffd400','#3ddc97','#ff6b6b','#ffffff','#5b7cff'];
  for (let k = 0; k < 70; k++) { const s = document.createElement('span'); s.className = 'conf'; s.style.left = Math.random()*100 + 'vw'; s.style.background = cores[k % cores.length];
    s.style.animationDuration = (1.6 + Math.random()*1.6) + 's'; s.style.animationDelay = Math.random()*.4 + 's'; document.body.appendChild(s); setTimeout(() => s.remove(), 3800); } }
function anima(ate, dur) {
  return new Promise(ok => { const ini = rot, t0 = performance.now(), seg = 360/SEGS.length, voltasBola = 6 + Math.random()*2; let ult = -1, tick = 0;
    const ease = t => 1 - Math.pow(1 - t, 3.2), ball = $('ball');
    const passo = agora => { const t = Math.min(1, (agora - t0)/dur), e = ease(t); rot = ini + (ate - ini)*e; $('wheel').style.transform = `rotate(${rot}deg)`;
      const ba = -voltasBola*360*(1 - ease(Math.min(1, t*1.08))), cai = t < .62 ? 0 : Math.min(1, (t - .62)/.3), pulo = t > .62 && t < .95 ? Math.abs(Math.sin(t*60))*2.2*(1 - cai) : 0;
      const br = 95 - 23*cai*cai + pulo, rad = ba*Math.PI/180; ball.setAttribute('cx', (100 + br*Math.sin(rad)).toFixed(2)); ball.setAttribute('cy', (100 - br*Math.cos(rad)).toFixed(2));
      const idx = Math.floor(((360 - rot % 360) % 360)/seg);
      if (idx !== ult && agora - tick > 30) { ult = idx; tick = agora; som(1500, .025, .035); $('pin').animate([{transform:'translateX(-50%) rotate(-20deg)'},{transform:'translateX(-50%) rotate(0)'}], {duration:90}); }
      t < 1 ? requestAnimationFrame(passo) : ok(); };
    requestAnimationFrame(passo); });
}
async function girar() {
  if (girando) return; girando = true; $('b-girar').disabled = true; $('res').textContent = ''; $('res-txt').textContent = ''; $('res').classList.remove('pop');
  let r;
  try { r = await rpc('girar', { p_sessao: atual.sessao }); }
  catch (e) { $('res-txt').textContent = erroTxt(e); girando = false; $('b-girar').disabled = false; return; }
  const casas = SEGS.map((id, j) => id === r.premio_id ? j : -1).filter(j => j >= 0), j = casas[Math.floor(Math.random()*casas.length)];
  const seg = 360/SEGS.length, centro = j*seg + seg/2, jit = (Math.random() - .5)*seg*.5;
  const alvo = rot + 360*(16 + Math.floor(Math.random()*3)) + (((360 - centro - jit) - (rot % 360)) % 360 + 360) % 360;
  $('wbox').classList.add('spin'); await anima(alvo, 10000); $('wbox').classList.remove('spin');
  void $('res').offsetWidth; $('res').classList.add('pop');
  if (r.premio_id === 'again') { $('res').textContent = 'Gire de novo!'; $('res-txt').textContent = 'A roleta te deu mais uma chance. Gire outra vez!';
    som(660, .12, .08); som(990, .18, .08, .12); girando = false; $('b-girar').disabled = false; return; }
  $('res').textContent = r.premio; $('res-txt').textContent = 'Parabéns!';
  [523,659,784,1047].forEach((f, k) => som(f, .22, .08, k*.12)); confete();
  $('b-girar').classList.add('hide'); ultimoPremio = r;
  const antes = sequencia(girosValidos(), Date.now()), semanaNova = !atual.bonus && !girosValidos().some(g => semana(g.t) === semana(Date.now()));
  await carregaPainel();
  const depois = sequencia(girosValidos(), Date.now());
  setTimeout(() => encerra(r, semanaNova && selo(depois) !== selo(antes) ? selo(depois) : '', depois), 2200);
  girando = false;
}
function evolucao() {
  const gv = girosValidos(), agora = Date.now(), k = mesSemana(agora), ws = semanasDoMes(k), at = new Set(gv.map(g => semana(g.t))), seq = sequencia(gv, agora);
  const feitas = ws.filter(w => at.has(w)).length, perdidas = ws.filter(w => w + 7*DIA <= agora && !at.has(w)), futuras = ws.filter(w => w > semana(agora));
  const prox = [[1,'Em Cena'],[2,'Protagonista'],[3,'Estrela do Filme']].find(([n]) => seq === n);
  const pSelo = seq >= 4 ? 'Você está no selo máximo, Estrela do Filme. Mantenha a sequência!' : prox ? `Próximo selo: <b>${esc(prox[1])}</b>. Gire também na semana de ${ddmm(semana(agora) + 7*DIA)} a ${ddmm(semana(agora) + 13*DIA)}.` : 'Gire nesta semana para ganhar o selo Estreia.';
  let pBonus;
  if (perdidas.length) pBonus = `Neste mês ficou sem giro a semana de ${ddmm(perdidas[0])}, então o giro bônus de ${esc(nomeMes(k))} não sai mais. No mês seguinte começa uma nova chance: gire em todas as semanas.`;
  else if (!futuras.length && feitas === ws.length) pBonus = `<b>Giro bônus garantido!</b> Você girou em todas as ${ws.length} semanas de ${esc(nomeMes(k))}. Ele fica disponível quando o mês fechar.`;
  else pBonus = `Para o <b>giro bônus</b> de ${esc(nomeMes(k))}: ${feitas} de ${ws.length} semanas feitas. Falta${futuras.length > 1 ? 'm' : ''} ${futuras.length} semana${futuras.length > 1 ? 's' : ''}: ${futuras.map(w => ddmm(w) + ' a ' + ddmm(w + 6*DIA)).join(' · ')}.`;
  const e = estadoTemp(gv);
  const pCartaz = e.ws.length && e.comecou ? `<p class="passo">Cartaz da ${esc(temp.nome)}: ${e.feitas} de ${e.ws.length} semanas com venda. ${e.perdida ? 'Nesta parte o cartaz não sai mais, mas a próxima vem aí.' : 'Venda em todas as semanas para ganhar seu lugar no cartaz.'}</p>` : '';
  return `<h3>Sua evolução na Parte 1</h3><p class="mut small" style="margin:0">${seq ? `Selo atual: <b style="color:var(--acc)">${esc(selo(seq))}</b> · ${seq} semana${seq > 1 ? 's' : ''} seguida${seq > 1 ? 's' : ''}` : 'Ainda sem selo'}</p>
    <div class="sems">${ws.map((w, i) => `<div class="sem${at.has(w) ? ' on' : ''}${w === semana(agora) ? ' atual' : ''}"><b>${at.has(w) ? '✓' : (w + 7*DIA <= agora ? '✗' : '·')}</b>Semana ${i+1}<br><span class="mut small">${ddmm(w)} a ${ddmm(w + 6*DIA)}</span></div>`).join('')}</div>
    <p class="passo">${pSelo}</p><p class="passo">${pBonus}</p>${pCartaz}`;
}
function encerra(r, novoSelo, seq) {
  $('fim-premio').textContent = r.premio;
  $('fim-regra').textContent = (['mt1','mt2'].includes(r.premio_id) ? 'A moto elétrica é paga com uma cota de consórcio quitada e contemplada, sem custo adicional para você, e entregue em até 60 dias após a conquista. ' : r.premio_id === 'cine' ? 'O ingresso é enviado como voucher digital ao seu e-mail cadastrado, em até 30 dias após a validação. ' : r.premio_id === 'cel' ? 'O celular é pago com uma cota de consórcio de Outros Bens Móveis quitada e contemplada, sem custo adicional para você, e entregue em até 60 dias após a conquista. ' : '')
    + 'O prêmio é liberado depois que a BB Consórcios validar a proposta e a 1ª parcela estiver paga.';
  $('fim-selo').innerHTML = novoSelo ? `<span class="selo">Novo selo: ${esc(novoSelo)} <small>${seq} semana${seq > 1 ? 's' : ''} seguida${seq > 1 ? 's' : ''}</small></span>` : '';
  $('fim-evo').innerHTML = evolucao();
  $('fim-msg').textContent = TCHAU[Math.floor(Math.random()*TCHAU.length)](chamar());
  const rest = Math.max(0, 2 - girosSemana());
  $('fim-prox').textContent = rest > 0 ? `Você ainda tem ${rest} giro${rest > 1 ? 's' : ''} nesta semana. Vendeu outra proposta? Registre e gire de novo.` : `Você usou seus 2 giros desta semana. Na segunda-feira (${ddmm(semana(Date.now()) + 7*DIA)}) tem giro novo: siga vendendo!`;
  $('b-inicio').textContent = rest > 0 ? 'Registrar outra venda' : 'Voltar ao início';
  atual = null; fim = true; show('v-fim');
}
$('b-girar').addEventListener('click', girar);
$('b-inicio').addEventListener('click', () => { fim = false; atual = null; home(); });
$('b-sair').addEventListener('click', () => sair());

// ---------- quiz ----------
function mostraQuiz(questoes) {
  quizSet = questoes; respostas = questoes.map(() => null);
  $('qs').innerHTML = quizSet.map((q, qi) => `<div class="q"><b>${qi+1}. ${esc(q.pergunta)}</b>${q.opcoes.map((o, oi) => `<button type="button" class="opt" data-q="${qi}" data-o="${oi}">${esc(o)}</button>`).join('')}</div>`).join('');
  quizFase = 'responder'; $('b-quiz').textContent = 'Conferir respostas'; $('b-quiz').disabled = false; msg('quiz-msg', '');
  $('quiz-prop').textContent = atual.bonus ? 'Giro bônus da Constância · ' + nomeMes(atual.bonus) : 'Proposta ' + atual.num + ' · venda em ' + ddmm(isoLocal(atual.dataVenda)) + ' · ' + atual.seg + ' · ' + brl(atual.val);
  show('v-quiz');
}
function abreRoleta() { $('roda-temp').textContent = tituloTemp(); $('roda-prop').textContent = atual.bonus ? 'Giro bônus da Constância' : 'Proposta ' + atual.num;
  $('res').textContent = ''; $('res-txt').textContent = ''; $('b-girar').classList.remove('hide'); $('b-girar').disabled = false; desenha(); show('v-roda'); }
$('qs').addEventListener('click', e => { const b = e.target.closest('.opt'); if (!b || quizFase !== 'responder') return; const q = +b.dataset.q; respostas[q] = +b.dataset.o;
  document.querySelectorAll(`.opt[data-q="${q}"]`).forEach(x => x.classList.toggle('sel', x === b)); });
$('b-quiz').addEventListener('click', async () => {
  if (quizFase === 'passou') return abreRoleta();
  if (quizFase === 'falhou') return mostraQuiz(atual.proximas);
  if (respostas.includes(null)) return msg('quiz-msg', 'Responda as 3 perguntas.');
  $('b-quiz').disabled = true;
  let r; try { r = await rpc('responder_quiz', { p_sessao: atual.sessao, p_respostas: respostas }); } catch (e) { $('b-quiz').disabled = false; return msg('quiz-msg', erroTxt(e)); }
  $('b-quiz').disabled = false;
  (r.resultado || []).forEach((res, qi) => { const q = quizSet[qi], bs = document.querySelectorAll(`.opt[data-q="${qi}"]`);
    bs.forEach(b => { const o = +b.dataset.o; b.disabled = true; b.classList.remove('sel'); if (o === res.correta) b.classList.add('ok'); else if (o === respostas[qi]) b.classList.add('bad'); });
    const p = document.createElement('p'); p.className = 'exp' + (res.acertou ? '' : ' bad'); p.textContent = (res.acertou ? 'Certo! ' : 'Resposta certa: ' + q.opcoes[res.correta] + '. ') + res.explicacao; bs[bs.length-1].after(p); });
  if (r.aprovado) { quizFase = 'passou'; msg('quiz-msg', `Você acertou ${r.acertos} de 3! Confira o gabarito e vá para a roleta.`, true); $('b-quiz').textContent = 'Ir para a roleta'; }
  else { quizFase = 'falhou'; atual.proximas = r.proximas; msg('quiz-msg', `Você acertou ${r.acertos} de 3. Veja as respostas certas acima e tente de novo com outras perguntas.`); $('b-quiz').textContent = 'Tentar com novas perguntas'; }
});

// ---------- acesso do vendedor ----------
let primeiroAcesso = false;
function telaEntrar(novo) { primeiroAcesso = !!novo; $('ent-tit').textContent = novo ? 'Primeiro acesso: crie sua senha' : 'Entre para jogar';
  $('ent-sub').textContent = novo ? 'Informe sua chave P e crie uma senha só sua.' : 'Use sua chave P e sua senha.';
  $('e-conf-box').classList.toggle('hide', !novo); $('e-conf').required = novo; $('b-entrar').textContent = novo ? 'Criar acesso' : 'Entrar';
  $('b-primeiro').textContent = novo ? 'Já tenho senha' : 'Primeiro acesso'; msg('ent-err', ''); show('v-entrar'); }
$('b-primeiro').addEventListener('click', () => telaEntrar(!primeiroAcesso));
$('f-entrar').addEventListener('submit', async e => { e.preventDefault();
  const chave = $('e-chave').value.trim().toUpperCase(), senha = $('e-senha').value;
  if (!reChaveP.test(chave)) return msg('ent-err', 'Chave P inválida: use P seguido de 7 números.');
  if (!reSenha.test(senha)) return msg('ent-err', 'A senha precisa ter pelo menos 8 caracteres, com letras e números, sem símbolos.');
  $('b-entrar').disabled = true;
  try {
    if (primeiroAcesso) {
      if (senha !== $('e-conf').value) throw Object.assign(new Error('As senhas não conferem.'), {negocio:true});
      const { error } = await sb.auth.signUp({ email: emailVend(chave), password: senha });
      if (error) throw Object.assign(new Error(/registered|exists/i.test(error.message) ? 'Esta chave P já tem acesso. Use "Já tenho senha".' : 'Não foi possível criar o acesso.'), {negocio:true});
    }
    const { error } = await sb.auth.signInWithPassword({ email: emailVend(chave), password: senha });
    if (error) throw Object.assign(new Error('Chave P ou senha incorretas.'), {negocio:true});
    papel = 'vendedor'; $('f-entrar').reset(); await entrouVendedor();
  } catch (err) { msg('ent-err', erroTxt(err)); }
  $('b-entrar').disabled = false;
});
async function carregaPainel() { await carregaCampanha(); painel = await rpc('meu_painel'); perfil = painel.vendedor; if (painel.temporada) temp = painel.temporada; atualizaCabecalho(); }
async function entrouVendedor() { limpaLogins(); $('nsair').classList.remove('hide'); await carregaPainel(); perfil ? home() : preencheCad(); }
$('f-cad').addEventListener('submit', async e => { e.preventDefault();
  try { await rpc('cadastrar', { p_nome: $('c-nome').value, p_apelido: $('c-apelido').value, p_cpf: $('c-cpf').value, p_celular: $('c-cel').value, p_email: $('c-email').value, p_parceiro: $('c-parc').value });
    await carregaPainel(); msg('cad-err', ''); home(); } catch (err) { msg('cad-err', erroTxt(err)); } });
function preencheCad() { if (perfil) { $('c-nome').value = perfil.nome || ''; $('c-apelido').value = perfil.apelido || ''; $('c-cel').value = perfil.celular || ''; $('c-email').value = perfil.email || ''; $('c-parc').value = perfil.parceiro || ''; $('c-cpf').value = ''; $('cad-tit').textContent = 'Atualize seu cadastro'; } $('c-ok').checked = false; show('v-cad'); }
$('b-editar').addEventListener('click', preencheCad);

$('f-prop').addEventListener('submit', async e => { e.preventDefault();
  const num = $('p-num').value, val = parseFloat($('p-val').value.replace(/\./g, '').replace(',', '.')), seg = $('p-seg').value, dataVenda = $('p-data').value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataVenda)) return msg('prop-err', 'Informe a data da venda.');
  const bt = $('f-prop').querySelector('button'); bt.disabled = true;
  try {
    const r = await rpc('iniciar_proposta', { p_numero: num, p_segmento: seg, p_valor: val, p_data: dataVenda });
    if (r.sem_giro) { await carregaPainel(); home(); msg('prop-err', r.mensagem); }
    else { $('f-prop').reset(); atual = { sessao: r.sessao, num: num.replace(/\D/g, '').replace(/^0+/, ''), seg, val, dataVenda }; r.aprovado ? abreRoleta() : mostraQuiz(r.questoes); }
  } catch (err) { msg('prop-err', erroTxt(err)); }
  bt.disabled = false;
});

function constancia() {
  const gv = girosValidos(), agora = Date.now(), k = mesSemana(agora), ws = semanasDoMes(k), at = new Set(gv.map(g => semana(g.t))), seq = sequencia(gv, agora), b = painel.bonus;
  $('cons').innerHTML = (seq ? `<span class="selo">${esc(selo(seq))} <small>${seq} semana${seq > 1 ? 's' : ''} seguida${seq > 1 ? 's' : ''}</small></span>` : '<span class="mut">Gire nesta semana para ganhar seu primeiro selo: Estreia.</span>')
    + `<p class="mut small" style="margin:12px 0 0">Selos: Estreia (1 semana) · Em Cena (2) · Protagonista (3) · Estrela do Filme (4 ou mais seguidas)</p>`
    + `<p style="margin:14px 0 0;font-weight:700">${esc(nomeMes(k))}: ${ws.filter(w => at.has(w)).length} de ${ws.length} semanas com giro</p>`
    + `<div class="sems">${ws.map((w, i) => `<div class="sem${at.has(w) ? ' on' : ''}${w === semana(agora) ? ' atual' : ''}"><b>${at.has(w) ? '✓' : (w + 7*DIA <= agora ? '✗' : '·')}</b>Semana ${i+1}<br><span class="mut small">${ddmm(w)} a ${ddmm(w + 6*DIA)}</span></div>`).join('')}</div>`
    + (b ? `<div class="bonus"><b>Você girou em todas as semanas de ${esc(nomeMes(b))}!</b><p class="mut" style="margin:6px 0 10px">Seu giro bônus vale até o fim do mês seguinte.</p><button id="b-bonus">Usar meu giro bônus</button></div>`
         : `<p class="mut small">Girou em todas as semanas do mês? No fim do mês você ganha 1 giro bônus, que não conta no limite semanal.</p>`);
  const bb = $('b-bonus'); if (bb) bb.addEventListener('click', async () => { try { const r = await rpc('iniciar_bonus'); atual = { sessao: r.sessao, bonus: r.bonus_mes, seg: 'Giro bônus', val: 0 }; mostraQuiz(r.questoes); } catch (err) { alertaHome(erroTxt(err)); } });
}
const alertaHome = t => msg('prop-err', t);
const SILH = '<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><circle cx="32" cy="22" r="12" fill="#d4af3755"/><path d="M10 60c2-14 11-21 22-21s20 7 22 21z" fill="#d4af3755"/></svg>';
async function renderCartaz() {
  const e = estadoTemp(girosValidos()), f = painel.foto, recusada = f && f.status === FOTO_ST[2];
  let url = null; if (f && !recusada) { const { data } = await sb.storage.from('cartaz').createSignedUrl(f.caminho, 3600); url = data?.signedUrl; }
  $('cartaz').innerHTML = `<div class="ct">Parceiros: <em>O Filme</em></div><div class="cs">${esc(temp.nome)} · Protagonistas</div>`
    + (url ? `<div class="slot foto"><img alt="Foto de ${esc(chamar())} para o cartaz" src="${esc(url)}"></div><div class="cn">${esc(chamar())}</div>`
           : `<div class="slot"><div>${SILH}<div class="reserva">Reservado ao<br>Protagonista<br>do Filme</div></div></div><div class="cn mut">Sua foto aqui</div>`);
  const pct = e.ws.length ? Math.round(e.feitas/e.ws.length*100) : 0;
  let h = `<p style="margin:0;font-weight:800">${e.feitas} de ${e.ws.length} semanas da parte com venda</p><div class="barra"><i style="width:${pct}%"></i></div>
    <p class="mut small">${esc(temp.nome)}: ${ddmm(isoLocal(temp.ini))} a ${ddmm(isoLocal(temp.fim))}. Contam as semanas de segunda a domingo cuja quinta-feira cai dentro da parte.</p>`;
  if (f && !recusada) h += `<p class="okmsg" style="font-weight:800">Foto enviada! Situação: ${esc(f.status)}.</p><p class="mut">Quando aprovada, sua foto entra no cartaz do filme publicado no Portal Parceiro.</p>`;
  else if (painel.pode_foto) h += `<div class="up"><b>Parabéns, ${esc(chamar())}! Você vendeu em todas as semanas da parte.</b>${recusada ? '<p class="err">A foto anterior não foi aprovada. Envie outra.</p>' : ''}
     <p class="mut small">Envie uma foto de rosto, bem iluminada, sem óculos escuros e sem outras pessoas. JPG, PNG ou WEBP.</p>
     <input id="f-foto" type="file" accept="image/jpeg,image/png,image/webp">
     <label class="row" style="font-weight:400"><input id="f-ok" type="checkbox" style="width:auto"> Autorizo o uso da minha imagem e do meu nome no cartaz do filme e no Portal Parceiro, para fins de reconhecimento da campanha.</label>
     <p id="foto-err" class="err hide"></p><button id="b-foto" type="button">Enviar minha foto</button></div>`;
  else if (e.perdida) h += `<p>Nesta parte ficou sem venda a semana de ${ddmm(e.perdida)} a ${ddmm(e.perdida + 6*DIA)}, então o cartaz desta vez não sai. Na próxima parte, venda em todas as semanas e garanta seu lugar.</p>`;
  else if (!e.comecou) h += `<p>A parte começa em ${ddmm(isoLocal(temp.ini))}. Venda em todas as semanas para garantir seu lugar no cartaz.</p>`;
  else if (!e.acabou) h += `<p><b>Você está no caminho!</b> Continue vendendo em todas as semanas até ${ddmm(isoLocal(temp.fim))}. Faltam ${e.ws.length - e.feitas} semana${e.ws.length - e.feitas > 1 ? 's' : ''}. Ao fim da parte, o envio da foto é liberado aqui.</p>`;
  $('cartaz-info').innerHTML = h;
  const bf = $('b-foto'); if (bf) bf.addEventListener('click', enviaFoto);
}
async function enviaFoto() {
  const file = $('f-foto').files[0];
  if (!file) return msg('foto-err', 'Escolha uma foto.'); if (!$('f-ok').checked) return msg('foto-err', 'Marque a autorização de uso de imagem.');
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return msg('foto-err', 'Use uma foto JPG, PNG ou WEBP.');
  $('b-foto').disabled = true; msg('foto-err', '');
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1200/Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width*k); cv.height = Math.round(bmp.height*k); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .88));
    const { data: u } = await sb.auth.getUser(), caminho = `${u.user.id}/${Date.now()}.jpg`;
    const { error } = await sb.storage.from('cartaz').upload(caminho, blob, { contentType: 'image/jpeg' }); if (error) throw error;
    await rpc('registrar_foto', { p_caminho: caminho, p_autorizo: true }); await carregaPainel(); renderCartaz();
  } catch (err) { $('b-foto').disabled = false; msg('foto-err', err.negocio ? err.message : 'Não foi possível enviar a foto agora. Tente de novo.'); }
}
function home() {
  show('v-home'); $('ola').textContent = 'Olá, ' + chamar() + '! Vendeu mais uma?';
  const u = girosSemana();
  $('cota').innerHTML = Array.from({length:2}, (_, k) => `<i class="${k < u ? 'usado' : ''}"></i>`).join('') + `<span>${Math.max(0, 2 - u)} de 2 giros disponíveis nesta semana</span>`;
  const hj = hojeISO(); $('p-data').max = hj; if (!$('p-data').value) $('p-data').value = hj;
  const antes = !campanha.aberta || Date.now() < isoLocal(temp.ini), depois = campanha.aberta && Date.now() >= isoLocal(temp.fim) + DIA;
  $('aviso-temp').textContent = antes ? `A ${temp.nome} estreia em ${ddmm(isoLocal(temp.ini))}. Até lá, deixe seu cadastro pronto: os giros começam na estreia.` : depois ? `A ${temp.nome} terminou em ${ddmm(isoLocal(temp.fim))}. Obrigado por participar!` : '';
  $('aviso-temp').classList.toggle('hide', !(antes || depois));
  constancia(); renderCartaz();
  const gs = painel.giros || [];
  $('meus').innerHTML = gs.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Proposta</th><th>Prêmio</th><th>Status</th></tr></thead><tbody>'
    + gs.map(g => `<tr><td>${esc(dt(g.criado_em))}</td><td>${esc(g.bonus_mes ? 'Giro bônus ' + nomeMes(g.bonus_mes) : g.proposta)}</td><td>${esc(g.premio)}</td><td>${esc(g.status)}</td></tr>`).join('') + '</tbody></table></div>' : 'Nenhum giro ainda.';
}

// ---------- vitrine e status da campanha ----------
async function carregaCampanha() { try { const r = await rpc('status_campanha'); campanha = r; if (r.temporada) temp = r.temporada; } catch (e) {} document.body.classList.toggle('so-vitrine', !campanha.aberta && !campanha.cadastro); atualizaCabecalho(); }
function renderTeaser() {
  const t = $('teaser'), fechada = !campanha.aberta;
  t.classList.toggle('hide', !fechada || !['v-entrar','v-cad','v-home'].some(v => !$(v).classList.contains('hide')));
  if (!fechada) return;
  const dias = Math.ceil((isoLocal(temp.ini) - isoLocal(hojeISO())) / DIA);
  t.innerHTML = `<span class="em">EM BREVE</span><h2>${esc(temp.nome)}</h2><b class="dias">${dias > 1 ? 'Faltam ' + dias + ' dias' : dias === 1 ? 'Estreia amanhã!' : 'Estreia em breve!'}</b>
    <p class="mut" style="margin:4px 0 0">Estreia em ${ddmm(isoLocal(temp.ini))}. A cada venda da semana, você responde 3 perguntas e gira a roleta.</p>
    <ul class="pr"><li>Pontos Livelo</li><li>Brindes BB Consórcios</li><li>Ingressos de cinema</li><li>1 celular e 4 motos elétricas todo mês!</li></ul>
    <p class="small mut" style="margin:6px 0 0">${campanha.cadastro ? 'Já crie seu acesso e faça seu cadastro: na estreia, é só vender e girar.' : 'O acesso será liberado aqui. Fique de olho!'}</p>`;
}

// ---------- recuperar senha ----------
$('l-esqueci').addEventListener('click', e => { e.preventDefault(); $('f-rec').reset(); msg('rec-err', ''); $('r-chave').value = $('e-chave').value; show('v-recuperar'); });
$('b-rec-voltar').addEventListener('click', () => telaEntrar(false));
$('f-rec').addEventListener('submit', async e => { e.preventDefault();
  const chave = $('r-chave').value.trim().toUpperCase(), senha = $('r-senha').value;
  if (!reChaveP.test(chave)) return msg('rec-err', 'Chave P inválida: use P seguido de 7 números.');
  if (!reSenha.test(senha)) return msg('rec-err', 'A senha precisa ter pelo menos 8 caracteres, com letras e números, sem símbolos.');
  if (senha !== $('r-conf').value) return msg('rec-err', 'As senhas não conferem.');
  $('b-rec').disabled = true;
  try { await rpc('recuperar_senha', { p_chave: chave, p_cpf: $('r-cpf').value, p_cel4: $('r-cel').value, p_nova: senha });
    telaEntrar(false); $('e-chave').value = chave; msg('ent-err', 'Senha alterada! Entre com a nova senha.', true);
  } catch (err) { msg('rec-err', erroTxt(err)); }
  $('b-rec').disabled = false; });

// ---------- administração ----------
$('f-login').addEventListener('submit', async e => { e.preventDefault();
  const login = $('l-user').value.trim().toUpperCase(), senha = $('l-pass').value;
  if (!reLogin.test(login)) return msg('login-err', 'Login inválido: use F seguido de 7 números.');
  $('b-login').disabled = true;
  try {
    const { error } = await sb.auth.signInWithPassword({ email: emailAdm(login), password: senha });
    if (error) throw Object.assign(new Error('Login ou senha incorretos.'), {negocio:true});
    const ok = await rpc('is_admin'); if (!ok) { await sb.auth.signOut(); throw Object.assign(new Error('Este login não tem acesso à administração.'), {negocio:true}); }
    papel = 'admin'; adm = login; $('f-login').reset(); $('nsair').classList.remove('hide'); await rpc('admin_registro', { p_tipo: 'Login', p_detalhe: 'Acesso ao painel' }); entraAdmin();
  } catch (err) { msg('login-err', erroTxt(err)); }
  $('b-login').disabled = false;
});
let A = { giros: [], vend: {}, ocor: [], fotos: [], questoes: [], pesos: {}, limites: LIM_PADRAO, saiu: {} };
async function carregaAdm() {
  const q = async (t, sel, ord) => { let x = sb.from(t).select(sel || '*'); if (ord) x = x.order(ord, { ascending: false }); const { data, error } = await x.limit(10000); if (error) throw error; return data; };
  const [giros, vend, ocor, fotos, questoes, config] = await Promise.all([q('giros', '*', 'criado_em'), q('vendedores'), q('ocorrencias', '*', 'em'), q('fotos'), q('questoes'), q('config')]);
  A = { giros, vend: Object.fromEntries(vend.map(v => [v.id, v])), ocor, fotos, questoes, pesos: (config.find(c => c.chave === 'pesos') || {}).valor || {}, precos: (config.find(c => c.chave === 'precos') || {}).valor || null, limites: { ...LIM_PADRAO, ...((config.find(c => c.chave === 'limites') || {}).valor || {}) }, saiu: {} };
  giros.filter(g => mes(isoLocal(dt0(g.criado_em))) === mes(Date.now())).forEach(g => A.saiu[g.premio_id] = (A.saiu[g.premio_id] || 0) + 1);
  const t = config.find(c => c.chave === 'temporada'); if (t) temp = t.valor; atualizaCabecalho();
}
function renderCamp() { const on = !!campanha.aberta;
  $('camp-status').textContent = on ? 'ABERTA' : 'FECHADA'; $('camp-status').className = 'status-camp ' + (on ? 'on' : 'off');
  $('camp-txt').textContent = on ? 'Os vendedores estão registrando propostas e girando a roleta.' : `Os vendedores veem a vitrine "Em breve" e podem criar acesso e cadastro, mas ainda não giram. Abra no dia da estreia (${ddmm(isoLocal(temp.ini))}).`;
  $('b-camp').textContent = on ? 'Fechar campanha' : 'Abrir campanha'; delete $('b-camp').dataset.confirmar; $('camp-msg').textContent = ''; }
function renderCad() { const on = !!campanha.cadastro, aberta = !!campanha.aberta;
  $('cad-status').textContent = on ? 'LIBERADO' : 'BLOQUEADO'; $('cad-status').className = 'status-camp ' + (on ? 'on' : 'off');
  $('cad-txt').textContent = aberta ? 'Com a campanha aberta, o cadastro fica sempre liberado.' : on ? 'Os vendedores já podem criar acesso e fazer o cadastro, mas ainda não giram.' : 'O link mostra só a vitrine "Em breve": sem tela de login, sem cadastro e sem as regras. Ideal enquanto o regulamento está em aprovação.';
  $('b-cad').textContent = on ? 'Bloquear cadastro' : 'Liberar cadastro'; $('b-cad').disabled = aberta; delete $('b-cad').dataset.confirmar; $('cad-msg').textContent = ''; }
$('b-cad').addEventListener('click', async () => { const b = $('b-cad'), liberar = !campanha.cadastro;
  if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = liberar ? 'Confirmar: LIBERAR cadastro' : 'Confirmar: BLOQUEAR cadastro'; return; }
  b.disabled = true; try { await rpc('admin_cadastro', { p_liberado: liberar }); await carregaCampanha(); renderCad(); } catch (e) { $('cad-msg').textContent = erroTxt(e); } b.disabled = false; renderCad(); });
$('b-camp').addEventListener('click', async () => { const b = $('b-camp'), abrir = !campanha.aberta;
  if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = abrir ? 'Confirmar: ABRIR agora' : 'Confirmar: FECHAR agora'; $('camp-msg').textContent = abrir ? 'Os giros serão liberados para todos os vendedores.' : 'Os giros param na hora para todos os vendedores.'; return; }
  b.disabled = true; try { await rpc('admin_campanha', { p_aberta: abrir }); await carregaCampanha(); renderCamp(); renderCad(); await carregaAdm(); renderAdm(); } catch (e) { $('camp-msg').textContent = erroTxt(e); } b.disabled = false; });
async function entraAdmin() { limpaLogins(); await carregaCampanha(); renderCamp(); renderCad(); $('adm-quem').textContent = 'Conectado como ' + adm; show('v-admin'); try { await carregaAdm(); } catch (e) { $('adm-quem').textContent = 'Não foi possível carregar os dados.'; } renderAdm(); }
STATUS.forEach(s => $('flt').insertAdjacentHTML('beforeend', `<option>${esc(s)}</option>`));
function renderAdm() {
  const V = id => A.vend[id] || {}, f = $('flt').value, rows = A.giros.filter(g => !f || g.status === f), cont = s => A.giros.filter(g => g.status === s).length;
  $('kpis').innerHTML = [['Giros', A.giros.length], ['Vendedores', Object.keys(A.vend).length], ['A validar', cont(STATUS[0])], ['A entregar', cont(STATUS[1])], ['Entregues', cont(STATUS[2])], ['Recusadas', cont(STATUS[3])], ['Celulares', A.giros.filter(g => g.premio_id === 'cel').length], ['Motos', A.giros.filter(g => ['mt1','mt2'].includes(g.premio_id)).length]]
    .map(([t, v]) => `<div class="kpi"><b>${v}</b><span class="mut">${t}</span></div>`).join('');
  $('tb').innerHTML = rows.length ? rows.map(g => { const v = V(g.vendedor); return `<tr><td>${esc(dt(g.criado_em))}</td><td>${esc(v.nome)}${v.apelido ? ` <span class="mut">(${esc(v.apelido)})</span>` : ''}<br><span class="mut small">${esc(v.celular)} · ${esc(v.email)}</span></td><td>${esc(v.chave_p)}</td><td>${esc(v.cpf)}</td><td>${esc(v.parceiro)}</td>
    <td>${g.bonus_mes ? `<b>Giro bônus</b><br><span class="mut small">${esc(nomeMes(g.bonus_mes))}</span>` : esc(g.proposta)}</td><td>${g.data_venda ? esc(ddmm(isoLocal(g.data_venda))) : ''}</td><td>${esc(g.segmento)}</td><td>${g.credito ? esc(brl(g.credito)) : ''}</td>
    <td>${esc(g.quiz)}<br><span class="mut small">${esc(g.quiz_tentativas)} tentativa(s)</span></td><td><b>${esc(g.premio)}</b>${g.extras ? `<br><span class="mut small">${esc(g.extras)} giro(s) extra(s)</span>` : ''}</td>
    <td><select data-g="${esc(g.id)}" aria-label="Status do giro">${STATUS.map(s => `<option${g.status === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>${g.status_por ? `<br><span class="mut small">${esc(g.status_por)} · ${esc(dt(g.status_em))}</span>` : ''}</td></tr>`; }).join('')
    : '<tr><td colspan="12" class="mut">Nenhum giro registrado ainda.</td></tr>';
  $('tb2').innerHTML = A.ocor.length ? A.ocor.map(o => `<tr><td>${esc(dt(o.em))}</td><td>${esc(o.tipo)}</td><td>${esc(o.quem)}</td><td>${esc(o.proposta || '')}</td><td>${esc(o.detalhe)}</td></tr>`).join('') : '<tr><td colspan="5" class="mut">Nenhuma ocorrência.</td></tr>';
  $('cel-mes').innerHTML = [...GP, 'cine'].map(k => { const n = A.saiu[k] || 0, l = +A.limites[k] || 0; return `<span class="${n >= l ? 'err' : 'okmsg'}">${esc(GPN[k] || 'Ingresso de cinema')} em ${esc(mes(Date.now()))}: ${n} de ${l}</span>`; }).join('<br>');
  // constância do mês
  const k = mesSemana(Date.now()), ws = semanasDoMes(k), porV = {};
  A.giros.filter(g => !g.bonus_mes && g.status !== 'Recusada').forEach(g => (porV[g.vendedor] = porV[g.vendedor] || []).push({ t: isoLocal(dt0(g.criado_em)) }));
  $('cons-adm-sub').textContent = `${nomeMes(k)}: ${ws.length} semanas (a semana conta no mês em que cai a quinta-feira). Quem girar em todas ganha 1 giro bônus no fim do mês.`;
  $('tb3').innerHTML = Object.keys(A.vend).length ? Object.values(A.vend).map(v => { const gv = porV[v.id] || [], at = new Set(gv.map(x => semana(x.t))), n = ws.filter(w => at.has(w)).length, sq = sequencia(gv, Date.now()), usados = A.giros.filter(g => g.vendedor === v.id && g.bonus_mes).map(g => nomeMes(g.bonus_mes));
    return `<tr><td>${esc(v.nome)}${v.apelido ? ` <span class="mut">(${esc(v.apelido)})</span>` : ''}</td><td>${esc(v.chave_p)}</td><td>${n} de ${ws.length}</td><td>${esc(selo(sq) || '—')}</td><td>${usados.length ? `<span class="mut small">Usado: ${esc(usados.join(', '))}</span>` : '—'}</td><td><button type="button" class="ghost" data-senha="${esc(v.id)}" data-nome="${esc(v.chave_p + ' ' + (v.nome || ''))}">Senha provisória</button><div class="okmsg small" data-senha-out="${esc(v.id)}"></div></td></tr>`; }).join('') : '<tr><td colspan="6" class="mut">Nenhum vendedor cadastrado ainda.</td></tr>';
  // cartaz
  $('t-nome').value = temp.nome; $('t-ini').value = temp.ini; $('t-fim').value = temp.fim;
  $('temp-info').textContent = `${semanasTemp().length} semanas na parte (${ddmm(isoLocal(temp.ini))} a ${ddmm(isoLocal(temp.fim))}).`;
  const fotoDe = id => A.fotos.find(x => x.vendedor === id && x.temporada === temp.nome);
  $('tb4').innerHTML = Object.keys(A.vend).length ? Object.values(A.vend).map(v => { const gv = porV[v.id] || [], e = estadoTemp(gv), ft = fotoDe(v.id);
    return `<tr><td>${esc(v.nome)}</td><td>${esc(v.chave_p)}</td><td>${e.feitas} de ${e.ws.length}${e.acabou && e.feitas === e.ws.length && e.ws.length ? ' <span class="okmsg">· habilitado</span>' : ''}</td>
    <td>${ft ? `<button type="button" class="ghost" data-ver="${esc(ft.caminho)}">Ver foto</button>` : '<span class="mut small">Reservado</span>'}</td>
    <td>${ft ? `<select data-f="${esc(v.id)}" aria-label="Situação da foto">${FOTO_ST.map(o => `<option${o === ft.status ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>` : '—'}</td></tr>`; }).join('') : '<tr><td colspan="5" class="mut">Nenhum vendedor cadastrado ainda.</td></tr>';
  // questões e pesos
  $('qv').innerHTML = A.questoes.sort((a, b) => a.id.localeCompare(b.id)).map(q => `<label class="qv" style="font-weight:400"><input type="checkbox" data-q="${esc(q.id)}"${q.validada ? ' checked' : ''}><span><b>${esc(q.id.toUpperCase())} · ${esc(q.tema)}</b> — ${esc(q.pergunta)}<br><span class="okmsg small">Resposta: ${esc(q.opcoes[q.correta])}</span><br><span class="mut small">${esc(q.explicacao)}</span></span></label>`).join('');
  $('qv-cont').textContent = `${A.questoes.filter(q => q.validada).length} de ${A.questoes.length} questões validadas.`;
  $('pesos').innerHTML = PREMIOS.map(p => `<div><label for="w-${p.id}">${esc(p.label)}</label><input id="w-${p.id}" type="number" min="0" step="0.1" value="${esc(A.pesos[p.id] ?? 0)}"></div>`).join('');
  if (!['w-cinemes','lim-cel','lim-mt1','lim-mt2','sq-cel','sq-mt1','sq-mt2'].includes(document.activeElement?.id)) { $('w-cinemes').value = A.limites.cine; GP.forEach(k => $('lim-' + k).value = A.limites[k]); }
  const pr = { ...PRECO_PADRAO, volume: 1000, ...(A.precos || {}) };
  if (document.activeElement?.closest?.('.simg') == null) { $('sim-ponto').value = pr.ponto; $('sim-brinde').value = pr.brinde; $('sim-cine').value = pr.cine; $('sim-cel').value = pr.cel; $('sim-mt1').value = pr.mt1; $('sim-mt2').value = pr.mt2; $('sim-vol').value = pr.volume ?? 1000; }
  simula();
}
const dt0 = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()); };
$('flt').addEventListener('change', renderAdm);
$('tb3').addEventListener('click', async e => { const b = e.target.closest('button[data-senha]'); if (!b) return;
  const out = document.querySelector(`[data-senha-out="${CSS.escape(b.dataset.senha)}"]`);
  if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = 'Confirmar troca'; out.textContent = 'A senha atual do vendedor deixa de valer.'; return; }
  b.disabled = true;
  try { const r = await rpc('admin_senha_provisoria', { p_vendedor: b.dataset.senha }); out.textContent = `Nova senha de ${b.dataset.nome}: ${r.senha}. Passe ao vendedor por telefone ou WhatsApp.`; b.textContent = 'Senha gerada'; }
  catch (err) { out.textContent = erroTxt(err); b.disabled = false; } });
$('tb').addEventListener('change', async e => { const s = e.target.closest('select[data-g]'); if (!s) return; try { await rpc('admin_status', { p_giro: s.dataset.g, p_status: s.value }); await carregaAdm(); renderAdm(); } catch (err) { $('csv-msg').textContent = erroTxt(err); } });
$('tb4').addEventListener('change', async e => { const s = e.target.closest('select[data-f]'); if (!s) return; try { await rpc('admin_foto', { p_vendedor: s.dataset.f, p_status: s.value }); await carregaAdm(); renderAdm(); } catch (err) {} });
$('tb4').addEventListener('click', async e => { const b = e.target.closest('button[data-ver]'); if (!b) return; const { data } = await sb.storage.from('cartaz').createSignedUrl(b.dataset.ver, 600); if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener'); });
$('b-pesos').addEventListener('click', async () => { const w = Object.fromEntries(PREMIOS.map(p => [p.id, Math.max(0, +$('w-' + p.id).value || 0)]));
  try { const l = { cine: Math.max(0, Math.round(+$('w-cinemes').value || 0)) }; GP.forEach(k => l[k] = Math.max(0, Math.round(+$('lim-' + k).value || 0))); await rpc('admin_config', { p_chave: 'pesos', p_valor: w }); await rpc('admin_config', { p_chave: 'limites', p_valor: l }); $('pesos-msg').textContent = 'Chances salvas.'; $('sorte-msg').textContent = 'Salvo: já vale na roleta.'; await carregaAdm(); renderAdm(); } catch (e) { $('pesos-msg').textContent = erroTxt(e); } });
$('b-qv').addEventListener('click', async () => { const v = [...document.querySelectorAll('#qv input:checked')].map(x => x.dataset.q);
  try { await rpc('admin_questoes', { p_ids: v }); $('qv-msg').textContent = 'Validação salva.'; await carregaAdm(); renderAdm(); } catch (e) { $('qv-msg').textContent = erroTxt(e); } });
$('b-temp').addEventListener('click', async () => { const t = { nome: $('t-nome').value.trim() || temp.nome, ini: $('t-ini').value, fim: $('t-fim').value };
  if (!t.ini || !t.fim || t.fim < t.ini) return $('temp-msg').textContent = 'Confira as datas.';
  try { await rpc('admin_config', { p_chave: 'temporada', p_valor: t }); temp = t; $('temp-msg').textContent = 'Parte salva.'; renderAdm(); } catch (e) { $('temp-msg').textContent = erroTxt(e); } });
function copia(rows, cab, el) { const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'; const csv = [cab.join(';'), ...rows.map(r => r.map(q).join(';'))].join('\n');
  navigator.clipboard.writeText(csv).then(() => $(el).textContent = 'Copiado. Cole numa planilha.', () => $(el).textContent = 'O navegador bloqueou a cópia.'); }
$('b-csv').addEventListener('click', () => copia(A.giros.map(g => { const v = A.vend[g.vendedor] || {}; return [dt(g.criado_em), v.nome, v.apelido, v.chave_p, v.cpf, v.celular, v.email, v.parceiro, g.bonus_mes ? 'GIRO BONUS ' + g.bonus_mes : g.proposta, g.data_venda, g.segmento, g.credito, g.quiz, g.quiz_tentativas, g.quiz_detalhe, g.premio, g.extras, g.status, g.status_por, g.status_em ? dt(g.status_em) : '']; }),
  ['data_giro','vendedor','apelido','chave_p','cpf','celular','email','parceiro','proposta','data_venda','segmento','credito','quiz_acertos','quiz_tentativas','quiz_questoes','premio','giros_extras','status','alterado_por','alterado_em'], 'csv-msg'));
$('b-csv2').addEventListener('click', () => copia(A.ocor.map(o => [dt(o.em), o.tipo, o.quem, o.proposta || '', o.detalhe]), ['data','tipo','quem','proposta','detalhe'], 'csv2-msg'));
$('b-backup').addEventListener('click', async () => {
  try { await carregaAdm(); const { data: props } = await sb.from('propostas').select('*').limit(100000);
    const blob = new Blob([JSON.stringify({ gerado_em: new Date().toISOString(), por: adm, ...A, propostas: props }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `backup-roleta-${dt0(Date.now())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    await rpc('admin_registro', { p_tipo: 'Backup baixado', p_detalhe: 'Backup completo em JSON' }); $('csv-msg').textContent = 'Backup baixado.';
  } catch (e) { $('csv-msg').textContent = 'Não foi possível gerar o backup.'; } });

// ---------- simulador de custo ----------
// ---------- sorte dos grandes prêmios (espelha os campos do card "Chances da roleta") ----------
function sorteUI() {
  if (!$('sq-cel')) $('sorte').innerHTML = GP.map(k => `<div class="gp" style="--c:${GPC[k]}"><h4>${GPN[k]}</h4><div class="dois"><div><label for="sq-${k}">Quantos por mês</label><input id="sq-${k}" type="number" min="0" step="1"></div><div><label for="sw-${k}">Sorte (peso)</label><input id="sw-${k}" type="number" min="0" step="0.1"></div></div><p id="so-${k}"></p></div>`).join('');
  GP.forEach(k => { for (const [a, b] of [['sq-', 'lim-'], ['sw-', 'w-']]) { const i = $(a + k), o = $(b + k); if (document.activeElement !== i) i.value = o.value; } }); }
$('sorte').addEventListener('input', e => { const m = /^(sq|sw)-(.+)$/.exec(e.target.id); if (!m) return; $((m[1] === 'sq' ? 'lim-' : 'w-') + m[2]).value = e.target.value; $('sorte-msg').textContent = 'Simulação: ainda não vale na roleta.'; simula(); });
$('b-sorte').addEventListener('click', () => { $('b-pesos').click(); $('sorte-msg').textContent = 'Enviado. Confira o aviso no card "Chances da roleta".'; });
function saida(p, N, q) { // binomial com teto q: quantos devem sair no mês e a chance de saírem todos
  if (!q || !p || !N) return { m: 0, t: 0 };
  let pj = Math.pow(1 - p, N), ac = 0, m = 0; for (let j = 0; j < q; j++) { ac += pj; m += j*pj; pj *= (N - j)/(j + 1)*p/(1 - p); }
  return { m: m + q*Math.max(0, 1 - ac), t: Math.max(0, 1 - ac) }; }
function sorteCalc(w, pr, N) { const d = distFinal(w), n1 = x => x.toLocaleString('pt-BR', { maximumFractionDigits: 1 }); let c = 0;
  GP.forEach(k => { const q = Math.max(0, +$('lim-' + k).value || 0), p = d[k] || 0, s = saida(p, N, q); c += s.m*pr[k];
    $('so-' + k).innerHTML = !q || !p ? 'Não sai na roleta.' : `Sai em cerca de <b>1 a cada ${Math.round(1/p).toLocaleString('pt-BR')} propostas</b> (${(p*100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%).<br>Com ${N.toLocaleString('pt-BR')} propostas no mês, devem sair <b>${n1(s.m)} de ${q}</b>; a chance de ${q > 1 ? 'saírem todos' : 'sair'} é de <b>${n1(s.t*100)}%</b>.`; });
  return c; }
const PRECO_PADRAO = { ponto: 0.033, brinde: 80, cine: 35, cel: 15000, mt1: 8500, mt2: 17000 };
function custoUnit(id, pr) { return { l500: 500*pr.ponto, l1000: 1000*pr.ponto, l3000: 3000*pr.ponto, brinde: pr.brinde, cine: pr.cine, cel: pr.cel, mt1: pr.mt1, mt2: pr.mt2 }[id] || 0; }
function distFinal(w) { // chance final de cada prêmio por proposta, com até 2 "Gire de novo"
  const W = Object.values(w).reduce((s, x) => s + (+x || 0), 0), ag = +w.again || 0; if (!W) return {};
  const a = ag/W, W2 = W - ag, out = {};
  for (const [k, v] of Object.entries(w)) if (k !== 'again') out[k] = (v/W)*(1 + a) + (W2 ? a*a*(v/W2) : 0);
  return out; }
function mesesTemporada() { const a = new Date(isoLocal(temp.ini)), b = new Date(isoLocal(temp.fim)); return Math.max(1, (b.getFullYear() - a.getFullYear())*12 + b.getMonth() - a.getMonth() + 1); }
const R$ = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
function simula() {
  const pr = { ponto: +$('sim-ponto').value || 0, brinde: +$('sim-brinde').value || 0, cine: +$('sim-cine').value || 0, cel: +$('sim-cel').value || 0, mt1: +$('sim-mt1').value || 0, mt2: +$('sim-mt2').value || 0 }, N = +$('sim-vol').value || 0;
  const lim = Math.max(0, +$('w-cinemes').value || 0);
  const w = {}; PESOS_SIM().forEach(([k, v]) => w[k] = Math.max(0, +v || 0));
  const semW = { ...w }; GP.forEach(k => delete semW[k]); const qGP = k => Math.max(0, +$('lim-' + k).value || 0), semCel = distFinal(semW);
  const cineN = Math.min(lim, N*(semCel.cine || 0)), cineC = cineN*pr.cine;
  const custoSem = Object.entries(semCel).reduce((s, [k, p]) => s + (k === 'cine' ? 0 : p*custoUnit(k, pr)), 0) + (N ? cineC/N : 0);
  const gpC = GP.reduce((t, k) => t + qGP(k)*pr[k], 0), esp = (sorteUI(), sorteCalc(w, pr, N)), M = mesesTemporada(), mensal = N*custoSem + gpC, total = M*mensal;
  $('sim-res').innerHTML = [['Custo médio por proposta', R$(custoSem), 'sem celular e motos'], ['Celular e motos por mês', R$(gpC), GP.filter(k => qGP(k) && !pr[k]).length ? 'há prêmio sem preço lançado' : `se todos saírem · esperado com essa sorte: ${R$(esp)}`],
    ['Custo máximo esperado por mês', R$(mensal), `${N.toLocaleString('pt-BR')} propostas + celular e motos`], ['Custo máximo esperado na parte', R$(total), `${M} ${M > 1 ? 'meses' : 'mês'} · ${esc(temp.nome)}`]]
    .map(([t, v, s]) => `<div><span class="mut small">${t}</span><b>${v}</b><span class="mut small">${s}</span></div>`).join('');
  const nomes = { l500: '500 pontos Livelo', brinde: 'Brinde BB Consórcios', l1000: '1.000 pontos Livelo', l3000: '3.000 pontos Livelo', cine: 'Ingresso de cinema', cel: '1 celular', mt1: GPN.mt1, mt2: GPN.mt2 };
  $('sim-tb').innerHTML = ['l500', 'brinde', 'l1000', 'l3000', 'cine', ...GP].map(k => GP.includes(k)
    ? `<tr><td>${nomes[k]}</td><td>${pr[k] ? R$(pr[k]) : 'a definir'}</td><td>até ${qGP(k)} por mês</td><td>—</td><td>—</td></tr>`
    : `<tr><td>${nomes[k]}</td><td>${R$(custoUnit(k, pr))}</td><td>${((semCel[k] || 0)*100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%${k === 'cine' ? ` (até ${lim} por mês; ≈ ${Math.round(cineN)} no mês)` : ''}</td><td>${Math.round((semCel[k] || 0)*1000)}</td><td>${k === 'cine' ? R$(N ? cineC/N : 0) : R$((semCel[k] || 0)*custoUnit(k, pr))}</td></tr>`).join('');
  const real = GIROS_SIM().filter(g => g.status !== 'Recusada'), gasto = real.reduce((s, g) => s + custoUnit(g.premio_id, pr), 0);
  $('sim-real').textContent = `Realizado até agora: ${real.length} prêmio${real.length !== 1 ? 's' : ''} conquistado${real.length !== 1 ? 's' : ''} (sem recusados), custo de ${R$(gasto)}.`;
}
['sim-ponto', 'sim-brinde', 'sim-cine', 'sim-cel', 'sim-mt1', 'sim-mt2', 'sim-vol', 'lim-cel', 'lim-mt1', 'lim-mt2'].forEach(id => $(id).addEventListener('input', simula));
const PESOS_SIM = () => PREMIOS.map(p => [p.id, $('w-' + p.id) ? $('w-' + p.id).value : A.pesos[p.id]]);
const GIROS_SIM = () => A.giros;
$('pesos').addEventListener('input', simula);
$('b-precos').addEventListener('click', async () => { const v = { ponto: +$('sim-ponto').value || 0, brinde: +$('sim-brinde').value || 0, cine: +$('sim-cine').value || 0, cel: +$('sim-cel').value || 0, mt1: +$('sim-mt1').value || 0, mt2: +$('sim-mt2').value || 0, volume: +$('sim-vol').value || 0 };
  try { await rpc('admin_config', { p_chave: 'precos', p_valor: v }); A.precos = v; $('sim-msg').textContent = 'Preços salvos.'; } catch (e) { $('sim-msg').textContent = erroTxt(e); } });

// ---------- campos de login sem preenchimento automático ----------
document.querySelectorAll('.sem-auto').forEach(i => { const lib = () => i.removeAttribute('readonly'); i.addEventListener('focus', lib); i.addEventListener('pointerdown', lib); i.addEventListener('touchstart', lib, { passive: true }); });
function limpaLogins() { ['e-chave','e-senha','e-conf','l-user','l-pass'].forEach(id => { const i = $(id); if (i) { i.value = ''; if (i.classList.contains('sem-auto')) i.setAttribute('readonly', ''); } }); }

// ---------- rotas ----------
async function sair() { try { if (papel === 'admin') await rpc('admin_registro', { p_tipo: 'Logout', p_detalhe: 'Saída do painel' }); } catch (e) {}
  await sb.auth.signOut(); limpaLogins(); papel = null; adm = null; painel = null; perfil = null; atual = null; fim = false; $('nsair').classList.add('hide'); location.hash = '#vendedor'; rota(); }
function rota() {
  const h = location.hash;
  $('nv').classList.toggle('on', h !== '#admin'); $('na').classList.toggle('on', h === '#admin'); $('na').classList.toggle('hide', h !== '#admin');
  if (h === '#sair') return sair();
  if (h === '#admin') return papel === 'admin' ? entraAdmin() : (msg('login-err', ''), limpaLogins(), show('v-login'));
  if (papel !== 'vendedor') return telaEntrar(false);
  if (fim) return show('v-fim'); if (atual) return; perfil ? home() : preencheCad();
}
window.addEventListener('hashchange', rota);
$('na').addEventListener('click', () => { if (location.hash === '#admin') setTimeout(rota, 0); });
$('nv').addEventListener('click', () => { if (location.hash === '#vendedor') { fim = false; setTimeout(rota, 0); } });

(async () => {
  desenha(); await carregaCampanha();
  // cada acesso começa na tela inicial; quem já está logado nesta aba continua
  if (location.hash !== '#admin') { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
  limpaLogins();
  const { data } = await sb.auth.getSession();
  const email = data?.session?.user?.email || '';
  if (email.includes('@vendedor.')) { papel = 'vendedor'; try { await entrouVendedor(); return; } catch (e) {} }
  if (email.includes('@admin.')) { await sb.auth.signOut(); }
  rota();
})();
}
