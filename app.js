// Roleta do Canal Parceiro · BB Consórcios
// Telas do app. Toda regra que vale prêmio roda no servidor: aqui não há regra, estoque, chance nem gabarito.
{
const CFG = window.ROLETA_CONFIG || {};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl = n => Number(n || 0).toLocaleString('pt-BR', {style:'currency', currency:'BRL', maximumFractionDigits:0});
const dt = t => t ? new Date(t).toLocaleString('pt-BR', {dateStyle:'short', timeStyle:'short', timeZone:'America/Sao_Paulo'}) : '';
const DIA = 864e5, pad = n => String(n).padStart(2,'0');
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const nomeMes = k => k ? MESES[+k.slice(5)-1] + ' de ' + k.slice(0,4) : '';
const isoLocal = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d).getTime(); };
const hojeISO = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()); };
const ddmm = t => { const d = new Date(t); return pad(d.getDate()) + '/' + pad(d.getMonth()+1); };
const semana = t => { const x = new Date(t); x.setHours(0,0,0,0); x.setDate(x.getDate() - ((x.getDay()+6)%7)); return x.getTime(); };
const mes = t => { const x = new Date(t); return x.getFullYear() + '-' + pad(x.getMonth()+1); };
const mesSemana = t => mes(semana(t)); // a semana pertence ao mês em que começa
// o dia que vale é o do servidor (Brasília), não o do aparelho
let diaServidor = null; const hojeMs = () => isoLocal(diaServidor || hojeISO()) + DIA/2;
const nf = n => Number(n || 0).toLocaleString('pt-BR');
const views = ['v-entrar','v-recuperar','v-cad','v-home','v-quiz','v-roda','v-fim','v-login','v-rec-adm','v-admin'];
const show = v => { document.body.classList.toggle('modo-roleta', v === 'v-roda'); views.forEach(x => $(x).classList.toggle('hide', x !== v)); $('status').classList.add('hide'); window.scrollTo(0,0); if (typeof renderTeaser === 'function') renderTeaser(); };
const msg = (el, t, ok) => { $(el).textContent = t; $(el).classList.toggle('hide', !t); $(el).classList.toggle('okmsg', !!ok); };
const reChaveP = /^P\d{7}$/, reLogin = /^F\d{7}$/, reSenha = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9]{8,}$/;
const DOM = CFG.EMAIL_DOMINIO || 'roleta-canalparceiro.com.br';
const emailVend = c => c.toLowerCase() + '@vendedor.' + DOM, emailAdm = c => c.toLowerCase() + '@admin.' + DOM;

// aparência da roleta. A chance de cada prêmio não está aqui: o sorteio é do servidor.
const PREMIOS = [
 {id:'viagem',nome:'Viagem com acompanhante',rot:'VIAGEM',v:9000,cor:'#ffd400',txt:'#0b1640'},{id:'tv85',nome:'Smart TV 85" 4K',rot:'TV 85"',v:7500,cor:'#c8102e'},
 {id:'note',nome:'Notebook',rot:'NOTEBOOK',v:5500,cor:'#7a3cc2'},{id:'ps5',nome:'PlayStation 5',rot:'PLAYSTATION 5',v:5100,cor:'#0a7d3b'},
 {id:'watch',nome:'Apple Watch',rot:'APPLE WATCH',v:5000,cor:'#b8480a'},{id:'jbl',nome:'JBL Boombox 4',rot:'BOOMBOX 4',v:3500,cor:'#0a7f7a'},
 {id:'l5000',nome:'5.000 pontos Livelo',rot:'5.000 LIVELO',cor:'#2b4fc7'},{id:'l3000',nome:'3.000 pontos Livelo',rot:'3.000 LIVELO',cor:'#1f3a9e'},{id:'l2000',nome:'2.000 pontos Livelo',rot:'2.000 LIVELO',cor:'#14286e'}];
const PR = Object.fromEntries(PREMIOS.map(p => [p.id, p]));
const SEGS=['l2000','jbl','l3000','ps5','l2000','l5000','note','l2000','l3000','tv85','l2000','watch','l5000','l3000','viagem','l2000','jbl','l3000','ps5','l5000','note','l2000','l3000','watch'];
const STATUS = ['Aguardando validação','Validada – a entregar','Entregue','Recusada','Irregular: vendedor bloqueado'];
const devolve = s => s === STATUS[3] || s === STATUS[4];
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

let teste = null; // modo "Ver como vendedor" do administrador: nada vai ao servidor
let campanha = { aberta: false }, painel = null, perfil = null, temp = {n:1, nome:'Parceiros: O Filme', ini:'2027-01-04', fim:'2027-03-31'};
let atual = null, quizSet = [], respostas = [], quizFase = 'responder', rot = 0, girando = false, fim = false, ultimoPremio = null, papel = null, adm = null;

async function rpc(nome, args) {
  if (teste) { const d = simula(nome, args || {}); if (d.erro) throw Object.assign(new Error(d.erro), { negocio: true }); return d; }
  const { data, error } = await sb.rpc(nome, args || {});
  if (error) throw new Error(error.message);
  if (data && data.erro) { const e = new Error(data.erro); e.negocio = true; throw e; }
  return data;
}
const erroTxt = e => e && e.negocio ? e.message : 'Não foi possível concluir agora. Verifique a conexão e tente de novo.';

// ---------- semanas e constância (exibição; as regras valem no servidor) ----------
function semanasDoMes(k) { const [y,m] = k.split('-').map(Number); let w = semana(new Date(y,m-1,1).getTime()); const out = [];
  for (let i = 0; i < 7; i++, w = semana(w + 7*DIA + DIA/2)) { const mk = mesSemana(w); if (mk === k) out.push(w); else if (mk > k) break; } return out; }
const girosValidos = () => (painel?.giros || []).filter(g => !devolve(g.status)).map(g => ({...g, t: isoLocal(g.dia)}));
function sequencia(gv, ref) { const at = new Set(gv.map(g => semana(g.t))); let w = semana(ref); if (!at.has(w)) w = semana(w - 7*DIA + DIA/2); let n = 0;
  while (at.has(w)) { n++; w = semana(w - 7*DIA + DIA/2); } return n; }
function semanasTemp() { const a = isoLocal(temp.ini), b = isoLocal(temp.fim); if (!(b >= a)) return []; let w = semana(a); const out = [];
  for (let i = 0; i < 60 && w <= b; i++, w = semana(w + 7*DIA + DIA/2)) { if (w >= a) out.push(w); } return out; }
function estadoTemp(gv) { const ws = semanasTemp(), agora = hojeMs(), at = new Set(gv.map(g => semana(g.t)));
  const feitas = ws.filter(w => at.has(w)).length, perdida = ws.find(w => w + 7*DIA <= agora && !at.has(w));
  return { ws, feitas, perdida, acabou: agora >= isoLocal(temp.fim) + DIA, comecou: agora >= isoLocal(temp.ini) }; }
const tituloTemp = () => { const e = semanasTemp().indexOf(semana(hojeMs())); return temp.nome + (campanha.aberta ? (e >= 0 ? ' · Semana ' + (e+1) : '') : ' · Estreia em ' + ddmm(isoLocal(temp.ini))); };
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
    const cor = PR[id].cor, rt = PR[id].rot;
    h += `<path d="M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z" fill="${cor}" stroke="#d4af37" stroke-width=".6"/>`;
    const mid = a0 + st/2, ym = cy - (R + r0)/2 - 2;
    h += `<g transform="rotate(${mid} ${cx} ${cy})"><text x="${cx}" y="${ym}" transform="rotate(-90 ${cx} ${ym})" text-anchor="middle" dominant-baseline="central" font-family="Archivo" font-weight="800" font-size="${rt.length > 11 ? 5.4 : rt.length > 9 ? 5.8 : 6.8}" fill="${PR[id].txt || '#fff'}">${esc(rt)}</text></g>`;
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
  if (girando) return; girando = true; $('b-girar').disabled = true; $('res').textContent = ''; $('res-txt').textContent = 'Preparando seu giro…'; $('res').classList.remove('pop');
  let r;
  try { r = await rpc('girar', { p_sessao: atual.sessao }); }
  catch (e) { $('res-txt').textContent = erroTxt(e); girando = false; $('b-girar').disabled = false; if (e.negocio) { $('b-girar').classList.add('hide'); setTimeout(voltaInicio, 5000); } return; }
  $('res-txt').textContent = '';
  const casas = SEGS.map((id, j) => id === r.premio_id ? j : -1).filter(j => j >= 0), j = casas[Math.floor(Math.random()*casas.length)];
  const seg = 360/SEGS.length, centro = j*seg + seg/2, jit = (Math.random() - .5)*seg*.5;
  const alvo = rot + 360*(16 + Math.floor(Math.random()*3)) + (((360 - centro - jit) - (rot % 360)) % 360 + 360) % 360;
  $('wbox').classList.add('spin'); await anima(alvo, 10000); $('wbox').classList.remove('spin');
  void $('res').offsetWidth; $('res').classList.add('pop');
  $('res').textContent = r.grande ? 'Carta de crédito de ' + brl(PR[r.premio_id].v) : r.nome; $('res-txt').textContent = r.grande ? 'Parabéns! Valor de referência: ' + r.nome + '.' : 'Parabéns!';
  [523,659,784,1047].forEach((f, k) => som(f, .22, .08, k*.12)); confete();
  $('b-girar').classList.add('hide'); ultimoPremio = r;
  const antes = sequencia(girosValidos(), hojeMs()), semanaNova = !girosValidos().some(g => semana(g.t) === semana(hojeMs()));
  try { await carregaPainel(); } catch (e) {}
  const depois = sequencia(girosValidos(), hojeMs());
  setTimeout(() => encerra(r, semanaNova && selo(depois) !== selo(antes) ? selo(depois) : '', depois), 2200);
  girando = false;
}
function evolucao() {
  const gv = girosValidos(), agora = hojeMs(), k = mesSemana(agora), ws = semanasDoMes(k), at = new Set(gv.map(g => semana(g.t))), seq = sequencia(gv, agora);
  const feitas = ws.filter(w => at.has(w)).length, perdidas = ws.filter(w => w + 7*DIA <= agora && !at.has(w));
  const prox = [[1,'Em Cena'],[2,'Protagonista'],[3,'Estrela do Filme']].find(([n]) => seq === n);
  const pSelo = seq >= 4 ? 'Você está no selo máximo, Estrela do Filme. Mantenha a sequência!' : prox ? `Próximo selo: <b>${esc(prox[1])}</b>. Gire também na semana de ${ddmm(semana(agora) + 7*DIA)} a ${ddmm(semana(agora) + 13*DIA)}.` : 'Gire nesta semana para ganhar o selo Estreia.';
  const pBonus = perdidas.length ? `Em ${esc(nomeMes(k))} você girou em ${feitas} de ${ws.length} semanas. Retome a sequência na próxima venda.` : `${esc(nomeMes(k))}: ${feitas} de ${ws.length} semanas com giro. Continue assim!`;
  const e = estadoTemp(gv);
  const pCartaz = e.ws.length && e.comecou ? `<p class="passo">Cartaz de ${esc(temp.nome)}: ${e.feitas} de ${e.ws.length} semanas com venda. ${e.perdida ? 'Neste filme o cartaz não sai mais, mas o próximo vem aí.' : 'Venda em todas as semanas para ganhar seu lugar no cartaz.'}</p>` : '';
  return `<h3>Sua evolução no filme</h3><p class="mut small" style="margin:0">${seq ? `Selo atual: <b style="color:var(--acc)">${esc(selo(seq))}</b> · ${seq} semana${seq > 1 ? 's' : ''} seguida${seq > 1 ? 's' : ''}` : 'Ainda sem selo'}</p>
    <div class="sems">${ws.map((w, i) => `<div class="sem${at.has(w) ? ' on' : ''}${w === semana(agora) ? ' atual' : ''}"><b>${at.has(w) ? '✓' : (w + 7*DIA <= agora ? '✗' : '·')}</b>Semana ${i+1}<br><span class="mut small">${ddmm(w)} a ${ddmm(w + 6*DIA)}</span></div>`).join('')}</div>
    <p class="passo">${pSelo}</p><p class="passo">${pBonus}</p>${pCartaz}`;
}
// pontos só caem para quem tem conta na Livelo: o aviso aparece na tela do prêmio e fica em "Meus prêmios"
const ehLivelo = id => /^l\d+$/.test(id || '');
const avisoLivelo = () => `<h3>Para receber os pontos, você precisa ter conta na Livelo</h3><p>Sem a conta, os pontos não são creditados. O cadastro é gratuito: use <b>${perfil?.pj ? 'o CPF do responsável' : 'o mesmo CPF'}</b> que você informou no cadastro da roleta. Se já existe conta com esse CPF, não precisa fazer nada.</p><a class="bt" href="https://www.livelo.com.br/" target="_blank" rel="noopener noreferrer">Criar minha conta na Livelo</a><p class="mut small">No site, clique em "Criar conta". Dúvidas: parceiros.consorcio@bb.com.br.</p>`;
function pintaLivelo(id, sim) { $(id).innerHTML = sim ? avisoLivelo() : ''; $(id).classList.toggle('hide', !sim); }
function encerra(r, novoSelo, seq) {
  pintaLivelo('fim-livelo', ehLivelo(r.premio_id));
  $('fim-premio').textContent = r.grande ? 'Carta de crédito de ' + brl(PR[r.premio_id].v) : r.nome;
  $('fim-regra').textContent = (r.grande ? `A BB Consórcios contrata uma cota no CPF ou CNPJ do seu cadastro, contempla e quita, sem custo para você. ${r.nome} é só a referência de valor: use a carta no que preferir, dentro das regras do consórcio, e pague a diferença se escolher algo mais caro. ` : '')
    + 'O prêmio é liberado depois que a BB Consórcios validar a proposta e a 1ª parcela estiver paga.';
  $('fim-selo').innerHTML = novoSelo ? `<span class="selo">Novo selo: ${esc(novoSelo)} <small>${seq} semana${seq > 1 ? 's' : ''} seguida${seq > 1 ? 's' : ''}</small></span>` : '';
  $('fim-evo').innerHTML = evolucao();
  $('fim-msg').textContent = TCHAU[Math.floor(Math.random()*TCHAU.length)](chamar());
  const rest = Math.max(0, 2 - girosSemana());
  $('fim-prox').textContent = rest > 0 ? `Você ainda tem ${rest} giro${rest > 1 ? 's' : ''} nesta semana. Vendeu outra proposta? Registre e gire de novo.` : `Você usou seus 2 giros desta semana. Na segunda-feira (${ddmm(semana(hojeMs()) + 7*DIA)}) tem giro novo: siga vendendo!`;
  $('b-inicio').textContent = rest > 0 ? 'Registrar outra venda' : 'Voltar ao início';
  atual = null; fim = true; show('v-fim');
}
$('b-girar').addEventListener('click', girar);
$('b-inicio').addEventListener('click', voltaInicio);
async function voltaInicio() { fim = false; atual = null; try { await carregaPainel(); } catch (e) {} home(); }
$('b-sair').addEventListener('click', () => sair());

