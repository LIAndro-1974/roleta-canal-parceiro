-- Zera os registros de TESTE, antes da estreia. Depois de 04/01/2027 este arquivo se recusa a rodar.
-- Mantém: questões, prêmios, lotes, configurações, administradores e chaves habilitadas.
begin;
do $$ begin
  if now() >= '2027-01-04 08:00-03' then raise exception 'A campanha já começou: os registros não podem ser zerados.'; end if;
end $$;
alter table public.giros disable trigger user;
alter table public.ocorrencias disable trigger user;
truncate public.giros, public.quiz_sessoes, public.propostas, public.newcon, public.celular_mes, public.fotos, public.ocorrencias, public.vendedores restart identity cascade;
alter table public.giros enable trigger user;
alter table public.ocorrencias enable trigger user;
delete from auth.users where email like '%@vendedor.%';
commit;
-- As fotos do bucket "cartaz" são apagadas em Storage → cartaz → selecionar tudo → Delete.
