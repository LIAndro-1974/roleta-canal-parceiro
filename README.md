# Roleta do Canal Parceiro · BB Consórcios

App da campanha **Parceiros: O Filme**, de 04/01 a 31/12/2027, em quatro filmes.
O vendedor entra com a chave P, informa a proposta vendida na semana, responde a um quiz de 3 perguntas e gira a roleta.
A administração (login F) valida propostas, acompanha o relatório, as fotos do cartaz e o controle do estoque de prêmios.

## Como funciona

| Parte | Onde fica | O que faz |
| --- | --- | --- |
| Telas (`index.html`, `app.js`, `config.js`) | GitHub Pages | Mostra as telas e chama o banco. Não guarda nada. |
| Banco e regras (`supabase/schema.sql` e migrações `filme_2027_*`, guardadas no Supabase) | Supabase (região São Paulo) | Login, cadastros, propostas, quiz, **sorteio no servidor**, limites, cartaz e registro de todas as operações. |
| Fotos do cartaz | Supabase Storage, pasta privada `cartaz` | Só o próprio vendedor e a administração acessam. |
| Backup diário (`.github/workflows/backup-diario.yml`) | GitHub Actions | Todo dia às 03:00, exporta o banco inteiro, criptografa e guarda por 90 dias. |

Toda regra que vale prêmio roda no banco, não no celular do vendedor:

- uma proposta só gira uma vez;
- só valem vendas da semana, com declaração do vendedor;
- até 2 giros por semana;
- quiz com 2 acertos em 3;
- funcionamento das 8h às 22h, no horário de Brasília;
- lotes diários de prêmios: quando o lote acaba, a roleta trava, e a sobra passa ao dia seguinte;
- sorteio entre os prêmios em estoque, com o estoque e o bilhete sorteado gravados em cada giro;
- bloqueio de quem usa proposta irregular e conferência com o relatório do NewCon;
- habilitação para a foto do cartaz.

O giro gravado não pode ser apagado nem alterado (só o status muda), e o registro de ocorrências só aceita novas linhas.

As tabelas têm Row Level Security: o vendedor não lê nenhuma tabela, só recebe os próprios dados pelas funções, e ninguém grava direto nas tabelas.

## Antes de começar

1. **Contas corporativas.** Crie o repositório na organização GitHub da BB Consórcios e o projeto Supabase numa organização da empresa, nunca em conta pessoal. O app guarda CPF, contato e foto de vendedores dos parceiros.
2. **Aval da Segurança da Informação e do DPO (LGPD)** para usar GitHub e Supabase com esses dados.
3. **Regulamento aprovado** pelo Jurídico, Compliance e Fiscal.

## Passo a passo

### 1. Supabase (cerca de 20 minutos)

1. Crie o projeto na região **South America (São Paulo)** e escolha o plano **Pro** (backup diário automático de 7 dias, além do backup do GitHub).
2. No **SQL Editor**, rode nesta ordem: `supabase/schema.sql`, `supabase/questoes.sql` (as 21 questões já validadas) e as migrações `filme_2027_1` a `filme_2027_3` (no Supabase, em **Database → Migrations**; também vão dentro do backup).
3. Em **Authentication → Sign In / Providers**:
   - deixe só **Email** ligado;
   - desligue **Confirm email** (o login usa a chave P, e ninguém recebe e-mail);
   - em senha, exija mínimo de 8 caracteres com letras e números.
4. Crie o administrador:
   - em **Authentication → Users → Add user**, cadastre o e-mail `f6250426@admin.roleta-canalparceiro.com.br` com a sua senha;
   - depois rode `supabase/admin.sql`. Para outro login F, troque nos dois lugares.
5. No painel de administração, em **Chaves P habilitadas**, cole a lista dos vendedores. Com a lista preenchida, só essas chaves conseguem se cadastrar. Vazia, qualquer chave P se cadastra.
6. Em **Project Settings → API**, copie a **Project URL** e a **anon public key** e cole em `config.js`.

### 2. GitHub e link público (cerca de 10 minutos)

1. Crie o repositório `roleta-canal-parceiro` na organização da empresa e envie todos os arquivos desta pasta, inclusive `.github/`.
2. Em **Settings → Pages**, publique a branch `main`, pasta `/ (root)`.
3. O link fica `https://<organizacao>.github.io/roleta-canal-parceiro/`. **Esse é o link para o Material de Apoio do Portal Parceiro.**

Se o repositório for privado, o GitHub Pages exige plano Team ou Enterprise. Também é possível deixar o repositório público: o código não tem nenhum segredo. A chave do `config.js` é pública por natureza, e os dados ficam protegidos pelas regras do banco.

### 3. Backup diário

1. Em **Settings → Secrets and variables → Actions**, crie dois segredos:
   - `SUPABASE_DB_URL`: a connection string do **Session pooler** (Supabase → Project Settings → Database), já com a senha do banco;
   - `BACKUP_SENHA`: uma senha forte, guardada no cofre de senhas da equipe.
2. Em **Actions → Backup diário do banco → Run workflow**, rode uma vez para testar.
3. Cada execução gera o arquivo `roleta-backup-AAAA-MM-DD_HHMM.sql.gz.gpg`, que fica disponível por 90 dias na própria execução.
4. Para abrir um backup: `gpg -d roleta-backup-....sql.gz.gpg | gunzip > backup.sql`.
5. Para restaurar num banco novo: `psql "<connection string>" -f backup.sql`.

O painel de administração também tem o botão **Baixar backup completo**, que gera um JSON na hora.

### 4. Antes da estreia (04/01)

1. Teste com 2 ou 3 vendedores e com o seu login F.
2. Rode `supabase/reset.sql` para zerar os testes. Ele mantém as questões, os prêmios, os lotes e o administrador, e se recusa a rodar depois da estreia.
3. No painel, confira o calendário de prêmios e abra a campanha. Os giros começam sozinhos em 04/01, às 8h.
4. Publique o link no novo Portal Parceiro, junto com o regulamento.

## Pontos de atenção

- **Quem é o vendedor:** o cadastro confia na chave P informada. Para evitar que alguém use a chave de outra pessoa, use a lista de chaves habilitadas e confira na validação do prêmio se o vendedor da proposta no NewCon é o mesmo do giro.
- **Validação do prêmio:** antes de marcar "Validada – a entregar", confira na base o número da proposta, o vendedor, a data da venda e a 1ª parcela paga. O cartão **Conferência com o NewCon** faz isso a partir do relatório em CSV.
- **Fotos do cartaz:** o backup diário não copia os arquivos de foto. Ao fim da parte, baixe as fotos aprovadas em **Storage → cartaz**.
- **Senha esquecida (vendedor):** no app, "Esqueci minha senha" pede chave P, CPF e os 4 últimos dígitos do celular cadastrado. Após 5 tentativas erradas em 1 hora, a chave é bloqueada por 1 hora. Quem não conseguir pede ao gestor: em Administração → Constância do mês → "Senha provisória".
- **Senha esquecida (administrador):** no Supabase, abra o SQL Editor do projeto e rode `update auth.users set encrypted_password = extensions.crypt('NovaSenha123', extensions.gen_salt('bf')) where email = 'f6250426@admin.roleta-canalparceiro.com.br';`, trocando `NovaSenha123` pela senha nova.
- **Aparelho compartilhado:** a sessão fica só na aba do navegador. Ao fechar, o próximo acesso começa do zero. Há também o botão **Sair**.
