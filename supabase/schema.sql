-- =====================================================================
-- Roleta do Canal Parceiro · BB Consórcios
-- Esquema do banco (Supabase / PostgreSQL)
-- Toda regra de negócio que vale prêmio roda AQUI, no servidor:
-- proposta única, venda da semana, 2 giros/semana, quiz, sorteio,
-- limites mensais (celular, motos e cinema), giro bônus da Constância e cartaz.
-- O navegador do vendedor só exibe telas e chama as funções abaixo.
-- Rode este arquivo inteiro no SQL Editor do Supabase.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- utilidades de data (fuso de Brasília) ----------
create or replace function public.hoje() returns date language sql stable as
$$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- segunda-feira da semana de uma data
create or replace function public.semana_ini(d date) returns date language sql immutable as
$$ select (d - ((extract(isodow from d)::int) - 1))::date $$;

-- a semana pertence ao mês em que cai a quinta-feira
create or replace function public.mes_semana(seg date) returns text language sql immutable as
$$ select to_char(seg + 3, 'YYYY-MM') $$;

create or replace function public.dia_local(t timestamptz) returns date language sql stable as
$$ select (t at time zone 'America/Sao_Paulo')::date $$;

-- ---------- tabelas ----------
create table if not exists public.admins (
  user_id uuid primary key,
  login   text not null unique check (login ~ '^F[0-9]{7}$')
);

create table if not exists public.config (
  chave text primary key,
  valor jsonb not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);

create table if not exists public.questoes (
  id text primary key,
  tema text not null,
  pergunta text not null,
  opcoes jsonb not null,           -- array de textos
  correta int not null,            -- índice (0..n-1) da opção certa
  explicacao text not null,
  validada boolean not null default false
);

-- opcional: lista de chaves P habilitadas (importe pelo Table Editor). Vazia = qualquer chave P pode se cadastrar.
create table if not exists public.chaves_autorizadas (
  chave_p text primary key check (chave_p ~ '^P[0-9]{7}$'),
  parceiro text
);

create table if not exists public.vendedores (
  id uuid primary key,             -- = auth.users.id
  chave_p text not null unique check (chave_p ~ '^P[0-9]{7}$'),
  nome text not null,
  apelido text,
  cpf text not null check (cpf ~ '^[0-9]{11}$'),
  celular text not null,
  email text not null,
  parceiro text not null,
  aceite_em timestamptz not null,
  criado_em timestamptz not null default now()
);

create table if not exists public.propostas (
  numero text primary key,
  vendedor uuid not null references public.vendedores(id),
  status text not null check (status in ('reservada','girada','sem_giro')),
  segmento text not null,
  valor numeric(14,2) not null check (valor > 0),
  data_venda date not null,
  criado_em timestamptz not null default now()
);

create table if not exists public.quiz_sessoes (
  id uuid primary key default gen_random_uuid(),
  vendedor uuid not null references public.vendedores(id),
  proposta text references public.propostas(numero),
  bonus_mes text,
  questoes text[] not null,
  tentativas int not null default 0,
  acertos int,
  detalhe text,
  aprovado boolean not null default false,
  extras int not null default 0,
  finalizada boolean not null default false,
  criado_em timestamptz not null default now()
);

create table if not exists public.giros (
  id uuid primary key default gen_random_uuid(),
  vendedor uuid not null references public.vendedores(id),
  proposta text references public.propostas(numero),
  bonus_mes text,
  data_venda date,
  segmento text,
  credito numeric(14,2),
  quiz text,
  quiz_tentativas int,
  quiz_detalhe text,
  premio_id text not null,
  premio text not null,
  extras int not null default 0,
  criado_em timestamptz not null default now(),
  status text not null default 'Aguardando validação'
    check (status in ('Aguardando validação','Validada – a entregar','Entregue','Recusada')),
  status_por text,
  status_em timestamptz
);
create unique index if not exists giros_proposta_unica on public.giros(proposta) where proposta is not null;
create unique index if not exists giros_bonus_unico on public.giros(vendedor, bonus_mes) where bonus_mes is not null;

create table if not exists public.celular_mes (
  mes text primary key,            -- 'YYYY-MM'
  giro uuid not null,
  vendedor uuid not null,
  em timestamptz not null default now()
);

create table if not exists public.fotos (
  vendedor uuid not null references public.vendedores(id),
  temporada text not null,
  caminho text not null,
  status text not null default 'Em análise'
    check (status in ('Em análise','Aprovada para o cartaz','Recusada: envie outra foto')),
  autorizacao_imagem boolean not null,
  enviada_em timestamptz not null default now(),
  status_por text,
  status_em timestamptz,
  primary key (vendedor, temporada)
);

-- registro de TODAS as operações (auditoria)
create table if not exists public.ocorrencias (
  id bigserial primary key,
  em timestamptz not null default now(),
  tipo text not null,
  vendedor uuid,
  quem text,
  proposta text,
  detalhe text
);