// ---------- quiz ----------
function mostraQuiz(questoes) {
  quizSet = questoes; respostas = questoes.map(() => null);
  $('qs').innerHTML = quizSet.map((q, qi) => `<div class="q"><b>${qi+1}. ${esc(q.pergunta)}</b>${q.opcoes.map((o, oi) => `<button type="button" class="opt" data-q="${qi}" data-o="${oi}">${esc(o)}</button>`).join('')}</div>`).join('');
  quizFase = 'responder'; $('b-quiz').textContent = 'Conferir respostas'; $('b-quiz').disabled = false; msg('quiz-msg', '');
  $('quiz-prop').textContent = 'Proposta ' + atual.num + ' · venda em ' + ddmm(isoLocal(atual.dataVenda)) + ' · ' + atual.seg + ' · ' + brl(atual.val);
  show('v-quiz');
}
function abreRoleta() { $('roda-temp').textContent = tituloTemp(); $('roda-prop').textContent = 'Proposta ' + atual.num;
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
async function carregaPainel() { await carregaCampanha(); painel = await rpc('meu_painel'); perfil = painel.vendedor; diaServidor = painel.hoje || diaServidor; saldo = painel.saldo; if (painel.temporada) temp = painel.temporada; atualizaCabecalho(); }
async function entrouVendedor() { limpaLogins(); $('nsair').classList.remove('hide'); await carregaPainel(); perfil ? home() : preencheCad(); }
// ---------- regulamento: texto na tela e o mesmo PDF para baixar, sempre na versão vigente do servidor ----------
let reg = null;
async function pegaReg() { const { data, error } = await sb.rpc('regulamento'); if (error) throw new Error(error.message); if (data.erro) throw Object.assign(new Error(data.erro), { negocio: true });
  if (!reg || reg.versao !== data.versao) reg = data; $('reg-tit').textContent = reg.titulo; $('reg-rot').textContent = reg.rotulo; $('reg-ace').textContent = ` (${reg.rotulo.toLowerCase()})`; return reg; }
const b64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function abreReg() { msg('reg-err', ''); $('reg-corpo').textContent = 'Carregando…'; $('reg-pdf').classList.add('hide'); if (!$('reg').open) $('reg').showModal();
  try { const r = await pegaReg(); $('reg-nome').textContent = r.titulo; $('reg-ver').textContent = r.rotulo;
    if (!r.html) { const f = await fetch('regulamento/' + r.arquivo); if (!f.ok) throw new Error('arquivo'); const x = new Uint8Array(await f.arrayBuffer());
      const k = await crypto.subtle.importKey('raw', b64(r.chave), 'AES-GCM', false, ['decrypt']), d = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: x.slice(0, 12) }, k, x.slice(12))));
      r.html = d.html; r.url = URL.createObjectURL(new Blob([b64(d.pdf)], { type: 'application/pdf' })); }
    $('reg-corpo').innerHTML = r.html; $('reg-corpo').scrollTop = 0; $('reg-pdf').href = r.url; $('reg-pdf').download = r.pdf_nome; $('reg-pdf').classList.remove('hide');
  } catch (e) { $('reg-corpo').textContent = ''; msg('reg-err', erroTxt(e)); } }
document.querySelectorAll('[data-reg]').forEach(b => b.addEventListener('click', abreReg)); $('reg-x').addEventListener('click', () => $('reg').close());
$('f-cad').addEventListener('submit', async e => { e.preventDefault();
  try { const vista = reg?.versao; await pegaReg(); if (vista !== reg.versao) { $('c-ok').checked = false; throw Object.assign(new Error('O regulamento tem uma versão nova. Leia e aceite para continuar.'), { negocio: true }); }
    await rpc('cadastrar', { p_nome: $('c-nome').value, p_apelido: $('c-apelido').value, p_cpf: $('c-cpf').value, p_celular: $('c-cel').value, p_email: $('c-email').value, p_parceiro: $('c-parc').value, p_regulamento: reg.versao, p_divulga: $('c-div').checked, p_cpf_resp: ehCnpj() ? $('c-resp').value : null });
    await carregaPainel(); msg('cad-err', ''); home(); } catch (err) { msg('cad-err', erroTxt(err)); } });
// com CNPJ, pede também o CPF do responsável: a Livelo credita os pontos em conta de CPF
const ehCnpj = () => !perfil && $('c-cpf').value.replace(/[^0-9A-Za-z]/g, '').length > 11;
function pedeResp() { const s = ehCnpj(); $('bx-resp').classList.toggle('hide', !s); $('c-resp').required = s; if (!s) $('c-resp').value = ''; }
$('c-cpf').addEventListener('input', pedeResp);
function preencheCad() { if (perfil) { $('c-nome').value = perfil.nome || ''; $('c-apelido').value = perfil.apelido || ''; $('c-cel').value = perfil.celular || ''; $('c-email').value = perfil.email || ''; $('c-parc').value = perfil.parceiro || ''; $('c-cpf').value = ''; $('c-cpf').required = false; $('cad-tit').textContent = 'Atualize seu cadastro'; } ['c-nome','c-cpf'].forEach(i => $(i).disabled = !!perfil); $('c-ok').checked = false; pedeResp(); $('c-div').checked = !!perfil?.divulga; msg('cad-err', ''); show('v-cad'); pegaReg().catch(e => msg('cad-err', erroTxt(e))); }
$('b-editar').addEventListener('click', preencheCad);

$('f-prop').addEventListener('submit', async e => { e.preventDefault();
  const num = $('p-num').value, val = parseFloat($('p-val').value.replace(/\./g, '').replace(',', '.')), seg = $('p-seg').value, dataVenda = $('p-data').value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataVenda)) return msg('prop-err', 'Informe a data da venda.');
  const bt = $('f-prop').querySelector('button'); bt.disabled = true;
  try {
    const r = await rpc('iniciar_proposta', { p_numero: num, p_segmento: seg, p_valor: val, p_data: dataVenda, p_declaro: $('p-decl').checked });
    if (r.sem_giro) { await carregaPainel(); home(); msg('prop-err', r.mensagem); }
    else { $('f-prop').reset(); atual = { sessao: r.sessao, num: num.replace(/\D/g, '').replace(/^0+/, ''), seg, val, dataVenda }; if (r.proposta) Object.assign(atual, { seg: r.proposta.segmento, val: r.proposta.valor, dataVenda: r.proposta.data }); r.aprovado ? abreRoleta() : mostraQuiz(r.questoes); }
  } catch (err) { msg('prop-err', erroTxt(err)); }
  bt.disabled = false;
});

function constancia() {
  const gv = girosValidos(), agora = hojeMs(), k = mesSemana(agora), ws = semanasDoMes(k), at = new Set(gv.map(g => semana(g.t))), seq = sequencia(gv, agora);
  $('cons').innerHTML = (seq ? `<span class="selo">${esc(selo(seq))} <small>${seq} semana${seq > 1 ? 's' : ''} seguida${seq > 1 ? 's' : ''}</small></span>` : '<span class="mut">Gire nesta semana para ganhar seu primeiro selo: Estreia.</span>')
    + `<p class="mut small" style="margin:12px 0 0">Selos: Estreia (1 semana) · Em Cena (2) · Protagonista (3) · Estrela do Filme (4 ou mais seguidas)</p>`
    + `<p style="margin:14px 0 0;font-weight:700">${esc(nomeMes(k))}: ${ws.filter(w => at.has(w)).length} de ${ws.length} semanas com giro</p>`
    + `<div class="sems">${ws.map((w, i) => `<div class="sem${at.has(w) ? ' on' : ''}${w === semana(agora) ? ' atual' : ''}"><b>${at.has(w) ? '✓' : (w + 7*DIA <= agora ? '✗' : '·')}</b>Semana ${i+1}<br><span class="mut small">${ddmm(w)} a ${ddmm(w + 6*DIA)}</span></div>`).join('')}</div>`;
}
let saldo = null;
function pintaSaldo() {
  if (!saldo) return; const ab = saldo.funcionando && campanha.aberta, n = saldo.total, bl = saldo.bloqueio ?? painel?.bloqueio ?? '';
  $('gs').classList.toggle('fechada', !ab || !n); $('gs-n').textContent = ab ? nf(n) : '–';
  $('gs-t').textContent = !campanha.aberta ? 'A roleta ainda não abriu' : !saldo.funcionando ? 'Roleta fechada agora' : n ? 'Giros premiados disponíveis' : 'O lote de hoje acabou';
  $('gs-s').textContent = !campanha.aberta ? 'Aguarde o aviso da BB Consórcios.' : !saldo.funcionando ? 'Ela abre todos os dias às 8h e fecha às 22h.' : n ? (saldo.saiu_hoje ? `Hoje já ${saldo.saiu_hoje === 1 ? 'saiu 1 prêmio' : 'saíram ' + nf(saldo.saiu_hoje) + ' prêmios'}.` : 'Seja o primeiro a girar hoje!') : saldo.proximo_lote ? `Próximo lote: ${ddmm(isoLocal(saldo.proximo_lote))}, às 8h.` : 'Não há mais lotes neste filme.';
  $('bloq').textContent = bl || ''; $('bloq').classList.toggle('hide', !bl);
  $('ps-tot').textContent = n ? `${nf(n)} prêmios no lote. O saldo muda a cada giro.` : 'Nenhum prêmio disponível neste momento.';
  $('ps-lista').innerHTML = saldo.premios.filter(p => PR[p.id]).map(p => `<li class="${p.qtd ? '' : 'zero'}" style="--c:${PR[p.id].cor}"><b>${esc(p.nome)}</b><span>${p.grande ? 'Carta de ' + esc(brl(PR[p.id].v)) : 'Pontos Livelo'}</span><em>${nf(p.qtd)}</em></li>`).join('');
}
setInterval(async () => { if (papel !== 'vendedor' || document.hidden || $('v-home').classList.contains('hide')) return; try { const s = await rpc('saldo_agora'); if (s) { saldo = s; pintaSaldo(); } } catch (e) {} }, 30000);
function pintaReservas() { const l = painel.reservadas || []; $('resv').classList.toggle('hide', !l.length);
  $('resv-l').innerHTML = l.map((p, i) => `<div class="row" style="margin-top:8px"><span>Proposta <b>${esc(p.numero)}</b> · ${esc(p.segmento)} · venda em ${ddmm(isoLocal(p.data))}</span><button type="button" class="ghost" data-r="${i}">Continuar</button></div>`).join(''); }
