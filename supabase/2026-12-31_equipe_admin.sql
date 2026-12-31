-- equipe de administradores: só o administrador principal inclui, bloqueia e gera código de acesso
alter table public.admins add column if not exists nome text, add column if not exists principal boolean not null default false, add column if not exists ativo boolean not null default true, add column if not exists criado_em timestamptz not null default now(), add column if not exists criado_por text;
update public.admins set principal = true where (select count(*) from public.admins) = 1;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admins a join auth.users u on u.id = a.user_id where a.user_id = auth.uid() and a.ativo and u.email = lower(a.login) || '@admin.roleta-canalparceiro.com.br') $$;
create or replace function public.is_principal() returns boolean language sql stable security definer set search_path = public as
$$ select public.is_admin() and exists (select 1 from public.admins where user_id = auth.uid() and principal) $$;

create or replace function public.admin_equipe() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then return jsonb_build_object('erro','Acesso negado.'); end if;
  if not is_principal() then return jsonb_build_object('principal', false); end if;
  return jsonb_build_object('principal', true, 'lista', (select jsonb_agg(jsonb_build_object('login', a.login, 'nome', coalesce(a.nome,''), 'principal', a.principal, 'ativo', a.ativo,
      'entrou', u.last_sign_in_at, 'pendente', exists (select 1 from admin_codigos c where c.login = a.login and c.usado_em is null) and u.last_sign_in_at is null) order by a.principal desc, a.nome, a.login)
    from admins a join auth.users u on u.id = a.user_id));
end $$;

create or replace function public.admin_equipe_incluir(p_login text, p_nome text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare l text := upper(trim(coalesce(p_login,''))); n text := left(trim(coalesce(p_nome,'')), 80); e text; u uuid := gen_random_uuid(); c text;
begin
  if not is_principal() then return jsonb_build_object('erro','Só o administrador principal pode incluir pessoas.'); end if;
  if l !~ '^F[0-9]{7}$' then return jsonb_build_object('erro','Login inválido: use F seguido de 7 números.'); end if;
  if length(n) < 3 then return jsonb_build_object('erro','Informe o nome da pessoa.'); end if;
  perform pg_advisory_xact_lock(hashtext('equipe'));
  if exists (select 1 from admins where login = l) then return jsonb_build_object('erro','Este login já está na equipe.'); end if;
  if (select count(*) from admins where ativo) >= 10 then return jsonb_build_object('erro','A equipe já tem 10 pessoas com acesso. Bloqueie alguém antes de incluir.'); end if;
  e := lower(l) || '@admin.roleta-canalparceiro.com.br';
  perform set_config('roleta.libera_admin', 'sim', true);
  -- nasce com uma senha aleatória que ninguém conhece: a pessoa cria a dela com o código de acesso
  insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', e, crypt(encode(gen_random_bytes(32),'hex'), gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{"email_verified":true}', now(), now(), '', '', '', '', '', '', '', '');
  insert into auth.identities(id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u, u::text, 'email', jsonb_build_object('sub', u::text, 'email', e, 'email_verified', true, 'phone_verified', false), now(), now(), now());
  perform set_config('roleta.libera_admin', '', true);
  insert into admins(user_id, login, nome, criado_por) values (u, l, n, login_admin());
  c := gera_codigo_admin(l, interval '7 days');
  perform registra('Administrador incluído', null, null, l || ' · ' || n);
  return jsonb_build_object('ok', true, 'codigo', c);
end $$;

create or replace function public.admin_equipe_codigo(p_login text) returns jsonb language plpgsql security definer set search_path = public as $$
declare a admins; c text;
begin
  if not is_principal() then return jsonb_build_object('erro','Só o administrador principal pode gerar este código.'); end if;
  select * into a from admins where login = upper(trim(p_login));
  if a.login is null or a.principal then return jsonb_build_object('erro','Pessoa não encontrada na equipe.'); end if;
  if not a.ativo then return jsonb_build_object('erro','Este acesso está bloqueado. Libere antes de gerar o código.'); end if;
  c := gera_codigo_admin(a.login, interval '7 days');
  perform registra('Código de acesso gerado', null, null, a.login || ' · ' || coalesce(a.nome,''));
  return jsonb_build_object('ok', true, 'codigo', c);
end $$;

create or replace function public.admin_equipe_acesso(p_login text, p_ativo boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare a admins;
begin
  if not is_principal() then return jsonb_build_object('erro','Só o administrador principal pode mudar acessos.'); end if;
  perform pg_advisory_xact_lock(hashtext('equipe'));
  select * into a from admins where login = upper(trim(p_login)) for update;
  if a.login is null then return jsonb_build_object('erro','Pessoa não encontrada na equipe.'); end if;
  if a.principal then return jsonb_build_object('erro','O administrador principal não pode ser bloqueado.'); end if;
  if p_ativo is null or a.ativo = p_ativo then return jsonb_build_object('ok', true); end if;
  if p_ativo and (select count(*) from admins where ativo) >= 10 then return jsonb_build_object('erro','A equipe já tem 10 pessoas com acesso.'); end if;
  update admins set ativo = p_ativo where login = a.login;
  if not p_ativo then delete from auth.sessions where user_id = a.user_id; delete from admin_codigos where login = a.login and usado_em is null; end if;
  perform registra(case when p_ativo then 'Acesso de administrador liberado' else 'Acesso de administrador bloqueado' end, null, null, a.login || ' · ' || coalesce(a.nome,''));
  return jsonb_build_object('ok', true);
end $$;

-- quem está bloqueado não recupera senha
do $m$ declare d text := pg_get_functiondef('public.admin_recuperar(text,text,text)'::regprocedure); x text := 'select * into k from admin_codigos where login = l and usado_em is null';
begin
  if position(x in d) = 0 then raise exception 'admin_recuperar'; end if;
  if position('and ativo)' in d) = 0 then execute replace(d, x, x || ' and exists (select 1 from admins where login = l and ativo)'); end if;
end $m$;

revoke all on function public.is_principal(), public.admin_equipe(), public.admin_equipe_incluir(text,text), public.admin_equipe_codigo(text), public.admin_equipe_acesso(text,boolean) from public, anon, authenticated;
grant execute on function public.admin_equipe(), public.admin_equipe_incluir(text,text), public.admin_equipe_codigo(text), public.admin_equipe_acesso(text,boolean) to authenticated;
