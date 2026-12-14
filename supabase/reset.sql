-- Zera TODOS os registros da campanha (use antes da estreia, depois dos testes).
-- Mantém: questões, configurações (chances e temporada), administradores e chaves autorizadas.
truncate public.giros, public.quiz_sessoes, public.propostas, public.celular_mes, public.fotos, public.ocorrencias, public.vendedores restart identity cascade;
delete from auth.users where email like '%@vendedor.%';
-- As fotos do bucket "cartaz" são apagadas em Storage → cartaz → selecionar tudo → Delete.
