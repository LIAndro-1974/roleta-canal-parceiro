-- autorização opcional do vendedor para divulgar nome, parceiro e prêmio
alter table public.vendedores add column if not exists divulga boolean not null default false, add column if not exists divulga_em timestamptz;
do $m$
declare d text; x text[][] := array[
  ['p_regulamento text)', 'p_regulamento text, p_divulga boolean DEFAULT false)'],
  ['update vendedores set apelido', 'update vendedores set divulga = coalesce(p_divulga,false), divulga_em = case when ja.divulga = coalesce(p_divulga,false) then divulga_em else now() end, apelido'],
  ['    insert into aceites(vendedor, versao) values (v, reg.versao) on conflict do nothing;', '    if ja.divulga <> coalesce(p_divulga,false) then perform registra(''Autorização de divulgação'', v, null, case when p_divulga then ''Autorizou divulgar nome, parceiro e prêmio'' else ''Retirou a autorização'' end); end if;' || chr(10) || '    insert into aceites(vendedor, versao) values (v, reg.versao) on conflict do nothing;'],
  ['parceiro, aceite_em)', 'parceiro, aceite_em, divulga, divulga_em)'],
  ['trim(p_parceiro), now());', 'trim(p_parceiro), now(), coalesce(p_divulga,false), now());'],
  ['else ''CPF'' end);', 'else ''CPF'' end || case when p_divulga then '' · autoriza divulgar o nome'' else '' · não autoriza divulgar o nome'' end);']];
begin
  d := pg_get_functiondef('public.cadastrar(text,text,text,text,text,text,text)'::regprocedure);
  for i in 1..array_length(x,1) loop
    if (length(d) - length(replace(d, x[i][1], ''))) <> length(x[i][1]) then raise exception 'trecho % não é único', i; end if;
    d := replace(d, x[i][1], x[i][2]);
  end loop;
  drop function public.cadastrar(text,text,text,text,text,text,text);
  execute d;
  revoke all on function public.cadastrar(text,text,text,text,text,text,text,boolean) from public, anon;
  grant execute on function public.cadastrar(text,text,text,text,text,text,text,boolean) to authenticated, service_role;
  d := pg_get_functiondef('public.admin_relatorio(date,date)'::regprocedure);
  if position('v.parceiro, g.premio_id' in d) = 0 then raise exception 'relatorio'; end if;
  execute replace(d, 'v.parceiro, g.premio_id', 'v.parceiro, v.divulga, g.premio_id');
end $m$;
