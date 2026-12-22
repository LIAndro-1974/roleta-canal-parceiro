-- 22/12/2026 · Parceiros: O Filme: ingresso de cinema, motos elétricas e limites mensais ajustáveis.
-- Para bancos criados antes desta data. Rode uma vez. Não apaga nenhum registro.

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

create or replace function public.admin_config(p_chave text, p_valor jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return jsonb_build_object('erro','Acesso negado.'); end if;
  if p_chave not in ('pesos','limites','temporada','precos') then return jsonb_build_object('erro','Configuração desconhecida.'); end if;
  insert into config(chave, valor, atualizado_por) values (p_chave, p_valor, login_admin())
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now(), atualizado_por = excluded.atualizado_por;
  perform registra(case p_chave when 'pesos' then 'Chances alteradas' when 'limites' then 'Limites mensais alterados' when 'precos' then 'Preços do simulador' else 'Parte alterada' end, null, null, p_valor::text);
  return jsonb_build_object('ok', true);
end $$;

-- textos de "temporada" para "parte", sem mudar regra
do $m$
declare r record; def text; novo text;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('iniciar_proposta','registrar_foto','temporada') loop
    def := pg_get_functiondef(r.oid);
    novo := replace(replace(replace(def, 'dentro do período da temporada.', 'dentro do período da parte.'), 'para o cartaz desta temporada.', 'para o cartaz desta parte.'), 'Temporada 1 · A Largada', 'Parte 1');
    if novo <> def then execute novo; end if;
  end loop;
end $m$;

insert into public.config(chave, valor) values ('limites', '{"cel":1,"mt1":2,"mt2":2,"cine":30}') on conflict (chave) do nothing;
update public.config set valor = '{"cine":3,"mt1":1,"mt2":1}'::jsonb || valor, atualizado_em = now() where chave = 'pesos';
update public.config set valor = '{"cine":35,"mt1":8500,"mt2":17000}'::jsonb || valor || case when (valor->>'ponto')::numeric = 0.33 then '{"ponto":0.033}'::jsonb else '{}'::jsonb end, atualizado_em = now() where chave = 'precos';
update public.config set valor = valor || '{"nome":"Parte 1"}'::jsonb, atualizado_em = now() where chave = 'temporada' and valor->>'nome' = 'Temporada 1 · A Largada';