-- ---------- funções de apoio ----------
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

create or replace function public.login_admin() returns text language sql stable security definer set search_path = public as
$$ select login from public.admins where user_id = auth.uid() $$;

create or replace function public.cfg(k text) returns jsonb language sql stable security definer set search_path = public as
$$ select valor from public.config where chave = k $$;

create or replace function public.registra(p_tipo text, p_vendedor uuid, p_proposta text, p_detalhe text)
returns void language plpgsql security definer set search_path = public as $$
declare v_quem text;
begin
  select coalesce(login_admin(), (select chave_p || ' ' || nome from vendedores where id = p_vendedor)) into v_quem;
  insert into ocorrencias(tipo, vendedor, quem, proposta, detalhe) values (p_tipo, p_vendedor, v_quem, p_proposta, p_detalhe);
end $$;

create or replace function public.cpf_ok(c text) returns boolean language plpgsql immutable as $$
declare s int; r int; i int;
begin
  if c !~ '^[0-9]{11}$' or c ~ '^(\d)\1{10}$' then return false; end if;
  s := 0; for i in 1..9 loop s := s + substr(c,i,1)::int * (11 - i); end loop;
  r := (s * 10) % 11 % 10; if r <> substr(c,10,1)::int then return false; end if;
  s := 0; for i in 1..10 loop s := s + substr(c,i,1)::int * (12 - i); end loop;
  r := (s * 10) % 11 % 10; return r = substr(c,11,1)::int;
end $$;

create or replace function public.temporada() returns jsonb language sql stable security definer set search_path = public as
$$ select coalesce(cfg('temporada'), '{"nome":"Parte 1","ini":"2027-01-02","fim":"2027-03-31"}'::jsonb) $$;

create or replace function public.sortear_questoes() returns text[] language sql volatile security definer set search_path = public as
$$ select array(select id from questoes where validada order by random() limit 3) $$;

create or replace function public.questoes_publicas(ids text[]) returns jsonb language sql stable security definer set search_path = public as
$$ select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'pergunta', q.pergunta, 'opcoes', q.opcoes) order by array_position(ids, q.id)), '[]')
   from questoes q where q.id = any(ids) $$;

-- giros por proposta (não bônus) do vendedor na semana corrente + reservas abertas
create or replace function public.giros_semana(v uuid) returns int language sql stable security definer set search_path = public as $$
  select (select count(*) from giros g where g.vendedor = v and g.bonus_mes is null
            and semana_ini(dia_local(g.criado_em)) = semana_ini(hoje()))::int
       + (select count(*) from propostas p where p.vendedor = v and p.status = 'reservada'
            and semana_ini(dia_local(p.criado_em)) = semana_ini(hoje()))::int
$$;

