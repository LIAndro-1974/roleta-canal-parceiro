-- Cria o administrador depois de cadastrar o usuário em Authentication → Users → Add user:
--   e-mail: f6250426@admin.roleta-canalparceiro.com.br   (login F em minúsculas + "@admin." + EMAIL_DOMINIO do config.js)
--   senha:  letras e números, mínimo 8
-- Depois rode (troque o login se for outro):
insert into public.admins(user_id, login)
select id, 'F6250426' from auth.users where email = 'f6250426@admin.roleta-canalparceiro.com.br'
on conflict (user_id) do nothing;