$('resv-l').addEventListener('click', async e => { const b = e.target.closest('[data-r]'); if (!b) return; const p = painel.reservadas[+b.dataset.r]; b.disabled = true;
  try { const r = await rpc('iniciar_proposta', { p_numero: p.numero, p_segmento: p.segmento, p_valor: p.valor, p_data: p.data, p_declaro: true });
    atual = { sessao: r.sessao, num: p.numero, seg: p.segmento, val: p.valor, dataVenda: p.data }; r.aprovado ? abreRoleta() : mostraQuiz(r.questoes); }
  catch (err) { msg('prop-err', erroTxt(err)); $('prop-err').scrollIntoView({ block: 'center' }); b.disabled = false; } });
const SILH = '<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><circle cx="32" cy="22" r="12" fill="#d4af3755"/><path d="M10 60c2-14 11-21 22-21s20 7 22 21z" fill="#d4af3755"/></svg>';
async function renderCartaz() {
  const e = estadoTemp(girosValidos()), f = painel.foto, ff = painel.filme_foto, recusada = f && f.status === FOTO_ST[2];
  let url = null; if (f && !recusada) { const { data } = await sb.storage.from('cartaz').createSignedUrl(f.caminho, 3600); url = data?.signedUrl; }
  $('cartaz').innerHTML = `<div class="ct">Parceiros: <em>O Filme</em></div><div class="cs">${esc((f || painel.pode_foto) && ff ? ff.nome : temp.nome)} · Protagonistas</div>`
    + (url ? `<div class="slot foto"><img alt="Foto de ${esc(chamar())} para o cartaz" src="${esc(url)}"></div><div class="cn">${esc(chamar())}</div>`
           : `<div class="slot"><div>${SILH}<div class="reserva">Reservado ao<br>Protagonista<br>do Filme</div></div></div><div class="cn mut">Sua foto aqui</div>`);
  const pct = e.ws.length ? Math.round(e.feitas/e.ws.length*100) : 0;
  let h = `<p style="margin:0;font-weight:800">${e.feitas} de ${e.ws.length} semanas do filme com venda</p><div class="barra"><i style="width:${pct}%"></i></div>
    <p class="mut small">${esc(temp.nome)}: ${ddmm(isoLocal(temp.ini))} a ${ddmm(isoLocal(temp.fim))}. Contam as semanas que começam dentro do filme.</p>`;
  if (f && !recusada) h += `<p class="okmsg" style="font-weight:800">Foto enviada! Situação: ${esc(f.status)}.</p><p class="mut">Quando aprovada, sua foto entra no cartaz do filme publicado no Portal Parceiro.</p>`;
  else if (painel.pode_foto) h += `<div class="up"><b>Parabéns, ${esc(chamar())}! Você vendeu em todas as semanas do filme.</b>${recusada ? '<p class="err">A foto anterior não foi aprovada. Envie outra.</p>' : ''}
     <p class="mut small">Envie uma foto de rosto, bem iluminada, sem óculos escuros e sem outras pessoas. JPG, PNG ou WEBP.</p>
     <input id="f-foto" type="file" accept="image/jpeg,image/png,image/webp">
     <label class="row" style="font-weight:400"><input id="f-ok" type="checkbox" style="width:auto"> Autorizo o uso da minha imagem e do meu nome no cartaz do filme e no Portal Parceiro, para fins de reconhecimento da campanha.</label>
     <p id="foto-err" class="err hide"></p><button id="b-foto" type="button">Enviar minha foto</button></div>`;
  else if (e.perdida) h += `<p>Neste filme ficou sem venda a semana de ${ddmm(e.perdida)} a ${ddmm(e.perdida + 6*DIA)}, então o cartaz desta vez não sai. No próximo filme, venda em todas as semanas e garanta seu lugar.</p>`;
  else if (!e.comecou) h += `<p>O filme começa em ${ddmm(isoLocal(temp.ini))}. Venda em todas as semanas para garantir seu lugar no cartaz.</p>`;
  else if (!e.acabou) h += `<p><b>Você está no caminho!</b> Continue vendendo em todas as semanas até ${ddmm(isoLocal(temp.fim))}. Faltam ${e.ws.length - e.feitas} semana${e.ws.length - e.feitas > 1 ? 's' : ''}. Ao fim do filme, o envio da foto é liberado aqui.</p>`;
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
    const { data: u } = await sb.auth.getUser(), caminho = `${u.user.id}/${hojeMs()}.jpg`;
    const { error } = await sb.storage.from('cartaz').upload(caminho, blob, { contentType: 'image/jpeg' }); if (error) throw error;
    await rpc('registrar_foto', { p_caminho: caminho, p_autorizo: true }); await carregaPainel(); renderCartaz();
  } catch (err) { $('b-foto').disabled = false; msg('foto-err', err.negocio ? err.message : 'Não foi possível enviar a foto agora. Tente de novo.'); }
}
const isoDe = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()); };
function home() {
  show('v-home'); $('ola').textContent = 'Olá, ' + chamar() + '! Vendeu mais uma?';
  const u = girosSemana();
  $('cota').innerHTML = Array.from({length:2}, (_, k) => `<i class="${k < u ? 'usado' : ''}"></i>`).join('') + `<span>${Math.max(0, 2 - u)} de 2 giros disponíveis nesta semana</span>`;
  const hj = diaServidor || hojeISO(); $('p-data').max = hj; if (!$('p-data').value) $('p-data').value = hj;
  const antes = !campanha.aberta || hojeMs() < isoLocal(temp.ini), depois = campanha.aberta && hojeMs() >= isoLocal(temp.fim) + DIA;
  $('aviso-temp').textContent = antes ? `${temp.nome} estreia em ${ddmm(isoLocal(temp.ini))}. Até lá, deixe seu cadastro pronto: os giros começam na estreia.` : depois ? `${temp.nome} terminou em ${ddmm(isoLocal(temp.fim))}. Obrigado por participar!` : '';
  $('aviso-temp').classList.toggle('hide', !(antes || depois));
  $('p-data').min = [temp.ini, isoDe(semana(hojeMs()))].sort()[1]; pintaSaldo(); pintaReservas(); constancia(); renderCartaz();
  const gs = painel.giros || []; pintaLivelo('meus-livelo', gs.some(g => ehLivelo(g.premio_id) && !devolve(g.status) && g.status !== STATUS[2]));
  $('meus').innerHTML = gs.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Proposta</th><th>Prêmio</th><th>Status</th></tr></thead><tbody>'
    + gs.map(g => `<tr><td>${esc(dt(g.criado_em))}</td><td>${esc(g.proposta)}</td><td>${esc(g.premio)}</td><td>${esc(g.status)}</td></tr>`).join('') + '</tbody></table></div>' : 'Nenhum giro ainda.';
}