-- ---------- funções chamadas pelo app (vendedor) ----------
create or replace function public.cadastrar(p_nome text, p_apelido text, p_cpf text, p_celular text, p_email text, p_parceiro text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid(); v_chave text := upper(split_part(auth.jwt() ->> 'email', '@', 1)); v_cpf text := regexp_replace(p_cpf, '\D', '', 'g');
begin
  if v is null then return jsonb_build_object('erro','Entre com sua chave P e senha.'); end if;
  if v_chave !~ '^P[0-9]{7}$' then return jsonb_build_object('erro','Login inválido: use sua chave P.'); end if;
  if exists (select 1 from chaves_autorizadas) and not exists (select 1 from chaves_autorizadas where chave_p = v_chave) then
    return jsonb_build_object('erro','Sua chave P não está habilitada para a campanha. Procure seu gestor do Canal Parceiro.');
  end if;
  if not cpf_ok(v_cpf) then return jsonb_build_object('erro','CPF inválido.'); end if;
  if coalesce(trim(p_nome),'') = '' or coalesce(trim(p_parceiro),'') = '' then return jsonb_build_object('erro','Preencha nome e empresa parceira.'); end if;
  if exists (select 1 from vendedores where cpf = v_cpf and id <> v) then return jsonb_build_object('erro','Este CPF já está cadastrado com outra chave P.'); end if;
  insert into vendedores(id, chave_p, nome, apelido, cpf, celular, email, parceiro, aceite_em)
  values (v, v_chave, trim(p_nome), nullif(left(trim(coalesce(p_apelido,'')),20),''), v_cpf, trim(p_celular), trim(p_email), trim(p_parceiro), now())
  on conflict (id) do update set nome = excluded.nome, apelido = excluded.apelido, cpf = excluded.cpf,
     celular = excluded.celular, email = excluded.email, parceiro = excluded.parceiro, aceite_em = now();
  perform registra('Cadastro', v, null, 'Cadastro salvo/atualizado');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.iniciar_proposta(p_numero text, p_segmento text, p_valor numeric, p_data date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid(); t jsonb := temporada(); v_ini date := (t->>'ini')::date; v_fim date := (t->>'fim')::date;
        v_num text := ltrim(regexp_replace(coalesce(p_numero,''), '\D', '', 'g'), '0'); p record; v_q text[]; v_s uuid; v_seg date := semana_ini(hoje());
begin
  if v is null or not exists (select 1 from vendedores where id = v) then return jsonb_build_object('erro','Complete seu cadastro primeiro.'); end if;
  if hoje() < v_ini then return jsonb_build_object('erro', format('A %s estreia em %s. Os giros começam nesse dia.', t->>'nome', to_char(v_ini,'DD/MM'))); end if;
  if hoje() > v_fim then return jsonb_build_object('erro', format('A %s terminou em %s.', t->>'nome', to_char(v_fim,'DD/MM'))); end if;
  if length(v_num) < 4 then return jsonb_build_object('erro','Número de proposta inválido.'); end if;
  if p_valor is null or p_valor <= 0 then return jsonb_build_object('erro','Informe o valor do crédito.'); end if;
  if p_data is null or p_data > hoje() then return jsonb_build_object('erro','A data da venda não pode ser no futuro.'); end if;
  if p_data < v_seg then
    perform registra('Venda fora da semana', v, v_num, format('Data informada %s; semana atual começou em %s', to_char(p_data,'DD/MM'), to_char(v_seg,'DD/MM')));
    return jsonb_build_object('erro', format('Só valem vendas desta semana (de %s a %s). Essa venda não dá giro.', to_char(v_seg,'DD/MM'), to_char(v_seg+6,'DD/MM')));
  end if;
  if p_data < v_ini or p_data > v_fim then return jsonb_build_object('erro','Só valem vendas feitas dentro do período da parte.'); end if;
  if (select count(*) from questoes where validada) < 3 then return jsonb_build_object('erro','O quiz ainda está em preparação. Tente de novo mais tarde.'); end if;

  perform pg_advisory_xact_lock(hashtext('proposta:' || v_num));
  perform pg_advisory_xact_lock(hashtext('vendedor:' || v::text));
  select * into p from propostas where numero = v_num;
  if found then
    if p.vendedor = v and p.status = 'reservada' and p.data_venda >= v_seg then
      select id into v_s from quiz_sessoes where proposta = v_num and not finalizada order by criado_em desc limit 1;
      if v_s is null then
        insert into quiz_sessoes(vendedor, proposta, questoes) values (v, v_num, sortear_questoes()) returning id into v_s;
      end if;
      return jsonb_build_object('sessao', v_s, 'retomada', true, 'aprovado', (select aprovado from quiz_sessoes where id = v_s),
        'questoes', questoes_publicas((select questoes from quiz_sessoes where id = v_s)));
    end if;
    perform registra('Proposta repetida', v, v_num, 'Tentativa de usar proposta já registrada na campanha');
    return jsonb_build_object('erro','Esta proposta já está registrada na campanha e não pode ser usada de novo.');
  end if;

  if giros_semana(v) >= 2 then
    insert into propostas(numero, vendedor, status, segmento, valor, data_venda) values (v_num, v, 'sem_giro', p_segmento, p_valor, p_data);
    perform registra('Sem giro: limite semanal', v, v_num, 'Proposta registrada depois dos 2 giros da semana');
    return jsonb_build_object('sem_giro', true, 'mensagem',
      'Proposta registrada! Você já usou seus 2 giros desta semana; ela fica no seu histórico, mas não dá novo giro. Na segunda-feira tem giro novo.');
  end if;

  insert into propostas(numero, vendedor, status, segmento, valor, data_venda) values (v_num, v, 'reservada', p_segmento, p_valor, p_data);
  v_q := sortear_questoes();
  insert into quiz_sessoes(vendedor, proposta, questoes) values (v, v_num, v_q) returning id into v_s;
  perform registra('Proposta registrada', v, v_num, format('%s · R$ %s · venda em %s', p_segmento, p_valor, to_char(p_data,'DD/MM/YYYY')));
  return jsonb_build_object('sessao', v_s, 'questoes', questoes_publicas(v_q));
end $$;

-- meses com giro bônus disponível para o vendedor
create or replace function public.bonus_disponivel(v uuid) returns text language plpgsql stable security definer set search_path = public as $$
declare k text; semanas date[]; s date; ok boolean;
begin
  for k in select distinct to_char(d, 'YYYY-MM') from generate_series(hoje() - 45, hoje() - 1, interval '1 day') d order by 1 loop
    select array_agg(w order by w) into semanas from (
      select distinct semana_ini(d::date) w from generate_series(to_date(k||'-01','YYYY-MM-DD') - 7, to_date(k||'-01','YYYY-MM-DD') + 37, interval '1 day') d
    ) x where mes_semana(w) = k;
    if semanas is null then continue; end if;
    if semanas[array_upper(semanas,1)] + 7 > hoje() then continue; end if;                      -- mês ainda não fechou
    if hoje() >= (to_date(k||'-01','YYYY-MM-DD') + interval '2 month')::date then continue; end if; -- prazo: fim do mês seguinte
    if exists (select 1 from giros where vendedor = v and bonus_mes = k) then continue; end if;
    ok := true;
    foreach s in array semanas loop
      if not exists (select 1 from giros g where g.vendedor = v and g.bonus_mes is null and g.status <> 'Recusada'
                     and semana_ini(dia_local(g.criado_em)) = s) then ok := false; exit; end if;
    end loop;
    if ok then return k; end if;
  end loop;
  return null;
end $$;

create or replace function public.iniciar_bonus() returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid(); k text; v_s uuid; v_q text[];
begin
  if v is null then return jsonb_build_object('erro','Entre com sua chave P e senha.'); end if;
  perform pg_advisory_xact_lock(hashtext('vendedor:' || v::text));
  k := bonus_disponivel(v);
  if k is null then return jsonb_build_object('erro','Você não tem giro bônus disponível.'); end if;
  select id into v_s from quiz_sessoes where vendedor = v and bonus_mes = k and not finalizada limit 1;
  if v_s is null then
    v_q := sortear_questoes();
    insert into quiz_sessoes(vendedor, bonus_mes, questoes) values (v, k, v_q) returning id into v_s;
  end if;
  return jsonb_build_object('sessao', v_s, 'bonus_mes', k, 'questoes', questoes_publicas((select questoes from quiz_sessoes where id = v_s)));
end $$;

create or replace function public.responder_quiz(p_sessao uuid, p_respostas int[]) returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid(); s record; res jsonb := '[]'; q record; i int := 0; ac int := 0; det text[] := '{}'; v_novas text[];
begin
  select * into s from quiz_sessoes where id = p_sessao and vendedor = v for update;
  if not found or s.finalizada then return jsonb_build_object('erro','Sessão de quiz inválida.'); end if;
  if s.aprovado then return jsonb_build_object('aprovado', true, 'acertos', s.acertos); end if;
  if coalesce(array_length(p_respostas,1),0) <> array_length(s.questoes,1) then return jsonb_build_object('erro','Responda todas as perguntas.'); end if;
  for q in select x.id, x.opcoes, x.correta, x.explicacao, t.ord from unnest(s.questoes) with ordinality t(qid, ord) join questoes x on x.id = t.qid order by t.ord loop
    i := q.ord;
    if p_respostas[i] = q.correta then ac := ac + 1; end if;
    det := det || (q.id || case when p_respostas[i] = q.correta then ' certo' else ' errado' end);
    res := res || jsonb_build_object('id', q.id, 'correta', q.correta, 'acertou', p_respostas[i] = q.correta, 'explicacao', q.explicacao);
  end loop;
  if ac >= 2 then
    update quiz_sessoes set tentativas = tentativas + 1, acertos = ac, detalhe = array_to_string(det, ', '), aprovado = true where id = p_sessao;
    return jsonb_build_object('aprovado', true, 'acertos', ac, 'resultado', res);
  end if;
  v_novas := sortear_questoes();
  update quiz_sessoes set tentativas = tentativas + 1, acertos = ac, detalhe = array_to_string(det, ', '), questoes = v_novas where id = p_sessao;
  perform registra('Quiz reprovado', v, coalesce(s.proposta, 'Bônus ' || s.bonus_mes), ac || '/3 · ' || array_to_string(det, ', '));
  return jsonb_build_object('aprovado', false, 'acertos', ac, 'resultado', res, 'proximas', questoes_publicas(v_novas));
end $$;

create or replace function public.girar(p_sessao uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid(); s record; pr record;
        w jsonb := '{"l500":35,"brinde":25,"l1000":20,"again":12,"l3000":7,"cine":3,"cel":1,"mt1":1,"mt2":1}'::jsonb || coalesce(cfg('pesos'), '{}'::jsonb);
        lim jsonb := '{"cel":1,"mt1":2,"mt2":2,"cine":30}'::jsonb || coalesce(cfg('limites'), '{}'::jsonb);
        nomes jsonb := '{"l500":"500 pontos Livelo","brinde":"Brinde BB Consórcios","l1000":"1.000 pontos Livelo","again":"Gire de novo!","l3000":"3.000 pontos Livelo","cine":"Ingresso de cinema","cel":"1 celular","mt1":"Moto elétrica 32 km/h","mt2":"Moto elétrica acima de 32 km/h"}';
        v_mes text := to_char(hoje(), 'YYYY-MM'); fora text[]; v_dv date; v_sg text := 'Giro bônus'; v_vl numeric; escolhido text; tot numeric; r numeric; k text; g uuid := gen_random_uuid();
begin
  if not campanha_aberta() then return trava_campanha(); end if;
  select * into s from quiz_sessoes where id = p_sessao and vendedor = v for update;
  if not found or s.finalizada or not s.aprovado then return jsonb_build_object('erro','Giro não liberado.'); end if;
  if s.proposta is not null then
    select * into pr from propostas where numero = s.proposta for update;
    if pr.status <> 'reservada' or pr.vendedor <> v then return jsonb_build_object('erro','Proposta já utilizada.'); end if;
    v_dv := pr.data_venda; v_sg := pr.segmento; v_vl := pr.valor;
  end if;

  -- um giro por vez a partir daqui: a contagem do limite mensal nunca passa do teto
  perform pg_advisory_xact_lock(hashtext('premios:' || v_mes));
  select coalesce(array_agg(l.key), '{}') into fora from jsonb_each_text(lim) l
    where (select count(*) from giros x where x.premio_id = l.key and to_char(dia_local(x.criado_em), 'YYYY-MM') = v_mes) >= l.value::numeric;
  if s.extras >= 2 then fora := fora || 'again'::text; end if;

  select sum(greatest(e.value::numeric, 0)) into tot from jsonb_each_text(w) e where nomes ? e.key and not (e.key = any(fora));
  r := random() * coalesce(tot, 0);
  for k in select e.key from jsonb_each_text(w) e where nomes ? e.key and not (e.key = any(fora)) order by e.key loop
    r := r - greatest((w->>k)::numeric, 0);
    if r < 0 then escolhido := k; exit; end if;
  end loop;
  escolhido := coalesce(escolhido, 'l500');

  if escolhido = 'again' then
    update quiz_sessoes set extras = extras + 1 where id = p_sessao;
    return jsonb_build_object('premio_id', 'again', 'premio', nomes->>'again', 'extras', s.extras + 1);
  end if;

  insert into giros(id, vendedor, proposta, bonus_mes, data_venda, segmento, credito, quiz, quiz_tentativas, quiz_detalhe, premio_id, premio, extras)
  values (g, v, s.proposta, s.bonus_mes, v_dv, v_sg, v_vl,
          s.acertos || '/3', s.tentativas, s.detalhe, escolhido, nomes->>escolhido, s.extras);
  if escolhido = 'cel' then insert into celular_mes(mes, giro, vendedor) values (v_mes, g, v) on conflict do nothing; end if;
  if s.proposta is not null then update propostas set status = 'girada' where numero = s.proposta; end if;
  update quiz_sessoes set finalizada = true where id = p_sessao;
  perform registra('Giro', v, coalesce(s.proposta, 'Bônus ' || s.bonus_mes), nomes->>escolhido || case when s.extras > 0 then ' (após ' || s.extras || ' giro(s) extra(s))' else '' end);
  return jsonb_build_object('premio_id', escolhido, 'premio', nomes->>escolhido, 'giro', g);
end $$;

create or replace function public.pode_enviar_foto(v uuid) returns boolean language plpgsql stable security definer set search_path = public as $$
declare t jsonb := temporada(); a date := (t->>'ini')::date; b date := (t->>'fim')::date; s date;
begin
  if hoje() <= b then return false; end if;
  for s in select distinct semana_ini(d::date) from generate_series(a, b, interval '1 day') d loop
    if s + 3 < a or s + 3 > b then continue; end if;
    if not exists (select 1 from giros g where g.vendedor = v and g.bonus_mes is null and g.status <> 'Recusada'
                   and semana_ini(dia_local(g.criado_em)) = s) then return false; end if;
  end loop;
  return true;
end $$;

create or replace function public.registrar_foto(p_caminho text, p_autorizo boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid(); t text := temporada()->>'nome';
begin
  if not coalesce(p_autorizo,false) then return jsonb_build_object('erro','Marque a autorização de uso de imagem.'); end if;
  if not pode_enviar_foto(v) then return jsonb_build_object('erro','Você não está habilitado para o cartaz desta parte.'); end if;
  if split_part(p_caminho, '/', 1) <> v::text then return jsonb_build_object('erro','Arquivo inválido.'); end if;
  insert into fotos(vendedor, temporada, caminho, autorizacao_imagem) values (v, t, p_caminho, true)
  on conflict (vendedor, temporada) do update set caminho = excluded.caminho, status = 'Em análise', enviada_em = now(), status_por = null, status_em = null
    where fotos.status = 'Recusada: envie outra foto';
  perform registra('Foto do cartaz enviada', v, null, t);
  return jsonb_build_object('ok', true);
end $$;

-- resumo do próprio vendedor (para as telas)
create or replace function public.meu_painel() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vendedor', (select to_jsonb(x) - 'cpf' from vendedores x where id = auth.uid()),
    'giros', coalesce((select jsonb_agg(jsonb_build_object('id',id,'proposta',proposta,'bonus_mes',bonus_mes,'premio',premio,'premio_id',premio_id,'status',status,'criado_em',criado_em,'dia',dia_local(criado_em)) order by criado_em desc) from giros where vendedor = auth.uid()), '[]'),
    'giros_semana', giros_semana(auth.uid()),
    'bonus', bonus_disponivel(auth.uid()),
    'celular_mes_saiu', exists (select 1 from celular_mes where mes = to_char(hoje(),'YYYY-MM')),
    'temporada', temporada(),
    'hoje', hoje(),
    'foto', (select to_jsonb(f) from fotos f where vendedor = auth.uid() and temporada = temporada()->>'nome'),
    'pode_foto', pode_enviar_foto(auth.uid()),
    'questoes_ok', (select count(*) >= 3 from questoes where validada)
  )
$$;

-- ---------- funções da administração ----------
create or replace function public.admin_status(p_giro uuid, p_status text) returns jsonb language plpgsql security definer set search_path = public as $$
declare antes text; v uuid; pr text;
begin
  if not is_admin() then return jsonb_build_object('erro','Acesso negado.'); end if;
  select status, vendedor, proposta into antes, v, pr from giros where id = p_giro for update;
  update giros set status = p_status, status_por = login_admin(), status_em = now() where id = p_giro;
  perform registra('Status alterado', v, pr, format('%s → %s', antes, p_status));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_config(p_chave text, p_valor jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return jsonb_build_object('erro','Acesso negado.'); end if;
  if p_chave not in ('pesos','limites','temporada','precos') then return jsonb_build_object('erro','Configuração desconhecida.'); end if;
  insert into config(chave, valor, atualizado_por) values (p_chave, p_valor, login_admin())
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now(), atualizado_por = excluded.atualizado_por;
  perform registra(case p_chave when 'pesos' then 'Chances alteradas' when 'limites' then 'Limites mensais alterados' when 'precos' then 'Preços do simulador' else 'Parte alterada' end, null, null, p_valor::text);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_questoes(p_ids text[]) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return jsonb_build_object('erro','Acesso negado.'); end if;
  if coalesce(array_length(p_ids,1),0) < 3 then return jsonb_build_object('erro','Valide pelo menos 3 questões.'); end if;
  update questoes set validada = (id = any(p_ids));
  perform registra('Questões validadas', null, null, array_to_string(p_ids, ', '));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_foto(p_vendedor uuid, p_status text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return jsonb_build_object('erro','Acesso negado.'); end if;
  update fotos set status = p_status, status_por = login_admin(), status_em = now() where vendedor = p_vendedor and temporada = temporada()->>'nome';
  perform registra('Foto do cartaz', p_vendedor, null, p_status);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_registro(p_tipo text, p_detalhe text) returns void language plpgsql security definer set search_path = public as $$
begin
  if is_admin() then perform registra(p_tipo, null, null, p_detalhe); end if;
end $$;

-- ---------- segurança (Row Level Security) ----------
alter table public.admins       enable row level security;
alter table public.chaves_autorizadas enable row level security;
alter table public.config       enable row level security;
alter table public.questoes     enable row level security;
alter table public.vendedores   enable row level security;
alter table public.propostas    enable row level security;
alter table public.quiz_sessoes enable row level security;
alter table public.giros        enable row level security;
alter table public.celular_mes  enable row level security;
alter table public.fotos        enable row level security;
alter table public.ocorrencias  enable row level security;

-- ninguém escreve direto nas tabelas: só pelas funções acima.
-- leitura: o vendedor vê só o que é dele; a administração vê tudo.
drop policy if exists le_admins on public.admins;             create policy le_admins on public.admins for select using (user_id = auth.uid());
drop policy if exists le_config on public.config;             create policy le_config on public.config for select using (auth.uid() is not null);
drop policy if exists le_questoes on public.questoes;         create policy le_questoes on public.questoes for select using (is_admin());
drop policy if exists le_vendedores on public.vendedores;     create policy le_vendedores on public.vendedores for select using (id = auth.uid() or is_admin());
drop policy if exists le_propostas on public.propostas;       create policy le_propostas on public.propostas for select using (vendedor = auth.uid() or is_admin());
drop policy if exists le_giros on public.giros;               create policy le_giros on public.giros for select using (vendedor = auth.uid() or is_admin());
drop policy if exists le_celular on public.celular_mes;       create policy le_celular on public.celular_mes for select using (is_admin());
drop policy if exists le_fotos on public.fotos;               create policy le_fotos on public.fotos for select using (vendedor = auth.uid() or is_admin());
drop policy if exists le_ocorrencias on public.ocorrencias;   create policy le_ocorrencias on public.ocorrencias for select using (is_admin());
drop policy if exists le_chaves on public.chaves_autorizadas;  create policy le_chaves on public.chaves_autorizadas for select using (is_admin());
drop policy if exists le_quiz on public.quiz_sessoes;         create policy le_quiz on public.quiz_sessoes for select using (is_admin());

revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
revoke all on all functions in schema public from public, anon;
grant execute on function public.cadastrar, public.iniciar_proposta, public.iniciar_bonus, public.responder_quiz, public.girar,
  public.registrar_foto, public.meu_painel, public.admin_status, public.admin_config, public.admin_questoes, public.admin_foto,
  public.admin_registro, public.is_admin, public.pode_enviar_foto to authenticated;

-- ---------- fotos do cartaz (Supabase Storage) ----------
do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('cartaz', 'cartaz', false) on conflict (id) do nothing;
    execute 'drop policy if exists cartaz_envia on storage.objects';
    execute $p$create policy cartaz_envia on storage.objects for insert to authenticated
      with check (bucket_id = 'cartaz' and (storage.foldername(name))[1] = auth.uid()::text and public.pode_enviar_foto(auth.uid()))$p$;
    execute 'drop policy if exists cartaz_le on storage.objects';
    execute $p$create policy cartaz_le on storage.objects for select to authenticated
      using (bucket_id = 'cartaz' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()))$p$;
  end if;
end $$;

-- ---------- configuração inicial ----------
insert into config(chave, valor) values
  ('temporada', '{"nome":"Parte 1","ini":"2027-01-02","fim":"2027-03-31"}'),
  ('pesos', '{"l500":35,"brinde":25,"l1000":20,"again":12,"l3000":7,"cine":3,"cel":1,"mt1":1,"mt2":1}'),
  ('limites', '{"cel":1,"mt1":2,"mt2":2,"cine":30}'),
  ('precos', '{"ponto":0.033,"brinde":80,"cine":35,"cel":15000,"mt1":8500,"mt2":17000,"volume":1000}')
on conflict (chave) do nothing;

-- ---------- fechamento das funções internas ----------
revoke execute on function public.registra(text, uuid, text, text), public.cfg(text), public.giros_semana(uuid),
  public.bonus_disponivel(uuid), public.sortear_questoes(), public.questoes_publicas(text[]), public.login_admin(),
  public.temporada(), public.hoje(), public.semana_ini(date), public.mes_semana(date), public.dia_local(timestamptz), public.cpf_ok(text)
  from authenticated, anon, public;
alter function public.hoje() set search_path = public;
alter function public.semana_ini(date) set search_path = public;
alter function public.mes_semana(date) set search_path = public;
alter function public.dia_local(timestamptz) set search_path = public;
alter function public.cpf_ok(text) set search_path = public;
alter default privileges in schema public revoke execute on functions from authenticated, anon, public;

-- ---------- recuperação de senha ----------
-- o próprio vendedor recupera a senha: chave P + CPF + 4 últimos dígitos do celular cadastrado
create or replace function public.recuperar_senha(p_chave text, p_cpf text, p_cel4 text, p_nova text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_chave text := upper(trim(coalesce(p_chave,''))); v_cpf text := regexp_replace(coalesce(p_cpf,''), '\D', '', 'g'); vd record;
begin
  if v_chave !~ '^P[0-9]{7}$' then return jsonb_build_object('erro','Chave P inválida: use P seguido de 7 números.'); end if;
  if coalesce(p_nova,'') !~ '^(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9]{8,}$' then
    return jsonb_build_object('erro','A nova senha precisa ter pelo menos 8 caracteres, com letras e números, sem símbolos.'); end if;
  if (select count(*) from ocorrencias where tipo = 'Recuperação de senha recusada' and proposta = v_chave and em > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('erro','Muitas tentativas. Aguarde 1 hora ou peça ajuda ao seu gestor do Canal Parceiro.'); end if;
  select * into vd from vendedores where chave_p = v_chave and cpf = v_cpf
    and right(regexp_replace(celular, '\D', '', 'g'), 4) = regexp_replace(coalesce(p_cel4,''), '\D', '', 'g');
  if not found then
    insert into ocorrencias(tipo, quem, proposta, detalhe) values ('Recuperação de senha recusada', v_chave, v_chave, 'Dados não conferem');
    return jsonb_build_object('erro','Os dados não conferem com o cadastro. Confira ou peça ajuda ao seu gestor do Canal Parceiro.');
  end if;
  update auth.users set encrypted_password = crypt(p_nova, gen_salt('bf')), updated_at = now() where id = vd.id;
  perform registra('Senha redefinida pelo vendedor', vd.id, null, 'Recuperação pelo app');
  return jsonb_build_object('ok', true);
end $$;

-- a administração gera uma senha provisória para o vendedor
create or replace function public.admin_senha_provisoria(p_vendedor uuid)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare s text := 'Roleta' || lpad((floor(random()*10000))::int::text, 4, '0');
begin
  if not is_admin() then return jsonb_build_object('erro','Acesso negado.'); end if;
  if not exists (select 1 from vendedores where id = p_vendedor) then return jsonb_build_object('erro','Vendedor não encontrado.'); end if;
  update auth.users set encrypted_password = crypt(s, gen_salt('bf')), updated_at = now() where id = p_vendedor;
  perform registra('Senha provisória gerada', p_vendedor, null, 'Gerada pela administração');
  return jsonb_build_object('senha', s);
end $$;

revoke all on function public.recuperar_senha(text,text,text,text), public.admin_senha_provisoria(uuid) from public;
grant execute on function public.recuperar_senha(text,text,text,text) to anon, authenticated;
grant execute on function public.admin_senha_provisoria(uuid) to authenticated;

-- ---------- abrir / fechar a campanha (só a administração) ----------
insert into public.config(chave, valor) values ('campanha', '{"aberta": false}') on conflict (chave) do nothing;
create or replace function public.campanha_aberta() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((cfg('campanha')->>'aberta')::boolean, false) $$;
create or replace function public.status_campanha() returns jsonb language sql stable security definer set search_path = public as
$$ select jsonb_build_object('aberta', campanha_aberta(), 'temporada', temporada(), 'hoje', hoje()) $$;
create or replace function public.admin_campanha(p_aberta boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return jsonb_build_object('erro','Acesso negado.'); end if;
  insert into config(chave, valor, atualizado_por) values ('campanha', jsonb_build_object('aberta', p_aberta), login_admin())
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now(), atualizado_por = excluded.atualizado_por;
  perform registra(case when p_aberta then 'Campanha ABERTA' else 'Campanha FECHADA' end, null, null, 'Pela administração');
  return jsonb_build_object('ok', true, 'aberta', p_aberta);
end $$;
create or replace function public.trava_campanha() returns jsonb language sql stable security definer set search_path = public as
$$ select case when campanha_aberta() then null
  else jsonb_build_object('erro', format('A %s ainda não começou. Fique de olho: a estreia é em %s!', temporada()->>'nome', to_char((temporada()->>'ini')::date,'DD/MM'))) end $$;
-- injeta a trava no início das funções de jogo
do $$
declare r record; def text;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('iniciar_proposta','iniciar_bonus','girar') loop
    def := pg_get_functiondef(r.oid);
    if position('trava_campanha()' in def) = 0 then
      execute regexp_replace(def, E'\nbegin\n', E'\nbegin\n  if not campanha_aberta() then return trava_campanha(); end if;\n');
    end if;
  end loop;
end $$;
revoke all on function public.campanha_aberta(), public.trava_campanha(), public.admin_campanha(boolean), public.status_campanha() from public, anon, authenticated;
grant execute on function public.status_campanha() to anon, authenticated;
grant execute on function public.admin_campanha(boolean) to authenticated;
-- ---------- modo vitrine: até a aprovação, o link mostra só o "Em breve" ----------
update public.config set valor = valor || '{"cadastro": false}'::jsonb where chave = 'campanha' and not (valor ? 'cadastro');
create or replace function public.cadastro_liberado() returns boolean language sql stable security definer set search_path = public as
$$ select campanha_aberta() or coalesce((cfg('campanha')->>'cadastro')::boolean, false) $$;
create or replace function public.status_campanha() returns jsonb language sql stable security definer set search_path = public as
$$ select jsonb_build_object('aberta', campanha_aberta(), 'cadastro', cadastro_liberado(), 'temporada', temporada(), 'hoje', hoje()) $$;
create or replace function public.admin_campanha(p_aberta boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return jsonb_build_object('erro','Acesso negado.'); end if;
  update config set valor = valor || jsonb_build_object('aberta', p_aberta), atualizado_em = now(), atualizado_por = login_admin() where chave = 'campanha';
  perform registra(case when p_aberta then 'Campanha ABERTA' else 'Campanha FECHADA' end, null, null, 'Pela administração');
  return jsonb_build_object('ok', true, 'aberta', p_aberta);
end $$;
create or replace function public.admin_cadastro(p_liberado boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return jsonb_build_object('erro','Acesso negado.'); end if;
  update config set valor = valor || jsonb_build_object('cadastro', p_liberado), atualizado_em = now(), atualizado_por = login_admin() where chave = 'campanha';
  perform registra(case when p_liberado then 'Cadastro antecipado LIBERADO' else 'Cadastro antecipado BLOQUEADO' end, null, null, 'Pela administração');
  return jsonb_build_object('ok', true, 'cadastro', p_liberado);
end $$;
-- trava do cadastro enquanto o link está só em vitrine
do $$
declare def text;
begin
  def := pg_get_functiondef('public.cadastrar(text,text,text,text,text,text)'::regprocedure);
  if position('cadastro_liberado()' in def) = 0 then
    execute regexp_replace(def, E'\nbegin\n', E'\nbegin\n  if not cadastro_liberado() then return jsonb_build_object(''erro'', ''O cadastro ainda não foi liberado. Aguarde a estreia!''); end if;\n');
  end if;
end $$;
revoke all on function public.cadastro_liberado(), public.admin_cadastro(boolean) from public, anon, authenticated;
grant execute on function public.admin_cadastro(boolean) to authenticated;
grant execute on function public.status_campanha() to anon, authenticated;
grant execute on function public.admin_campanha(boolean) to authenticated;