// ---------- vitrine e status da campanha ----------
async function carregaCampanha() { try { const r = await rpc('status_campanha'); campanha = r; diaServidor = r.hoje || diaServidor; if (r.temporada) temp = r.temporada; } catch (e) {} document.body.classList.toggle('so-vitrine', !campanha.aberta && !campanha.cadastro); atualizaCabecalho(); }
function renderTeaser() {
  const t = $('teaser'), fechada = !campanha.aberta;
  t.classList.toggle('hide', !fechada || !['v-entrar','v-cad','v-home'].some(v => !$(v).classList.contains('hide')));
  if (!fechada) return;
  const dias = Math.ceil((isoLocal(temp.ini) - isoLocal(diaServidor || hojeISO())) / DIA);
  t.innerHTML = `<span class="em">EM BREVE</span><h2>${esc(temp.nome)}</h2><b class="dias">${dias > 1 ? 'Faltam ' + dias + ' dias' : dias === 1 ? 'Estreia amanhã!' : 'Estreia em breve!'}</b>
    <p class="mut" style="margin:4px 0 0">Estreia em ${ddmm(isoLocal(temp.ini))}. Todo giro é premiado. A cada venda da semana, você responde 3 perguntas e gira a roleta.</p>
    ${dias > 0 ? '<ul class="pr"><li>Prêmios: surpresa! Você descobre na estreia.</li></ul>' : `<ul class="pr">${PREMIOS.filter(p => p.v).map(p => `<li>${esc(p.nome)}</li>`).join('')}<li>Pontos Livelo</li></ul>`}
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

// ---------- recuperar senha do administrador ----------
$('l-esqueci-adm').addEventListener('click', e => { e.preventDefault(); $('f-ra').reset(); $('f-ra').classList.remove('hide'); $('ra-ok').classList.add('hide'); msg('ra-err', ''); $('ra-login').value = $('l-user').value; show('v-rec-adm'); });
const voltaLogin = () => { $('ra-novo').textContent = ''; msg('login-err', ''); limpaLogins(); show('v-login'); };
$('b-ra-voltar').addEventListener('click', voltaLogin); $('b-ra-fim').addEventListener('click', voltaLogin);
$('f-ra').addEventListener('submit', async e => { e.preventDefault(); const login = $('ra-login').value.trim().toUpperCase(), s = $('ra-senha').value;
  if (!reLogin.test(login)) return msg('ra-err', 'Login inválido: use F seguido de 7 números.');
  if (s.length < 10 || !/[A-Za-z]/.test(s) || !/\d/.test(s)) return msg('ra-err', 'A senha precisa ter pelo menos 10 caracteres, com letras e números.');
  if (s !== $('ra-conf').value) return msg('ra-err', 'As senhas não conferem.');
  $('b-ra').disabled = true;
  try { const r = await rpc('admin_recuperar', { p_login: login, p_codigo: $('ra-cod').value, p_nova: s }); $('f-ra').reset(); $('f-ra').classList.add('hide'); $('ra-novo').textContent = r.codigo; $('ra-ok').classList.remove('hide'); }
  catch (err) { msg('ra-err', erroTxt(err)); } $('b-ra').disabled = false; });
$('b-cod').addEventListener('click', async () => { const b = $('b-cod'); if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = 'Confirmar: gerar e cancelar o anterior'; return; }
  delete b.dataset.confirmar; b.textContent = 'Gerar código de recuperação';
  try { const r = await rpc('admin_codigo'); $('cod-novo').textContent = r.codigo; $('cod-novo').classList.remove('hide'); $('cod-msg').textContent = 'Guarde agora: ele não aparece de novo.'; } catch (e) { $('cod-msg').textContent = erroTxt(e); } });

// ---------- equipe de administradores (as regras são do servidor: aqui só aparece o que ele devolver) ----------
async function carregaEquipe() { $('eq').classList.add('hide'); $('eq-cod').classList.add('hide'); $('eq-cod-c').textContent = ''; msg('eq-msg', '');
  try { const r = await rpc('admin_equipe'); if (r.principal) { pintaEquipe(r.lista); $('eq').classList.remove('hide'); } } catch (e) {} }
function pintaEquipe(l) { $('tb-eq').innerHTML = l.map(p => `<tr><td data-l="Nome">${esc(p.nome || 'Você')}</td><td data-l="Login">${esc(p.login)}</td><td data-l="Situação">${p.principal ? 'Administrador principal' : !p.ativo ? '<span class="err">Bloqueado</span>' : p.pendente ? 'Falta criar a senha' : '<span class="okmsg">Com acesso</span>'}</td><td data-l="Último acesso">${p.entrou ? dt(p.entrou) : '—'}</td><td data-l="Ações">${p.principal ? '' : `<span class="row" style="gap:8px">${p.ativo ? `<button type="button" class="ghost" data-eq="cod" data-login="${esc(p.login)}" data-nome="${esc(p.nome)}">Gerar novo código</button>` : ''}<button type="button" class="ghost" data-eq="${p.ativo ? 'bloq' : 'lib'}" data-login="${esc(p.login)}">${p.ativo ? 'Bloquear' : 'Liberar'}</button></span>`}</td></tr>`).join(''); }
const mostraCodEq = (nome, c) => { $('eq-cod-n').textContent = nome; $('eq-cod-c').textContent = c; $('eq-cod').classList.remove('hide'); };
const listaEq = async () => { const r = await rpc('admin_equipe'); pintaEquipe(r.lista || []); };
$('f-eq').addEventListener('submit', async e => { e.preventDefault(); const login = $('eq-login').value.trim().toUpperCase(), nome = $('eq-nome').value.trim(); msg('eq-msg', ''); $('eq-cod').classList.add('hide');
  if (!reLogin.test(login)) return msg('eq-msg', 'Login inválido: use F seguido de 7 números.');
  $('b-eq').disabled = true; try { const r = await rpc('admin_equipe_incluir', { p_login: login, p_nome: nome }); $('f-eq').reset(); mostraCodEq(nome, r.codigo); await listaEq(); } catch (err) { msg('eq-msg', erroTxt(err)); } $('b-eq').disabled = false; });
$('tb-eq').addEventListener('click', async e => { const b = e.target.closest('button[data-eq]'); if (!b) return; const k = b.dataset.eq;
  if (k !== 'lib' && b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = k === 'bloq' ? 'Confirmar bloqueio' : 'Confirmar: o anterior deixa de valer'; return; }
  b.disabled = true; msg('eq-msg', ''); $('eq-cod').classList.add('hide');
  try { if (k === 'cod') { const r = await rpc('admin_equipe_codigo', { p_login: b.dataset.login }); mostraCodEq(b.dataset.nome, r.codigo); } else await rpc('admin_equipe_acesso', { p_login: b.dataset.login, p_ativo: k === 'lib' }); await listaEq(); } catch (err) { b.disabled = false; msg('eq-msg', erroTxt(err)); } });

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
let A = { giros: [], vend: {}, ocor: [], fotos: [], questoes: [], filmes: [], chaves: 0, ctl: null, cal: [] };
// lê a tabela inteira, de mil em mil linhas (o servidor entrega no máximo mil por vez)
async function tudo(t, ord, desc) { const out = []; for (let i = 0; ; i += 1000) { const { data, error } = await sb.from(t).select('*').order(ord, { ascending: !desc }).range(i, i + 999); if (error) throw error; out.push(...data); if (data.length < 1000) return out; } }
async function carregaAdm() {
  const [giros, vend, ocor, fotos, questoes, filmes, chaves, ctl, cal] = await Promise.all([tudo('giros', 'criado_em', true), tudo('vendedores', 'chave_p'), tudo('ocorrencias', 'id', true), tudo('fotos', 'enviada_em', true), tudo('questoes', 'id'), tudo('filmes', 'n'), tudo('chaves_autorizadas', 'chave_p'), rpc('admin_controle'), rpc('admin_calendario')]);
  A = { giros, vend: Object.fromEntries(vend.map(v => [v.id, v])), ocor, fotos, questoes, filmes, chaves: chaves.length, ctl, cal };
}
function renderCamp() { const on = !!campanha.liberada, espera = on && !campanha.aberta;
  $('camp-status').textContent = espera ? 'ABERTA, ESPERANDO A ESTREIA' : on ? 'ABERTA' : 'FECHADA'; $('camp-status').className = 'status-camp ' + (on ? 'on' : 'off');
  $('camp-txt').textContent = espera ? `Tudo pronto: os giros começam sozinhos em ${ddmm(isoLocal(temp.ini))}, às 8h. O cadastro já está liberado.` : on ? 'Os vendedores estão registrando propostas e girando a roleta.' : `Os vendedores veem a vitrine "Em breve" e podem criar acesso e cadastro, mas ainda não giram. Abra no dia da estreia (${ddmm(isoLocal(temp.ini))}).`;
  $('b-camp').textContent = on ? 'Fechar campanha' : 'Abrir campanha'; delete $('b-camp').dataset.confirmar; $('camp-msg').textContent = ''; }
function renderCad() { const on = !!campanha.cadastro, aberta = !!campanha.liberada;
  $('cad-status').textContent = on ? 'LIBERADO' : 'BLOQUEADO'; $('cad-status').className = 'status-camp ' + (on ? 'on' : 'off');
  $('cad-txt').textContent = aberta ? 'Com a campanha aberta, o cadastro fica sempre liberado.' : on ? 'Os vendedores já podem criar acesso e fazer o cadastro, mas ainda não giram.' : 'O link mostra só a vitrine "Em breve": sem tela de login, sem cadastro e sem as regras. Ideal enquanto o regulamento está em aprovação.';
  $('b-cad').textContent = on ? 'Bloquear cadastro' : 'Liberar cadastro'; $('b-cad').disabled = aberta; delete $('b-cad').dataset.confirmar; $('cad-msg').textContent = ''; }
$('b-cad').addEventListener('click', async () => { const b = $('b-cad'), liberar = !campanha.cadastro;
  if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = liberar ? 'Confirmar: LIBERAR cadastro' : 'Confirmar: BLOQUEAR cadastro'; return; }
  b.disabled = true; try { await rpc('admin_cadastro', { p_liberado: liberar }); await carregaCampanha(); renderCad(); } catch (e) { $('cad-msg').textContent = erroTxt(e); } b.disabled = false; renderCad(); });
$('b-camp').addEventListener('click', async () => { const b = $('b-camp'), abrir = !campanha.liberada;
  if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = abrir ? 'Confirmar: ABRIR agora' : 'Confirmar: FECHAR agora'; $('camp-msg').textContent = abrir ? 'Os giros serão liberados para todos os vendedores.' : 'Os giros param na hora para todos os vendedores.'; return; }
  b.disabled = true; try { await rpc('admin_campanha', { p_aberta: abrir }); await carregaCampanha(); renderCamp(); renderCad(); await carregaAdm(); renderAdm(); } catch (e) { $('camp-msg').textContent = erroTxt(e); } b.disabled = false; });
async function entraAdmin() { limpaLogins(); await carregaCampanha(); renderCamp(); renderCad(); $('adm-quem').textContent = 'Conectado como ' + adm; show('v-admin'); carregaEquipe(); try { await carregaAdm(); } catch (e) { $('adm-quem').textContent = 'Não foi possível carregar os dados. Atualize a página.'; return; } const s = $('t-f'); s.innerHTML = A.filmes.map(f => `<option value="${f.n}">${esc(f.nome)}</option>`).join(''); s.value = temp.n; periodoRl(); renderAdm(); }
STATUS.forEach(s => $('flt').insertAdjacentHTML('beforeend', `<option>${esc(s)}</option>`));
function renderAdm() {
  const V = id => A.vend[id] || {}, f = $('flt').value, b = $('busca').value.trim().toLowerCase(), todos = A.giros.filter(g => { if (f && g.status !== f) return false; if (!b) return true; const v = V(g.vendedor); return [v.nome, v.apelido, v.chave_p, v.cpf, v.parceiro, g.proposta].some(x => String(x || '').toLowerCase().includes(b)); }), rows = todos.slice(0, 200), cont = s => A.giros.filter(g => g.status === s).length;
  $('kpis').innerHTML = [['Giros', A.giros.length], ['Vendedores', Object.keys(A.vend).length], ['A validar', cont(STATUS[0])], ['A entregar', cont(STATUS[1])], ['Entregues', cont(STATUS[2])], ['Recusadas', cont(STATUS[3])], ['Irregulares', cont(STATUS[4])]]
    .map(([t, v]) => `<div class="kpi"><b>${v}</b><span class="mut">${t}</span></div>`).join('');
  $('tb-n').textContent = todos.length > 200 ? `Mostrando os 200 mais recentes de ${nf(todos.length)}. Use a busca ou baixe o relatório para ver todos.` : '';
  $('tb').innerHTML = rows.length ? rows.map(g => { const v = V(g.vendedor); return `<tr><td>${esc(dt(g.criado_em))}</td><td>${esc(v.nome)}${v.apelido ? ` <span class="mut">(${esc(v.apelido)})</span>` : ''}<br><span class="mut small">${esc(v.celular)} · ${esc(v.email)}</span></td><td>${esc(v.chave_p)}</td><td>${esc(v.cpf)}</td><td>${esc(v.parceiro)}</td>
    <td>${esc(g.proposta)}</td><td>${g.data_venda ? esc(ddmm(isoLocal(g.data_venda))) : ''}</td><td>${esc(g.segmento)}</td><td>${g.credito ? esc(brl(g.credito)) : ''}</td>
    <td>${esc(g.quiz)}<br><span class="mut small">${esc(g.quiz_tentativas)} tentativa(s)</span></td><td><b>${esc(g.premio)}</b></td>
    <td><select data-g="${esc(g.id)}" aria-label="Status do giro">${STATUS.map(s => `<option${g.status === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>${g.status_por ? `<br><span class="mut small">${esc(g.status_por)} · ${esc(dt(g.status_em))}</span>` : ''}</td></tr>`; }).join('')
    : '<tr><td colspan="12" class="mut">Nenhum giro registrado ainda.</td></tr>';
  $('tb2').innerHTML = A.ocor.length ? A.ocor.slice(0, 200).map(o => `<tr><td>${esc(dt(o.em))}</td><td>${esc(o.tipo)}</td><td>${esc(o.quem)}</td><td>${esc(o.proposta || '')}</td><td>${esc(o.detalhe)}</td></tr>`).join('') : '<tr><td colspan="5" class="mut">Nenhuma ocorrência.</td></tr>';
  // constância do mês
  const k = mesSemana(hojeMs()), ws = semanasDoMes(k), porV = {};
  A.giros.filter(g => !devolve(g.status)).forEach(g => (porV[g.vendedor] = porV[g.vendedor] || []).push({ t: isoLocal(dt0(g.criado_em)) }));
  $('cons-adm-sub').textContent = `${nomeMes(k)}: ${ws.length} semanas (a semana conta no mês em que começa).`;
  $('tb3').innerHTML = Object.keys(A.vend).length ? Object.values(A.vend).map(v => { const gv = porV[v.id] || [], at = new Set(gv.map(x => semana(x.t))), n = ws.filter(w => at.has(w)).length, sq = sequencia(gv, hojeMs());
    return `<tr><td>${esc(v.nome)}${v.apelido ? ` <span class="mut">(${esc(v.apelido)})</span>` : ''}</td><td>${esc(v.chave_p)}</td><td>${n} de ${ws.length}</td><td>${esc(selo(sq) || '—')}</td><td><button type="button" class="ghost" data-senha="${esc(v.id)}" data-nome="${esc(v.chave_p + ' ' + (v.nome || ''))}">Senha provisória</button><div class="okmsg small" data-senha-out="${esc(v.id)}"></div></td></tr>`; }).join('') : '<tr><td colspan="5" class="mut">Nenhum vendedor cadastrado ainda.</td></tr>';
  // cartaz
  const fs = A.filmes.find(f => f.n === +$('t-f').value) || temp, cT = temp; temp = fs;
  const fotoDe = id => A.fotos.find(x => x.vendedor === id && x.temporada === fs.nome);
  $('tb4').innerHTML = Object.keys(A.vend).length ? Object.values(A.vend).map(v => { const gv = porV[v.id] || [], e = estadoTemp(gv), ft = fotoDe(v.id);
    return `<tr><td>${esc(v.nome)}</td><td>${esc(v.chave_p)}</td><td>${e.feitas} de ${e.ws.length}${e.acabou && e.feitas === e.ws.length && e.ws.length ? ' <span class="okmsg">· habilitado</span>' : ''}</td>
    <td>${ft ? `<button type="button" class="ghost" data-ver="${esc(ft.caminho)}">Ver foto</button>` : '<span class="mut small">Reservado</span>'}</td>
    <td>${ft ? `<select data-f="${esc(v.id)}" aria-label="Situação da foto">${FOTO_ST.map(o => `<option${o === ft.status ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>` : '—'}</td></tr>`; }).join('') : '<tr><td colspan="5" class="mut">Nenhum vendedor cadastrado ainda.</td></tr>';
  temp = cT;
  renderQ();
  $('ch-sit').innerHTML = A.chaves ? `<b class="okmsg">${nf(A.chaves)} chaves habilitadas.</b> Só elas conseguem se cadastrar.` : '<b>Cadastro aberto:</b> qualquer chave P se cadastra, e a venda é conferida com o NewCon antes do prêmio. Se você colar uma lista aqui, só as chaves dela passam a se cadastrar.';
  renderCtl(); renderCal();
}
// dia do giro no horário de Brasília
const dt0 = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
$('flt').addEventListener('change', renderAdm); $('busca').addEventListener('input', renderAdm); $('t-f').addEventListener('change', renderAdm);
$('tb3').addEventListener('click', async e => { const b = e.target.closest('button[data-senha]'); if (!b) return;
  const out = document.querySelector(`[data-senha-out="${CSS.escape(b.dataset.senha)}"]`);
  if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = 'Confirmar troca'; out.textContent = 'A senha atual do vendedor deixa de valer.'; return; }
  b.disabled = true;
  try { const r = await rpc('admin_senha_provisoria', { p_vendedor: b.dataset.senha }); out.textContent = `Nova senha de ${b.dataset.nome}: ${r.senha}. Passe ao vendedor por telefone ou WhatsApp.`; b.textContent = 'Senha gerada'; }
  catch (err) { out.textContent = erroTxt(err); b.disabled = false; } });
// validar ou entregar na mão, sem as cinco conferências, só com justificativa
let excecao = null; const fechaJust = () => { excecao = null; $('just').classList.add('hide'); $('just-x').value = ''; };
async function mudaStatus(p) { try { const r = await rpc('admin_status', p); if (r.justificar) { excecao = p; $('just-t').textContent = `Este giro ainda não passou nas cinco conferências: ${r.motivo}. Para validar mesmo assim, escreva o motivo (pelo menos 10 letras).`; $('just').classList.remove('hide'); $('just').scrollIntoView({ block: 'center' }); $('just-x').focus(); return; }
    fechaJust(); await carregaAdm(); renderAdm(); } catch (err) { $('csv-msg').textContent = erroTxt(err); renderAdm(); } }
$('tb').addEventListener('change', e => { const s = e.target.closest('select[data-g]'); if (s) { fechaJust(); mudaStatus({ p_giro: s.dataset.g, p_status: s.value }); } });
$('b-just').addEventListener('click', () => { if (excecao) mudaStatus({ ...excecao, p_justifica: $('just-x').value }); });
$('b-just-n').addEventListener('click', () => { fechaJust(); renderAdm(); });
$('tb4').addEventListener('change', async e => { const s = e.target.closest('select[data-f]'); if (!s) return; try { await rpc('admin_foto', { p_vendedor: s.dataset.f, p_filme: (A.filmes.find(f => f.n === +$('t-f').value) || temp).nome, p_status: s.value }); await carregaAdm(); renderAdm(); } catch (err) {} });
$('tb4').addEventListener('click', async e => { const b = e.target.closest('button[data-ver]'); if (!b) return; const { data } = await sb.storage.from('cartaz').createSignedUrl(b.dataset.ver, 600); if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener'); });
// ---------- banco de questões ----------
let qPag = 0; const Q_N = 10;
const filtraQ = () => { const st = $('qv-st').value, tm = $('qv-tm').value, b = semAc($('qv-bu').value); return A.questoes.filter(q => (!st || (st === 's') === q.validada) && (!tm || q.tema === tm) && (!b || semAc([q.id, q.pergunta, ...q.opcoes, q.explicacao, q.fonte || ''].join(' ')).includes(b))).sort((x, y) => (+x.id.slice(1)) - (+y.id.slice(1))); };
function renderQ() { const temas = [...new Set(A.questoes.map(q => q.tema))].sort((a, b) => a.localeCompare(b)), tm = $('qv-tm').value, s = $('qv-st').value;
  $('qv-tm').innerHTML = '<option value="">Todos os temas</option>' + temas.map(t => `<option value="${esc(t)}"${t === tm ? ' selected' : ''}>${esc(t)} (${A.questoes.filter(q => q.tema === t && (!s || (s === 's') === q.validada)).length})</option>`).join(''); $('qe-temas').innerHTML = temas.map(t => `<option value="${esc(t)}">`).join('');
  const l = filtraQ(), n = Math.max(1, Math.ceil(l.length/Q_N)); qPag = Math.min(Math.max(0, qPag), n - 1); const pg = l.slice(qPag*Q_N, qPag*Q_N + Q_N), val = A.questoes.filter(q => q.validada).length;
  $('qv-cont').textContent = `${val} questões no quiz · ${A.questoes.length - val} a validar · ${A.questoes.length} no total`;
  $('qv').innerHTML = pg.map(q => `<div class="qv"><div><b>${esc(q.id.toUpperCase())} · ${esc(q.tema)}</b>${q.validada ? ' <span class="okmsg small">no quiz</span>' : ''}<br>${esc(q.pergunta)}<ol type="a">${q.opcoes.map((o, i) => `<li${i === q.correta ? ' class="ct"' : ''}>${esc(o)}${i === q.correta ? ' ✓' : ''}</li>`).join('')}</ol><span class="mut small">${esc(q.explicacao)}${q.fonte ? ` <b>Fonte:</b> ${esc(q.fonte)}` : ''}</span></div>
    <div style="display:grid;gap:8px"><button type="button" ${q.validada ? 'class="ghost" ' : ''}data-qv="${esc(q.id)}">${q.validada ? 'Retirar' : 'Validar'}</button><button type="button" class="ghost" data-qe="${esc(q.id)}">Corrigir</button></div></div>`).join('') || '<p class="mut">Nenhuma questão com esse filtro.</p>';
  $('qv-pg').textContent = l.length ? `Página ${qPag + 1} de ${n} · ${nf(l.length)} questões` : ''; $('b-qv-a').disabled = !qPag; $('b-qv-p').disabled = qPag >= n - 1; const pend = pg.filter(q => !q.validada).length; $('b-qv').classList.toggle('hide', !pend); $('b-qv').textContent = pend === 1 ? 'Validar a desta página' : `Validar as ${pend} desta página`; delete $('b-qv').dataset.confirmar; }
const recarregaQ = async t => { A.questoes = await tudo('questoes', 'id'); renderQ(); $('qv-msg').textContent = t; };
const validaQ = async (ids, ok) => { try { const r = await rpc('admin_questao_validar', { p_ids: ids, p_ok: ok }); await recarregaQ(`${ok ? 'Validada' : 'Retirada'}${ids.length > 1 ? 's' : ''}. ${r.validadas} no quiz.`); } catch (e) { $('qv-msg').textContent = erroTxt(e); } };
['qv-st','qv-tm'].forEach(i => $(i).addEventListener('change', () => { qPag = 0; renderQ(); })); $('qv-bu').addEventListener('input', () => { qPag = 0; renderQ(); });
$('b-qv-a').addEventListener('click', () => { qPag--; renderQ(); }); $('b-qv-p').addEventListener('click', () => { qPag++; renderQ(); });
$('b-qv').addEventListener('click', () => { const b = $('b-qv'); if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = 'Li todas: confirmar validação'; return; } validaQ(filtraQ().slice(qPag*Q_N, qPag*Q_N + Q_N).filter(q => !q.validada).map(q => q.id), true); });
let qEd = null;
function abreQ(q) { qEd = q ? q.id : ''; $('qe-t').textContent = q ? `Corrigir ${q.id.toUpperCase()}${q.validada ? ': ao salvar, ela sai do quiz até você validar de novo' : ''}` : 'Nova questão'; $('qe-tema').value = q?.tema || ''; $('qe-fonte').value = q?.fonte || ''; $('qe-p').value = q?.pergunta || ''; $('qe-e').value = q?.explicacao || '';
  $('qe-o').innerHTML = (q?.opcoes || ['', '', '']).map((o, i) => `<div class="qeo"><input type="radio" name="qe-c" value="${i}" aria-label="Alternativa ${i+1} é a correta"${q && q.correta === i ? ' checked' : ''}><input class="qe-alt" maxlength="300" required aria-label="Alternativa ${i+1}" value="${esc(o)}"></div>`).join(''); msg('qe-err', ''); $('qe').classList.remove('hide'); $('qe').scrollIntoView({ block: 'center' }); }
$('b-qnova').addEventListener('click', () => abreQ(null)); $('b-qe-n').addEventListener('click', () => $('qe').classList.add('hide'));
$('qv').addEventListener('click', e => { const v = e.target.closest('[data-qv]'), d = e.target.closest('[data-qe]'); if (v) { v.disabled = true; validaQ([v.dataset.qv], !A.questoes.find(q => q.id === v.dataset.qv).validada).then(renderQ); } if (d) abreQ(A.questoes.find(q => q.id === d.dataset.qe)); });
$('qe').addEventListener('submit', async e => { e.preventDefault(); const c = document.querySelector('[name=qe-c]:checked'); if (!c) return msg('qe-err', 'Marque a alternativa correta.');
  try { const r = await rpc('admin_questao_salvar', { p_id: qEd, p_tema: $('qe-tema').value, p_pergunta: $('qe-p').value, p_opcoes: [...document.querySelectorAll('.qe-alt')].map(x => x.value), p_correta: +c.value, p_explicacao: $('qe-e').value, p_fonte: $('qe-fonte').value }); $('qe').classList.add('hide'); await recarregaQ(`Questão ${r.id.toUpperCase()} salva. Falta validar.`); } catch (err) { msg('qe-err', erroTxt(err)); } });

// ---------- planilha do Excel (.xlsx) feita no próprio navegador ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return b => { let c = ~0; for (let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; }; })();
function zip(arqs) { const enc = new TextEncoder(), partes = [], dir = []; let pos = 0; const cab = (sig, v) => { const d = new DataView(new ArrayBuffer(sig === 1 ? 30 : 46)); let o = 0; const w = (n, x) => { n === 2 ? d.setUint16(o, x, true) : d.setUint32(o, x, true); o += n; }; w(4, sig === 1 ? 0x04034b50 : 0x02014b50); if (sig === 2) w(2, 20); w(2, 20); w(2, 0x800); w(2, 0); w(2, 0); w(2, 0x5A21); w(4, v.crc); w(4, v.t); w(4, v.t); w(2, v.n.length); w(2, 0); if (sig === 2) { w(2, 0); w(2, 0); w(2, 0); w(4, 0); w(4, v.pos); } return new Uint8Array(d.buffer); };
  for (const [nome, txt] of arqs) { const n = enc.encode(nome), b = enc.encode(txt), v = { crc: CRC(b), t: b.length, n, pos }; partes.push(cab(1, v), n, b); pos += 30 + n.length + b.length; dir.push(cab(2, v), n); }
  const td = dir.reduce((s, x) => s + x.length, 0), f = new DataView(new ArrayBuffer(22)); f.setUint32(0, 0x06054b50, true); f.setUint16(8, arqs.length, true); f.setUint16(10, arqs.length, true); f.setUint32(12, td, true); f.setUint32(16, pos, true); return [...partes, ...dir, new Uint8Array(f.buffer)]; }
function planilha(nome, abas) { const x = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), col = i => { let s = ''; for (i++; i; i = Math.floor((i - 1)/26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const cel = (v, l, c, s) => v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? `<c r="${col(c)}${l}"${s ? ` s="${s}"` : ''}><v>${v}</v></c>` : `<c r="${col(c)}${l}" t="inlineStr"${s ? ` s="${s}"` : ''}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const N = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006';
  const fol = abas.map(a => { const L = [a.cab, ...a.linhas], w = a.cab.map((_, c) => Math.min(48, Math.max(9, ...L.slice(0, 300).map(l => String(l[c] ?? '').length + 2)))); return `${N}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${w.map((v, i) => `<col min="${i+1}" max="${i+1}" width="${v}" customWidth="1"/>`).join('')}</cols><sheetData>${L.map((l, i) => `<row r="${i+1}">${l.map((v, c) => cel(v, i + 1, c, i ? 0 : 1)).join('')}</row>`).join('')}</sheetData>${a.linhas.length ? `<autoFilter ref="A1:${col(a.cab.length - 1)}${L.length}"/>` : ''}</worksheet>`; });
  const T = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  baixa(`${nome}.xlsx`, `${T}.sheet`, zip([['[Content_Types].xml', `${N}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}.styles+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${T}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${N}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${N}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${abas.map((a, i) => `<sheet name="${x(a.nome).slice(0, 31)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${N}<Relationships xmlns="${P}/relationships">${abas.map((_, i) => `<Relationship Id="rId${i+1}" Type="${R}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${N}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF13215A"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...fol.map((f, i) => [`xl/worksheets/sheet${i+1}.xml`, f])])); }

// ---------- relatório dos prêmios ----------
function periodoRl() { const seg = semana(hojeMs()), v = $('rl-per').value, D = (a, b) => { $('rl-de').value = isoDe(a); $('rl-ate').value = isoDe(b); };
  if (v === 's') D(seg, seg + 6*DIA + DIA/2); else if (v === 'p') D(seg - 7*DIA + DIA/2, seg - DIA/2); else if (v === 'f') { $('rl-de').value = temp.ini; $('rl-ate').value = temp.fim; } else if (A.filmes.length) { $('rl-de').value = A.filmes[0].ini; $('rl-ate').value = isoDe(isoLocal(A.filmes[A.filmes.length-1].fim) + 120*DIA); } }
$('rl-per').addEventListener('change', periodoRl);
$('b-rl').addEventListener('click', async () => { const b = $('b-rl'); b.disabled = true; $('rl-msg').textContent = 'Preparando…';
  try { const r = await rpc('admin_relatorio', { p_de: $('rl-de').value || null, p_ate: $('rl-ate').value || null }), L = r.linhas, dd = s => s ? s.slice(0, 10).split('-').reverse().join('/') : '';
    const cab = ['Proposta','Vendedor','Chave P','CPF ou CNPJ','Celular','E-mail','Parceiro','Prêmio','Valor da carta (R$)','Data do giro','Venda informada','Segmento','Crédito (R$)','Adesão no NewCon','Chave P no NewCon','CPF ou CNPJ no NewCon','1ª parcela','Status','Conferência','Conferido em','Conferido por','Status alterado em','Alterado por','Exceção','Autoriza divulgar o nome','CPF para os pontos Livelo'];
    const lin = g => [g.proposta, g.nome, g.chave_p, g.cpf, g.celular, g.email, g.parceiro, PR[g.premio_id]?.nome || g.premio, PR[g.premio_id]?.v ?? '', dt(g.giro_em), dd(g.data_venda), g.segmento, +g.credito || '', dd(g.nc_data), g.nc_chave, g.nc_cpf, g.nc_em ? (g.nc_paga ? 'Paga' : 'Não paga') : '', g.status, g.conferencia, dt(g.nc_em), g.nc_por, dt(g.status_em), g.status_por, g.excecao, g.divulga ? 'Sim' : 'Não', PR[g.premio_id]?.v ? '' : g.cpf_livelo];
    // lista pronta para os banners: só prêmio validado e só quem autorizou. Do CPF ou CNPJ, só os dois últimos dígitos; nunca chave P nem contato
    const curto = g => { const n = String(g.nome || '').trim().split(/\s+/); return String(g.cpf).length === 14 || n.length < 2 ? n.join(' ') : `${n[0]} ${n[n.length-1][0].toUpperCase()}.`; };
    const val = L.filter(g => g.status === STATUS[1] || g.status === STATUS[2]), irr = L.filter(g => devolve(g.status)), ag = L.filter(g => g.status === STATUS[0]);
    const res = [['Período', `${dd(r.de)} a ${dd(r.ate)}`], ['Gerado em', dt(r.gerado_em)], ['Gerado por', r.por], ['', ''], ['Prêmios validados', val.length], ['   dos quais já entregues', val.filter(g => g.status === STATUS[2]).length], ['   dos quais validados por exceção', val.filter(g => g.excecao).length], ['Irregulares', L.filter(g => g.status === STATUS[4]).length], ['Recusados', L.filter(g => g.status === STATUS[3]).length], ['Ainda aguardando', ag.length], ['Total de giros no relatório', L.length], ['', ''], ...PREMIOS.map(p => [`Validados: ${p.nome}`, val.filter(g => g.premio_id === p.id).length])];
    planilha(`premios-${r.de}-a-${r.ate}`, [{ nome: 'Resumo', cab: ['Item','Valor'], linhas: res }, { nome: 'Validados', cab, linhas: val.map(lin) }, { nome: 'Para divulgar', cab: ['Prêmio','Ganhador','CPF ou CNPJ','Parceiro','Data do giro'], linhas: PREMIOS.flatMap(p => val.filter(g => g.divulga && g.premio_id === p.id).map(g => [p.nome, curto(g), (String(g.cpf).length === 14 ? '**.***.***/****-' : '***.***.***-') + String(g.cpf).slice(-2), g.parceiro, dt(g.giro_em)])) }, { nome: 'Irregulares e recusados', cab, linhas: irr.map(lin) }, { nome: 'Aguardando', cab, linhas: ag.map(lin) }]);
    $('rl-msg').textContent = `Baixado: ${nf(val.length)} validados, ${nf(irr.length)} irregulares ou recusados, ${nf(ag.length)} aguardando.`; rpc('admin_registro', { p_tipo: 'Relatório baixado', p_detalhe: `prêmios ${r.de} a ${r.ate} · ${L.length} linhas` }).catch(() => {});
  } catch (e) { $('rl-msg').textContent = erroTxt(e); } b.disabled = false; });
function baixa(nome, tipo, partes) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(partes, { type: tipo })); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function copia(rows, cab, el, nome) { planilha(`${nome}-${diaServidor || hojeISO()}`, [{ nome, cab, linhas: rows }]); $(el).textContent = 'Arquivo baixado.'; rpc('admin_registro', { p_tipo: 'Relatório baixado', p_detalhe: `${nome} · ${rows.length} linhas` }).catch(() => {}); }
$('b-csv').addEventListener('click', () => copia(A.giros.map(g => { const v = A.vend[g.vendedor] || {}; return [dt(g.criado_em), v.nome, v.apelido, v.chave_p, v.cpf, v.celular, v.email, v.parceiro, g.proposta, g.data_venda, g.segmento, g.credito, g.quiz, g.quiz_tentativas, g.quiz_detalhe, g.premio, g.filme, g.urna?.sorteado, g.urna?.bilhetes, g.status, g.status_por, g.status_em ? dt(g.status_em) : '']; }),
  ['data_giro','vendedor','apelido','chave_p','cpf_ou_cnpj','celular','email','parceiro','proposta','data_venda','segmento','credito','quiz_acertos','quiz_tentativas','quiz_questoes','premio','filme','bilhete_sorteado','bilhetes_na_urna','status','alterado_por','alterado_em'], 'csv-msg', 'giros'));
$('b-csv2').addEventListener('click', () => copia(A.ocor.map(o => [dt(o.em), o.tipo, o.quem, o.proposta || '', o.detalhe]), ['data','tipo','quem','proposta','detalhe'], 'csv2-msg', 'ocorrencias'));
$('b-backup').addEventListener('click', async () => { $('csv-msg').textContent = 'Preparando…';
  try { const T = { admins: 'login', config: 'chave', questoes: 'id', chaves_autorizadas: 'chave_p', vendedores: 'chave_p', filmes: 'n', premios: 'ordem', lotes: 'dia', propostas: 'numero', quiz_sessoes: 'criado_em', giros: 'criado_em', newcon: 'proposta', fotos: 'enviada_em', ocorrencias: 'id' }, dados = {};
    for (const [t, o] of Object.entries(T)) dados[t] = await tudo(t, o);
    baixa(`backup-roleta-${dt0(Date.now())}.json`, 'application/json', [JSON.stringify({ gerado_em: new Date().toISOString(), por: adm, ...dados }, null, 1)]);
    await rpc('admin_registro', { p_tipo: 'Backup baixado', p_detalhe: 'Backup completo em JSON' }); $('csv-msg').textContent = 'Backup baixado.';
  } catch (e) { $('csv-msg').textContent = 'Não foi possível gerar o backup.'; } });

// ---------- controle da roleta e mensagem para o canal ----------
const num = nf;
function controle() { const c = A.ctl, ls = c.premios.map(x => ({ p: { ...x, pts: !x.grande }, hoje: x.hoje, sem: x.sem, rSem: x.rsem, filme: x.filme, rFilme: x.rfilme, val: x.val, ent: x.ent, ok: x.ok }));
  return { f: c.filme, t: c.agora, ab: c.funcionando, ls, tot: k => ls.reduce((s, l) => s + l[k], 0), agora: Object.fromEntries(c.premios.map(x => [x.id, x.agora])), ini: isoLocal(c.semana_ini), fim: isoLocal(c.semana_fim) }; }
function renderCtl() { if (!A.ctl) return; const c = controle(), nAg = Object.values(c.agora).reduce((a, b) => a + b, 0);
  $('ctl-sub').textContent = `${c.f.nome} · semana de ${ddmm(c.ini)} a ${ddmm(c.fim)}`;
  $('ctl-kpis').innerHTML = [['Saíram hoje', c.tot('hoje')], [c.ab ? 'Disponíveis agora' : 'Lote atual (roleta fechada)', nAg], ['Saíram na semana', c.tot('sem')], ['Restam na semana', c.tot('rSem')], ['Saíram no filme', c.tot('filme')], ['Restam no filme', c.tot('rFilme')]].map(([t, v]) => `<div class="kpi"><b>${nf(v)}</b><span class="mut">${t}</span></div>`).join('');
  const cs = ['hoje','sem','rSem','filme','rFilme','val','ent','ok'];
  $('ctl-tb').innerHTML = c.ls.map(l => `<tr><td><b>${esc(l.p.nome)}</b></td>${cs.map(x => `<td>${nf(l[x])}</td>`).join('')}</tr>`).join('') + `<tr><td><b>Total</b></td>${cs.map(x => `<td><b>${nf(c.tot(x))}</b></td>`).join('')}</tr>`;
  if (!msgEditada) montaMsg(c); }
let msgEditada=false;
function montaMsg(c){
 const pl=(n,s,p)=>nf(n)+' '+(n===1?s:p),quando=new Date(c.t).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).replace(', ',' às ').replace(/:(\d\d)$/,'h$1');
 const lista=q=>c.ls.map(l=>[l.p,q(l)]).filter(([p,n])=>n>0&&!p.pts).map(([p,n])=>`• ${p.nome}: ${nf(n)}`),pts=q=>c.ls.filter(l=>l.p.pts).reduce((s,l)=>s+q(l),0);
 const tipo=$('msg-tipo').value,q=tipo==='semana'?l=>l.rSem:tipo==='hoje'?l=>c.agora[l.p.id]:l=>l.rFilme,resta=c.ls.reduce((s,l)=>s+q(l),0),gr=lista(q),np=pts(q);
 const saiu=(n,quando)=>n?`${quando} já ${n===1?'saiu':'saíram'} ${pl(n,'prêmio','prêmios')} na roleta.`:'';
 let a;
 if(tipo==='semana')a=[saiu(c.tot('sem'),'Nesta semana'),resta?`Ainda ${resta===1?'resta':'restam'} ${pl(resta,'prêmio','prêmios')} até ${ddmm(c.fim)}!`:'Os prêmios desta semana acabaram. O próximo lote abre na semana que vem!'];
 else if(tipo==='hoje')a=[saiu(c.tot('hoje'),'Hoje'),!c.ab?'A roleta está fechada agora e reabre às 8h. Prepare a sua venda!':resta?`Há ${pl(resta,'prêmio disponível','prêmios disponíveis')} agora!`:'O lote de hoje acabou. Fique de olho no próximo, que abre às 8h!'];
 else{const g=c.ls.filter(l=>!l.p.pts),s=g.reduce((y,l)=>y+l.filme,0),rg=g.reduce((y,l)=>y+l.rFilme,0);a=[s?`Neste filme já ${s===1?'saiu':'saíram'} ${pl(s,'prêmio grande','prêmios grandes')}.`:'',rg?`Ainda ${rg===1?'resta':'restam'} ${pl(rg,'prêmio grande','prêmios grandes')} até ${ddmm(isoLocal(c.f.fim))}!`:'Todos os prêmios grandes deste filme já saíram.']}
 const itens=[...gr,...(np&&tipo!=='grandes'?[`• Pacotes de pontos Livelo: ${nf(np)}`]:[])];
 $('msg-txt').value=[`🎬 *${c.f.nome}*`,a.filter(Boolean).join(' '),...(itens.length?[itens.join('\n')]:[]),
  ...(resta?[c.ab?'Vendeu nesta semana? Registre a proposta, acerte o quiz e gire agora mesmo a sua roleta!':'Vendeu nesta semana? Registre a proposta, acerte o quiz e gire quando a roleta abrir!','São até 2 giros por semana, das 8h às 22h (horário de Brasília). Quem chega primeiro, gira primeiro.']:[]),
  ...(gr.length?['Viagens e produtos são entregues em carta de crédito no valor do prêmio.']:[]),`Saldo de ${quando}. Muda a cada giro.`].join('\n\n')}
$('msg-txt').addEventListener('input',()=>{msgEditada=true});
$('msg-tipo').addEventListener('change',()=>{msgEditada=false;$('msg-ok').textContent='';montaMsg(controle())});
$('b-msg-at').addEventListener('click',()=>{msgEditada=false;rpc('admin_controle').then(x=>{A.ctl=x;$('msg-ok').textContent='Números atualizados.';renderCtl()},e=>{$('msg-ok').textContent=erroTxt(e)})});
$('b-msg').addEventListener('click',()=>navigator.clipboard.writeText($('msg-txt').value).then(()=>$('msg-ok').textContent='Mensagem copiada. Cole no WhatsApp ou no e-mail.',()=>{$('msg-txt').select();$('msg-ok').textContent='Texto selecionado: use Copiar no seu aparelho.'}));
$('b-ctl').addEventListener('click',()=>{const c=controle();copia([...c.ls.map(l=>[l.p.nome,l.hoje,l.sem,l.rSem,l.filme,l.rFilme,l.val,l.ent,l.ok]),['Total',...['hoje','sem','rSem','filme','rFilme','val','ent','ok'].map(c.tot)]],['premio','sairam_hoje','sairam_semana','restam_semana','sairam_filme','restam_filme','a_validar','a_entregar','entregues'],'ctl-msg','controle')});

// ---------- calendário ----------
const soma = o => PREMIOS.reduce((s, p) => s + (o[p.id] || 0), 0);
function periodos(v) { const g = new Map(); A.cal.forEach((w, i) => { const k = v === 'semana' ? w.ini : v === 'mes' ? w.ini.slice(0, 7) : w.filme;
    if (!g.has(k)) g.set(k, { nome: v === 'semana' ? `Semana ${i+1} · ${ddmm(isoLocal(w.ini))}` : v === 'mes' ? nomeMes(k) : A.filmes.find(f => f.n === k).nome, q: {}, s: {}, atual: false });
    const x = g.get(k); if (isoLocal(w.ini) === semana(hojeMs())) x.atual = true; PREMIOS.forEach(p => { x.q[p.id] = (x.q[p.id] || 0) + (w.previsto[p.id] || 0); x.s[p.id] = (x.s[p.id] || 0) + (w.saiu[p.id] || 0); }); }); return [...g.values()]; }
function renderCal() { const ps = periodos($('cal-v').value);
  $('cal-th').innerHTML = '<th>Período</th>' + PREMIOS.map(p => `<th>${esc(p.nome)}</th>`).join('') + '<th>Total</th>';
  const lin = (n, q, s, at) => `<tr${at ? ' style="background:#0f3a35"' : ''}><td><b>${esc(n)}</b></td>${PREMIOS.map(p => `<td>${nf(q[p.id])}${s[p.id] ? `<br><span class="okmsg small">saíram ${nf(s[p.id])}</span>` : ''}</td>`).join('')}<td><b>${nf(soma(q))}</b></td></tr>`;
  const T = { q: {}, s: {} }; ps.forEach(x => PREMIOS.forEach(p => ['q','s'].forEach(k => T[k][p.id] = (T[k][p.id] || 0) + x[k][p.id])));
  $('cal-tb').innerHTML = ps.map(x => lin(x.nome, x.q, x.s, x.atual)).join('') + lin('Total do ano', T.q, T.s); }
$('cal-v').addEventListener('change', renderCal);
$('b-cal').addEventListener('click', () => copia(periodos($('cal-v').value).map(x => [x.nome, ...PREMIOS.map(p => x.q[p.id]), ...PREMIOS.map(p => x.s[p.id])]), ['periodo', ...PREMIOS.map(p => 'previsto ' + p.nome), ...PREMIOS.map(p => 'saiu ' + p.nome)], 'cal-msg', 'calendario'));

// ---------- conferência com o NewCon ----------
let ncLinhas = null;
function leCsv(t) { t = t.replace(/^\ufeff/, ''); const cab = t.split(/\r?\n/)[0], d = [';', '\t', ','].sort((a, b) => cab.split(b).length - cab.split(a).length)[0], out = []; let l = [''], asp = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (asp) { if (c === '"') { if (t[i+1] === '"') { l[l.length-1] += '"'; i++; } else asp = false; } else l[l.length-1] += c; }
    else if (c === '"') asp = true; else if (c === d) l.push(''); else if (c === '\n') { out.push(l); l = ['']; } else if (c !== '\r') l[l.length-1] += c; }
  out.push(l); return out.filter(x => x.some(y => y.trim())); }
const semAc = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function dataIso(s) { let m = /^(\d{1,2})\/(\d{1,2})\/(\d{2})(?!\d)/.exec(s.trim()); if (m) return `20${m[3]}-${pad(m[2])}-${pad(m[1])}`; m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s.trim()); if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`; m = /^(\d{4}-\d{2}-\d{2})/.exec(s.trim()); return m ? m[1] : null; }
const NC_T = { ok: 'Confere', parcela: 'Aguarda a 1ª parcela', analise: 'Em análise', irregular: 'Irregular: bloqueia o vendedor', falta: 'Não está no arquivo' }, NC_O = ['irregular','analise','falta','parcela','ok'];
function mostraNc(r) { $('nc-res').textContent = `${nf(r.conferem)} conferem · ${nf(r.sem_parcela)} aguardam a 1ª parcela · ${nf(r.em_analise)} em análise · ${nf(r.irregulares)} irregulares · ${nf(r.nao_encontradas.length)} não estão no arquivo`;
  const l = [...r.linhas, ...r.nao_encontradas.map(x => ({ ...x, classe: 'falta', motivo: `Giro de ${ddmm(isoLocal(x.dia))}. Continua aguardando.` }))].sort((x, y) => NC_O.indexOf(x.classe) - NC_O.indexOf(y.classe));
  $('nc-tb').innerHTML = l.slice(0, 300).map(x => `<tr><td>${esc(x.proposta)}</td><td>${esc(x.vendedor)}</td><td>${esc(x.premio)}</td><td class="${x.classe === 'irregular' ? 'err' : x.classe === 'ok' ? 'okmsg' : ''}">${NC_T[x.classe]}</td><td>${esc(x.motivo)}</td></tr>`).join('') + (l.length > 300 ? `<tr><td colspan="5" class="mut">Mostrando 300 de ${nf(l.length)}.</td></tr>` : ''); }
// colunas do relatório: o app sugere e o administrador confirma
const NC_C = [['p','Proposta',c => /proposta/.test(c)],['d','Data de adesão',c => /adesao/.test(c), c => /data.*(venda|contrat)/.test(c)],['c','Chave P do vendedor',c => /chave/.test(c), c => /matricula|cod.*vend/.test(c), c => /vendedor/.test(c) && !/cpf|cnpj|documento|nome/.test(c)],
  ['f','CPF ou CNPJ do vendedor',c => /cpf|cnpj|documento/.test(c) && /vend/.test(c), c => /cpf|cnpj/.test(c) && !/client|consorciad|titular|comprador|parceir|empresa|loja|administradora/.test(c)],['g','1ª parcela paga',c => /parcela/.test(c) && /pag|quit/.test(c), c => /pag|quit|parcela/.test(c)]];
let ncTab = null;
const limpaNc = () => { ncLinhas = null; $('b-nc').classList.add('hide'); ['nc-res','nc-col','nc-msg'].forEach(i => $(i).textContent = ''); $('nc-tb').innerHTML = ''; };
const cpfOk = d => { if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false; const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += d[i]*(n + 1 - i); return s*10 % 11 % 10; }; return dv(9) == d[9] && dv(10) == d[10]; };
const cnpjOk = d => { if (!/^[0-9A-Z]{12}\d\d$/.test(d) || /^(.)\1+$/.test(d)) return false; const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += (d.charCodeAt(i) - 48)*(2 + (n - 1 - i) % 8); s %= 11; return s < 2 ? 0 : 11 - s; }; return dv(12) == d[12] && dv(13) == d[13]; };
// CPF ou CNPJ sem pontuação, com os zeros à esquerda que a planilha come
const docNorm = v => { const d = String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); return !d ? '' : /^\d{8,11}$/.test(d) ? d.padStart(11, '0') : /^[0-9A-Z]{12,14}$/.test(d) ? d.padStart(14, '0') : ''; };
const PAGO = /^(s|sim|pag[ao]|1|x|true|quitad[ao])$/;
// base colada sem títulos: reconhece cada coluna pelo conteúdo
function achaPorConteudo(L) { const am = L.slice(0, 200), n = Math.max(...am.map(l => l.length)), taxa = (i, t) => { const c = am.map(l => String(l[i] || '').trim()).filter(Boolean); return c.length ? c.filter(t).length/c.length : 0; }, usa = {}, livre = i => !Object.values(usa).includes(i);
  const pega = (k, t, min) => { let m = min, q = -1; for (let i = 0; i < n; i++) { const x = livre(i) ? taxa(i, t) : 0; if (x >= m && (q < 0 || x > m)) { m = x; q = i; } } if (q >= 0) usa[k] = q; };
  pega('d', v => !!dataIso(v), .8); pega('c', v => /^P\d{7}$/i.test(v), .8); pega('f', v => { const d = docNorm(v); return cpfOk(d) || cnpjOk(d); }, .8); pega('g', v => /^(s|sim|n|nao|x|true|false|(nao )?(pag|quitad)[ao]|pendente|em aberto|aberto)$/.test(semAc(v)) || !!dataIso(v), .8); pega('p', v => /^[\d.\-\/]{4,20}$/.test(v), .8); return usa; }
function lerNc(t) { limpaNc(); ncTab = null; $('nc-map').classList.add('hide'); if (!t.trim()) return;
  try { if (t.startsWith('PK')) throw Object.assign(new Error('Este arquivo é uma planilha do Excel. Copie as colunas e cole acima, ou salve como CSV.'), { negocio: true });
    let L = leCsv(t); const titulo = !L[0].some(c => dataIso(c) || /^P\d{7}$/i.test(c.trim()) || /^[\d.\-\/]{6,}$/.test(c.trim())), cab = L[0].map(semAc), usa = titulo ? {} : achaPorConteudo(L);
    if (titulo) { const ocup = []; for (const k of ['p','d','f','g','c']) { const [, , ...rs] = NC_C.find(x => x[0] === k); for (const re of rs) { const s = cab.findIndex((c, i) => !ocup.includes(i) && re(c)); if (s >= 0) { usa[k] = s; ocup.push(s); break; } } } if (L.length < 2) throw Object.assign(new Error('Só encontrei os títulos, sem nenhuma venda.'), { negocio: true }); }
    else L = [Array.from({ length: Math.max(...L.map(l => l.length)) }, (_, i) => { const ex = (L.find(l => (l[i] || '').trim()) || [])[i] || ''; return `Coluna ${i+1} (${ex.trim().slice(0, 18)})`; }), ...L];
    ncTab = L; $('nc-sel').innerHTML = NC_C.map(([k, n]) => `<div><label for="nc-${k}">${n}</label><select id="nc-${k}"><option value="-1">Não encontrei</option>${L[0].map((c, i) => `<option value="${i}"${i === usa[k] ? ' selected' : ''}>${esc(c || 'Coluna ' + (i+1))}</option>`).join('')}</select></div>`).join('');
    $('nc-map').classList.remove('hide'); if (NC_C.every(([k]) => usa[k] >= 0)) $('b-nc-ver').click(); else $('nc-col').textContent = 'Não reconheci todas as colunas. Escolha acima as que faltam e clique em Conferir.';
  } catch (e) { $('nc-col').textContent = e.negocio ? e.message : 'Não foi possível ler os dados. Confira se copiou as colunas certas.'; } }
$('nc-arq').addEventListener('change', async () => { const f = $('nc-arq').files[0]; $('nc-txt').value = ''; if (!f) return lerNc(''); const buf = await f.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder('windows-1252').decode(buf); } lerNc(t); });
let ncEsp = null; $('nc-txt').addEventListener('input', () => { clearTimeout(ncEsp); $('nc-arq').value = ''; ncEsp = setTimeout(() => lerNc($('nc-txt').value), 400); });
// base grande: lê direto da área de transferência e mostra só o começo, para a tela não travar
$('nc-txt').addEventListener('paste', e => { const t = e.clipboardData?.getData('text/plain') || ''; if (t.length < 60000) return; e.preventDefault(); clearTimeout(ncEsp); $('nc-arq').value = '';
  const l = t.split(/\r?\n/); $('nc-txt').value = l.slice(0, 6).join('\n') + `\n… ${nf(l.filter(x => x.trim()).length)} linhas coladas`; setTimeout(() => lerNc(t), 30); });
$('b-nc-limpa').addEventListener('click', () => { $('nc-txt').value = ''; $('nc-arq').value = ''; lerNc(''); });
const aba = n => { $('v-admin').dataset.aba = n; ['painel','validar'].forEach(x => $('aba-' + x).setAttribute('aria-selected', x === n)); };
['painel','validar'].forEach(x => $('aba-' + x).addEventListener('click', () => aba(x)));
$('nc-sel').addEventListener('change', limpaNc);
$('b-nc-ver').addEventListener('click', async () => { if (!ncTab) return; limpaNc(); const I = Object.fromEntries(NC_C.map(([k]) => [k, +$('nc-' + k).value]));
  if (I.p < 0 || I.d < 0) return $('nc-col').textContent = 'Escolha pelo menos as colunas de proposta e de data de adesão.';
  const us = Object.values(I).filter(x => x >= 0); if (new Set(us).size < us.length) return $('nc-col').textContent = 'A mesma coluna foi escolhida para dois itens. Confira.';
  const v = [], vz = (l, k) => I[k] >= 0 ? String(l[I[k]] || '').trim() : ''; let ruins = 0;
  for (const l of ncTab.slice(1)) { const p = vz(l, 'p').replace(/\D/g, ''), d = dataIso(vz(l, 'd')); if (!p || !d) { ruins++; continue; }
    const c = vz(l, 'c'), m = /^P?(\d{1,7})$/i.exec(c) || /\bP(\d{7})\b/i.exec(c), f = docNorm(vz(l, 'f')), g = vz(l, 'g');
    v.push({ proposta: p, data_adesao: d, chave_p: m ? 'P' + m[1].padStart(7, '0') : '', cpf: f, parcela_paga: PAGO.test(semAc(g)) || !!dataIso(g) }); }
  if (!v.length) return $('nc-col').textContent = 'Nenhuma linha com proposta e data válidas. Confira as colunas escolhidas.';
  const falta = NC_C.filter(([k]) => I[k] < 0).map(([, n]) => n); $('nc-col').textContent = `Li ${nf(v.length)} linhas${ruins ? `, ${nf(ruins)} ignoradas sem proposta ou data` : ''}.${falta.length ? ` Sem ${falta.join(' e ')}, nenhum prêmio será validado.` : ''}`;
  $('b-nc-ver').disabled = true;
  // só saem do navegador as vendas que têm giro na campanha
  try { await carregaAdm(); renderAdm(); const tem = new Set(A.giros.map(g => g.proposta)); let env = v.filter(x => tem.has(x.proposta.replace(/^0+/, ''))); $('nc-col').textContent += ` ${nf(env.length)} têm giro na campanha.`; if (!env.length) env = [{ proposta: '0', data_adesao: '2027-01-04' }];
    const r = await rpc('admin_newcon', { p_linhas: env, p_aplicar: false }); mostraNc(r); ncLinhas = env; $('b-nc').classList.toggle('hide', !r.linhas.length); if (r.irregulares) $('nc-msg').textContent = `Atenção: ${nf(r.irregulares)} giro(s) serão desclassificados e os vendedores, bloqueados.`; }
  catch (e) { $('nc-col').textContent = erroTxt(e); } $('b-nc-ver').disabled = false; });
$('b-nc').addEventListener('click', async () => { if (!ncLinhas) return; $('b-nc').disabled = true;
  try { const r = await rpc('admin_newcon', { p_linhas: ncLinhas, p_aplicar: true }); mostraNc(r); $('nc-msg').textContent = 'Conferência gravada. Os prêmios validados já estão em "a entregar". Baixe o relatório logo abaixo.'; $('nc-txt').value = ''; $('nc-arq').value = ''; $('b-nc').classList.add('hide'); ncLinhas = null; await carregaAdm(); renderAdm(); } catch (e) { $('nc-msg').textContent = erroTxt(e); } $('b-nc').disabled = false; });
$('b-ch').addEventListener('click', async () => { const l = $('ch-txt').value.split(/\n/).map(x => x.split(/[;\t,]/)).filter(x => x[0].trim()).map(x => ({ chave_p: x[0].trim().toUpperCase(), parceiro: (x[1] || '').trim() })), ruins = l.filter(x => !reChaveP.test(x.chave_p));
  if (!l.length) return $('ch-msg').textContent = 'Cole pelo menos uma chave.'; if (ruins.length) return $('ch-msg').textContent = 'Chave inválida: ' + ruins.slice(0, 3).map(x => x.chave_p).join(', ');
  try { const r = await rpc('admin_chaves', { p_linhas: l }); $('ch-msg').textContent = `${r.total} chaves habilitadas no total.`; $('ch-txt').value = ''; await carregaAdm(); renderAdm(); } catch (e) { $('ch-msg').textContent = erroTxt(e); } });

// ---------- ver como vendedor (teste do administrador, só neste navegador) ----------
function simula(nome, a) { const T = teste, seg = semana(isoLocal(T.dia)), sorteia3 = () => { const l = T.questoes.filter(q => !T.vistas.has(q.id)), base = l.length >= 3 ? l : T.questoes, m = [...base].sort(() => Math.random() - .5).slice(0, 3); m.forEach(q => T.vistas.add(q.id)); return m; }, pub = l => l.map(q => ({ id: q.id, pergunta: q.pergunta, opcoes: q.opcoes }));
  const sd = () => ({ funcionando: true, total: Object.values(T.est).reduce((x, y) => x + y, 0), premios: PREMIOS.map(p => ({ id: p.id, nome: p.nome, grande: !!p.v, qtd: T.est[p.id] || 0 })), saiu_hoje: T.giros.length, proximo_lote: null });
  if (nome === 'status_campanha') return { aberta: true, liberada: true, cadastro: true, temporada: T.filme, hoje: T.dia };
  if (nome === 'meu_painel') return { vendedor: { ...T.perfil }, giros: [...T.giros].reverse(), giros_semana: T.giros.length, temporada: T.filme, hoje: T.dia, saldo: sd(), bloqueio: null, reservadas: Object.values(T.props).filter(p => !p.girada), foto: null, pode_foto: false, filme_foto: null };
  if (nome === 'cadastrar') { Object.assign(T.perfil, { nome: a.p_nome, apelido: a.p_apelido, celular: a.p_celular, email: a.p_email, parceiro: a.p_parceiro, divulga: a.p_divulga }); return { ok: true }; }
  if (nome === 'iniciar_proposta') { const n = String(a.p_numero).replace(/\D/g, '').replace(/^0+/, ''), v = isoLocal(a.p_data);
    if (!a.p_declaro) return { erro: 'Marque a declaração de que você fez esta venda, na data informada.' }; if (n.length < 4) return { erro: 'Número de proposta inválido.' }; if (!(a.p_valor > 0)) return { erro: 'Informe o valor do crédito.' };
    if (v > isoLocal(T.dia)) return { erro: 'A data da venda não pode ser no futuro.' }; if (v < seg) return { erro: `Só valem vendas desta semana (de ${ddmm(seg)} a ${ddmm(seg + 6*DIA + DIA/2)}). Essa venda não dá giro.` };
    let p = T.props[n]; if (p && p.girada) return { erro: 'Esta proposta já está registrada na campanha e não pode ser usada de novo.' };
    if (!p && T.giros.length + Object.values(T.props).filter(x => !x.girada).length >= 2) return { sem_giro: true, mensagem: 'Proposta registrada! Você já usou seus 2 giros desta semana; ela fica no seu histórico, mas não dá novo giro. Na segunda-feira tem giro novo.' };
    if (!p) p = T.props[n] = { numero: n, segmento: a.p_segmento, valor: a.p_valor, data: a.p_data, qs: sorteia3() };
    return { sessao: n, aprovado: !!p.aprovado, questoes: pub(p.qs) }; }
  if (nome === 'responder_quiz') { const p = T.props[a.p_sessao], res = p.qs.map((q, i) => ({ correta: q.correta, acertou: a.p_respostas[i] === q.correta, explicacao: q.explicacao })), ac = res.filter(x => x.acertou).length; p.aprovado = ac >= 2; if (!p.aprovado) p.qs = sorteia3(); return { resultado: res, acertos: ac, aprovado: p.aprovado, proximas: pub(p.qs) }; }
  if (nome === 'girar') { const p = T.props[a.p_sessao], urna = PREMIOS.flatMap(x => Array(T.est[x.id] || 0).fill(x)); if (!urna.length) return { erro: 'O lote de teste acabou. Clique em Recomeçar teste.' }; const x = urna[Math.floor(Math.random()*urna.length)]; T.est[x.id]--; p.girada = true;
    T.giros.push({ id: p.numero, proposta: p.numero, premio: x.v ? `Carta de crédito de ${brl(x.v)} (referência: ${x.nome})` : x.nome, premio_id: x.id, status: STATUS[0], criado_em: new Date(isoLocal(T.dia) + DIA/2).toISOString(), dia: T.dia }); return { premio_id: x.id, nome: x.nome, grande: !!x.v }; }
  return { erro: 'Esta parte não funciona no modo de teste.' }; }
async function abreTeste() { const b = $('aba-vend'); b.disabled = true; try { await carregaCampanha(); const f = A.filmes.find(x => x.n === temp.n) || A.filmes[0], hj = diaServidor || hojeISO(), ref = hj < f.ini ? f.ini : hj;
    const { data, error } = await sb.from('lotes').select('dia,premio_id,qtd').eq('filme', f.n).gte('dia', ref).gt('qtd', 0).order('dia').limit(60); if (error) throw error; const d0 = data[0]?.dia, est = Object.fromEntries(data.filter(l => l.dia === d0).map(l => [l.premio_id, l.qtd]));
    teste = { filme: { n: f.n, nome: f.nome, ini: f.ini, fim: f.fim }, dia: ref, lote: d0, est, questoes: A.questoes.filter(q => q.validada), vistas: new Set(), giros: [], props: {}, perfil: { nome: 'Vendedor de Teste', apelido: 'Teste', chave_p: 'P0000000', celular: '(61) 99999-0000', email: 'teste@exemplo.com', parceiro: 'Empresa de teste' } };
    document.body.classList.add('em-teste'); $('teste-txt').textContent = `Você está vendo a tela do vendedor como em ${ddmm(isoLocal(ref))}, com o lote de ${ddmm(isoLocal(d0 || ref))}. Nada é gravado e nenhum prêmio sai do estoque.`; fim = false; atual = null; msg('prop-err', ''); $('f-prop').reset(); await carregaPainel(); home();
  } catch (e) { teste = null; document.body.classList.remove('em-teste'); $('adm-quem').textContent = 'Não foi possível abrir o modo de teste. Tente de novo.'; } b.disabled = false; }
async function fechaTeste(saindo) { if (girando) return; teste = null; document.body.classList.remove('em-teste'); painel = null; perfil = null; atual = null; fim = false; saldo = null; msg('prop-err', ''); $('f-prop').reset(); await carregaCampanha(); atualizaCabecalho(); if (saindo) return sair(); if (location.hash !== '#admin') { location.hash = '#admin'; return; } rota(); }
$('aba-vend').addEventListener('click', abreTeste); $('b-teste-re').addEventListener('click', () => { if (!girando) abreTeste2(); }); $('b-teste-fim').addEventListener('click', () => fechaTeste());
async function abreTeste2() { teste = null; await abreTeste(); }

// ---------- campos de login sem preenchimento automático ----------
document.querySelectorAll('.sem-auto').forEach(i => { const lib = () => i.removeAttribute('readonly'); i.addEventListener('focus', lib); i.addEventListener('pointerdown', lib); i.addEventListener('touchstart', lib, { passive: true }); });
function limpaLogins() { ['e-chave','e-senha','e-conf','l-user','l-pass'].forEach(id => { const i = $(id); if (i) { i.value = ''; if (i.classList.contains('sem-auto')) i.setAttribute('readonly', ''); } }); }

// ---------- rotas ----------
async function sair() { try { if (papel === 'admin') await rpc('admin_registro', { p_tipo: 'Logout', p_detalhe: 'Saída do painel' }); } catch (e) {}
  await sb.auth.signOut(); limpaLogins(); $('cod-novo').textContent = ''; $('cod-novo').classList.add('hide'); $('cod-msg').textContent = ''; $('eq').classList.add('hide'); $('eq-cod-c').textContent = ''; $('tb-eq').innerHTML = ''; papel = null; adm = null; painel = null; perfil = null; atual = null; fim = false; $('nsair').classList.add('hide'); location.hash = '#vendedor'; rota(); }
function rota() {
  if (teste) return fechaTeste(location.hash === '#sair');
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
