# finControl

API de estudo para cadastrar categorias e registrar movimentações financeiras com Fastify, TypeScript e PostgreSQL.

## Executar localmente

Use Node.js 22.18 ou superior. Na raiz do projeto, execute `npm ci` para instalar as dependências.

Se ainda não tiver um `.env`, copie [.env.example](.env.example) para `.env` na raiz. Preencha a senha e ajuste os dados para o seu PostgreSQL. As variáveis já definidas no ambiente têm prioridade sobre o arquivo. Mantenha as credenciais apenas no ambiente ou no arquivo local ignorado pelo Git.

| Variável | Regra | Padrão se ausente |
| --- | --- | --- |
| `NODE_ENV` | `development`, `test` ou `production` | `development` |
| `PORT` | Porta HTTP inteira de 1 a 65535 | `3333` |
| `DB_HOST`, `DB_USER`, `DB_NAME` | Textos obrigatórios, com espaços nas pontas removidos | Sem padrão |
| `DB_PORT` | Porta do PostgreSQL inteira de 1 a 65535 | Sem padrão |
| `DB_PASSWORD` | Senha obrigatória, com pelo menos um caractere diferente de espaço. Os espaços são preservados. | Sem padrão |
| `JWT_SECRET` | Chave de assinatura da API. Use 32 bytes aleatórios em 64 caracteres hexadecimais. | Sem padrão |

Para configurar a assinatura local, gere uma chave com o comando abaixo e copie o resultado para `JWT_SECRET` no seu `.env`. Use uma chave própria por ambiente. Os testes geram chaves temporárias.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

O [schema de ambiente](backend/src/config/envSchema.ts) verifica as variáveis antes de criar o pool ou abrir a porta HTTP. Se uma variável estiver inválida, a inicialização para e informa o nome do campo. Por exemplo, `PORT=` é inválido. Remova a linha para usar a porta padrão.

A validação verifica o formato dos dados. Para confirmar a conexão, execute `npm run test:db`. Antes de usar as rotas, siga as instruções de [preparação do banco](#preparação-do-banco-com-prisma) para o seu caso.

| Comando | Resultado |
| --- | --- |
| `npm run test:db` | Executa `SELECT NOW()` com o Prisma e encerra o cliente e o pool. |
| `npm run dev` | Inicia a API na porta configurada (por padrão, `http://localhost:3333`) e reinicia ao salvar arquivos TypeScript. |
| `npm run typecheck` | Verifica os tipos. |
| `npm test` | Verifica a configuração e as rotas com dados fictícios, sem precisar de `.env`, PostgreSQL ou servidor ativo. |
| `npm run build` | Compila o projeto. Use `npm start` para executar a versão compilada. |
| `npm run prisma:validate` | Verifica o modelo do Prisma. |
| `npm run prisma:generate` | Gera o cliente TypeScript após mudanças no modelo. |
| `npm run prisma:status` | Consulta o histórico de migrations do banco configurado. |

## Preparação do banco com Prisma

O [serviço de categorias](backend/src/services/categoriasService.ts) usa `prisma.categoria.findMany()` em `GET /categorias` e `prisma.categoria.create()` em `POST /categorias`. O controller valida e remove os espaços nas pontas do nome antes da gravação. Cada categoria continua tendo os campos `id` e `nome`.

O [serviço de movimentações](backend/src/services/movimentacoesService.ts) usa `findMany`, `create`, `update` e `delete` do Prisma. Na criação e na edição, uma transação verifica o titular e o estado da categoria. Uma consulta parametrizada com `FOR SHARE` mantém esse estado estável até a gravação. O [cliente Prisma](backend/src/dataBase/prisma.ts) usa o pool de conexões do `pg`. Ao executar `app.close()`, o Fastify desconecta o Prisma e depois encerra o pool.

O [modelo do Prisma](prisma/schema.prisma) representa as tabelas atuais. Por exemplo, `Movimentacao.categoriaId` lê a coluna `movimentacoes.categoria_id`. O corpo de `POST /movimentacoes` continua usando `categoria_id`.

O `npm ci` gera o cliente em `backend/src/generated/prisma/`. Essa pasta é ignorada pelo Git. A [configuração do Prisma](prisma.config.ts) usa as mesmas variáveis `DB_*` da API. Confira o destino antes de executar qualquer comando de banco. Instalar as dependências e iniciar a API não aplicam migrations.

### Modelo de usuários

A [migration de usuários](prisma/migrations/20261226195000_criar_usuarios/migration.sql) cria a tabela usada no cadastro, no login e na consulta do perfil.

| Campo no Prisma | Coluna | Regra |
| --- | --- | --- |
| `id` | `id` | Inteiro gerado pelo PostgreSQL. |
| `nome` | `nome` | Texto obrigatório de até 100 caracteres. |
| `email` | `email` | Texto obrigatório de até 254 caracteres. O índice rejeita valores iguais. |
| `senhaHash` | `senha_hash` | Texto obrigatório reservado ao hash da senha. |
| `criadoEm` | `criado_em` | O banco preenche a data de criação por padrão. |
| `atualizadoEm` | `atualizado_em` | O Prisma preenche na criação e nas atualizações. |

O cadastro normaliza o e-mail antes da inserção. O serviço calcula o hash com o scrypt assíncrono do Node.js e gera um sal aleatório de 16 bytes para cada conta. O campo `senha_hash` guarda o algoritmo, seus parâmetros, o sal e o resultado. Os parâmetros usados são N = 32768, r = 8 e p = 3. [Referência de armazenamento de senhas da OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt)

### Propriedade de categorias e movimentações

A [migration de propriedade](prisma/migrations/20261227000000_propriedade_financeira/migration.sql) acrescenta `usuario_id` opcional às duas tabelas. Cada registro existente começa com o dono pendente (`NULL`). Os IDs, datas, valores e vínculos com categorias são preservados. Quando uma movimentação recebe um dono, o banco exige que a categoria pertença à mesma conta. A chave estrangeira original de `categoria_id` também protege lançamentos pendentes.

Para ensaiar a atribuição em uma cópia restaurada:

1. Antes da migration, registre as quantidades de categorias e movimentações e os totais por tipo. Confira os vínculos e guarde uma lista dos IDs cuja origem foi confirmada.
2. Após a migration, em uma transação, atribua primeiro a categoria ao usuário confirmado e depois atualize as movimentações identificadas. Se uma categoria antiga reunia lançamentos de várias pessoas, crie categorias separadas para esses donos e atualize `categoria_id` e `usuario_id` juntos em cada lançamento confirmado. Mantenha pendente toda origem incerta.
3. Compare os totais e as quantidades antes de confirmar a transação. A quantidade de movimentações deve coincidir. Documente as categorias criadas em uma separação e confira os IDs ainda pendentes com as consultas abaixo.

```sql
SELECT COUNT(*) FROM categorias;
SELECT tipo, COUNT(*), SUM(valor) FROM movimentacoes GROUP BY tipo ORDER BY tipo;
SELECT id FROM categorias WHERE usuario_id IS NULL ORDER BY id;
SELECT id, categoria_id FROM movimentacoes WHERE usuario_id IS NULL ORDER BY id;
```

As sete rotas financeiras exigem o JWT de uma conta existente. O proprietário vem do token. A API ignora `usuario_id` e `usuarioId` enviados no corpo e grava o ID autenticado nas criações. Cada conta lista apenas suas categorias e movimentações. O PUT e o DELETE usam o ID da URL e o proprietário na mesma operação de banco. Registros com atribuição pendente ficam fora das consultas e alterações da API.

### Banco existente com categorias e movimentações

Antes de alterar um banco com dados, faça um backup fora do repositório e ensaie a restauração em outra base. Confira os registros, os totais por tipo, as sequências de IDs e os vínculos entre as tabelas na cópia.

Consulte `npm run prisma:status`. Se `0_init` já estiver registrada, siga para [aplicação das migrations pendentes](#aplicação-das-migrations-pendentes).

Para uma base antiga sem histórico, compare a estrutura com o modelo da versão que continha apenas `0_init`. Execute a comparação em uma cópia do projeto no commit `c5fb933` (PR #9), com o destino conferido. O modelo atual já inclui `usuarios`. O código de saída 0 indica equivalência, 2 indica diferenças e 1 indica erro.

```bash
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
```

Confira também a [migration inicial](prisma/migrations/0_init/migration.sql), incluindo a geração dos IDs. Se houver diferenças, pare e investigue. Nunca use `prisma migrate reset` para corrigir uma base com dados úteis.

Somente se a estrutura corresponder a `0_init` e o banco ainda estiver sem histórico do Prisma, registre a versão inicial como aplicada. Esse procedimento, chamado *baseline*, grava o histórico em `_prisma_migrations` sem executar os comandos de criação das tabelas. Ensaie na cópia antes de repetir no banco original.

```bash
npx prisma migrate resolve --applied 0_init
npm run prisma:status
```

Confira novamente os dados. Volte à versão atual do projeto antes de aplicar as migrations seguintes.

### Aplicação das migrations pendentes

Confira as variáveis `DB_*` e revise o SQL pendente. Em um banco vazio, o Prisma cria as três tabelas do projeto. A partir de `0_init`, as migrations seguintes criam a tabela de usuários e acrescentam a propriedade às tabelas financeiras. Ensaie primeiro na cópia restaurada quando houver dados existentes.

```bash
npx prisma migrate deploy
npm run prisma:status
npm run prisma:generate
```

## PostgreSQL descartável para testes

O [Compose de testes](compose.test.yaml) inicia somente um PostgreSQL 18, no projeto Docker `fincontrol-test`. O banco e o usuário se chamam `fincontrol_test`. A porta local `127.0.0.1:5433` encaminha as conexões para a porta 5432 do container.

1. Inicie o Docker Desktop com containers Linux e confira se a porta 5433 está livre.
2. Na primeira execução, copie [.env.test.example](.env.test.example) para `.env.test` na raiz, se o arquivo ainda não existir. Preencha `TEST_DB_PASSWORD` com uma senha exclusiva de teste. Use letras e números para evitar diferenças de interpretação entre Node e Compose. O Git ignora esse arquivo.
3. Na raiz, execute os comandos abaixo. O primeiro inicia o container, aguarda o PostgreSQL e aplica as migrations pendentes. O segundo repete a verificação sem alterar o banco.

```bash
npm run db:test:up
npm run db:test:check
```

O [SQL de inicialização](docker/postgres/init.sql) verifica o nome do banco e o usuário, depois marca a base como descartável. Nunca aplique esse script no banco de desenvolvimento.

Antes de executar `prisma migrate deploy`, o [script de preparação](backend/test/integration/verificarBanco.ts) confirma o endereço, a porta, o usuário, o banco e o marcador de testes. A CLI local usa o mesmo destino de testes e a senha de `.env.test`. O Prisma aplica as migrations de [prisma/migrations](prisma/migrations) e registra cada uma em `_prisma_migrations`. Ao final, o script verifica as tabelas e executa `prisma migrate status`.

Se o container já estiver ativo e você adicionar uma migration, execute `npm run db:test:migrate`. Repetir o comando com o histórico em dia preserva os registros. Para testar o container, use os comandos `db:test:*`. Executar a CLI do Prisma diretamente na raiz pode apontar para o banco de desenvolvimento.

**Os dados desaparecem quando o container para.** O Compose usa armazenamento temporário em memória (`tmpfs`). O comando abaixo encerra e remove o ambiente.

```bash
npm run db:test:down
```

Para começar com tabelas vazias, execute `db:test:down` antes de `db:test:up`. Usar apenas `up` com o container ativo pode manter os registros da sessão atual. Recrie o container também após editar o SQL de inicialização ou trocar a senha.

### Qual comando usar?

- `npm test` simula os métodos do Prisma para usuários, categorias e movimentações, sem precisar de Docker.
- `npm run test:db` testa a conexão configurada para a aplicação no ambiente normal.
- `npm run db:test:check` confirma o [destino de testes](backend/test/integration/setup.ts), as tabelas e o histórico. Se houver migrations pendentes, execute `npm run db:test:migrate` e verifique novamente.
- `npm run test:integration` executa as rotas com Fastify e consultas reais no PostgreSQL descartável.

Os comandos do Compose não alteram o destino do `npm run dev`. A verificação de infraestrutura não executa o CRUD das rotas.

### Testes de integração

Com o Docker Desktop ativo e o arquivo `.env.test` configurado, execute os três comandos abaixo na raiz do projeto.

```bash
npm run db:test:up
npm run test:integration
npm run db:test:down
```

O Fastify recebe as requisições por `app.inject()`, sem precisar de `npm run dev`. Os [testes de categorias](backend/test/integration/categorias.test.ts) conferem os limites do nome e verificam se a listagem inclui tanto uma categoria inserida por SQL quanto as criadas pela API. A suíte também cobre as listagens vazias, o CRUD de movimentações, as categorias inexistentes, os centavos, a data de 29 de fevereiro e a chave estrangeira.

O [teste das migrations](backend/test/integration/migrations.test.ts) confere o histórico e ensaia a migration de propriedade sobre a estrutura anterior com lançamentos fictícios. Os [testes de propriedade](backend/test/integration/propriedade.test.ts) exercitam os vínculos no PostgreSQL e as respostas HTTP. O [teste do Prisma](backend/test/integration/prisma.test.ts) confere a relação entre categoria e despesa, os centavos e o dia da despesa.

O [teste de isolamento](backend/test/integration/isolamento.test.ts) cadastra Ana e Bruno e obtém os tokens pelo login. Ele confere as duas listagens, os erros 404 e o estado dos lançamentos após as tentativas de acesso a dados alheios e pendentes.

Os [testes de usuários](backend/test/integration/usuarios.test.ts) conferem as datas automáticas e a unicidade do e-mail no banco. Também exercitam o cadastro por HTTP, verificam o hash persistido e enviam duas requisições simultâneas com o mesmo e-mail.

Os arquivos rodam em série. Reserve o container para uma execução da suíte por vez, sem outros processos gravando nele. O [código de apoio](backend/test/integration/helpers.ts) verifica o destino e exige tabelas vazias antes de cada cenário. Ao terminar, mesmo se uma asserção falhar, ele confirma o destino novamente e limpa `movimentacoes`, `categorias` e `usuarios`. Os IDs podem continuar crescendo entre os testes.

Se a suíte encontrar registros antes de um cenário, ela o interrompe sem limpar esses registros. Confira o conteúdo antes de executar `db:test:down`, pois encerrar o container descarta tudo. Para repetir os testes na mesma base, rode `npm run test:integration` novamente antes de encerrar o container.

## Exemplo de uso

Envie os pedidos abaixo para `http://localhost:3333` em um banco de desenvolvimento. Use os IDs devolvidos na criação no lugar dos exemplos `2` e `10`. O DELETE remove o lançamento do banco configurado.

### Cadastrar um usuário

Envie os três campos em JSON para `POST /usuarios`. O nome aceita de 1 a 100 caracteres após remover espaços nas pontas. O e-mail deve ser válido e ter até 254 caracteres após remover espaços nas pontas e converter para minúsculas. A senha aceita de 15 a 128 caracteres, incluindo espaços, e precisa conter ao menos um caractere diferente de espaço. Os espaços da senha são preservados.

```json
{
  "nome": " Ana ",
  "email": " ANA@example.test ",
  "senha": "Frase fictícia para o exemplo"
}
```

O cadastro responde com HTTP 201 e os campos públicos da conta.

```json
{ "id": 1, "nome": "Ana", "email": "ana@example.test" }
```

Dados inválidos retornam HTTP 400 com detalhes por campo. Um segundo cadastro com `ana@example.test` retorna HTTP 409 com a mensagem `E-mail já cadastrado`.

### Entrar e consultar o próprio perfil

Após cadastrar Ana pelo exemplo acima, envie `POST /login` com o mesmo e-mail e a senha exata, incluindo eventuais espaços. A API normaliza o e-mail como no cadastro.

```json
{ "email": "ana@example.test", "senha": "Frase fictícia para o exemplo" }
```

O login responde com HTTP 200 e um objeto `{ "token": "<JWT>" }`. O token assinado com HS256 identifica a conta pelo campo `sub` e expira em uma hora. Dados inválidos geram HTTP 400 por campo. E-mail desconhecido e senha incorreta recebem a mesma resposta HTTP 401 com a mensagem `E-mail ou senha inválidos`.

Envie o token recebido no cabeçalho da consulta.

```http
GET /usuarios/me
Authorization: Bearer <JWT>
```

Com um token válido, a API consulta o usuário identificado e responde com HTTP 200 e seus campos públicos, por exemplo `{ "id": 1, "nome": "Ana", "email": "ana@example.test" }`. Token ausente, inválido ou expirado, ou uma conta que já foi removida, resulta em HTTP 401. Use o mesmo cabeçalho nas sete rotas de categorias e movimentações.

### Criar e listar categorias

```http
POST /categorias
Authorization: Bearer <JWT>
Content-Type: application/json

{"nome":"  Alimentação  "}
```

A API remove espaços nas pontas e responde com 201.

```json
{"id":2,"nome":"Alimentação"}
```

`GET /categorias` retorna 200 com uma lista como `[{"id":2,"nome":"Alimentação"}]`. A lista contém apenas as categorias ativas do titular e retorna `[]` quando todas estiverem arquivadas ou quando nenhuma tiver sido criada.

### Arquivar uma categoria

Para retirar a categoria 2 da lista de opções, envie a requisição abaixo, sem corpo.

```http
PATCH /categorias/2/arquivar
Authorization: Bearer <JWT>
```

A rota retorna **204**, inclusive quando a categoria já foi arquivada. Um ID inválido retorna 400. Categoria inexistente, alheia ou sem dono retorna 404. A migration inicia as categorias existentes como ativas.

Se Ana arquivar “Mercado”, as compras anteriores continuam em `GET /movimentacoes` com os mesmos valores, datas e `categoria_id`. Ela pode corrigir uma compra mantendo “Mercado” ou transferi-la para uma categoria ativa. Criar uma compra em “Mercado”, ou transferir outro lançamento para ela, retorna **409** com a mensagem `Categoria arquivada`.

### Registrar uma despesa

```http
POST /movimentacoes
Authorization: Bearer <JWT>
Content-Type: application/json

{
  "nome": "Mercado",
  "tipo": "despesa",
  "valor": 35,
  "data": "2026-11-05",
  "categoria_id": 2
}
```

Com a categoria ativa e cadastrada pela mesma conta, a resposta é 201 com o registro criado. Uma categoria de outra pessoa ou sem dono resulta em 404 no POST e no PUT.

```json
{
  "id": 10,
  "nome": "Mercado",
  "tipo": "despesa",
  "valor": "35.00",
  "data": "2026-11-05T03:00:00.000Z",
  "categoria_id": 2
}
```

O exemplo usa os valores simulados nos testes. Na entrada, envie `valor` como número e `data` como texto no formato `AAAA-MM-DD`. Na resposta, o serviço formata `valor` como texto com duas casas decimais, como `"35.00"`. A data representa a meia-noite do dia informado no fuso do servidor e aparece em UTC no JSON.

### Consultar o extrato

`GET /movimentacoes` retorna 200 com um array dos lançamentos do titular do JWT. A ordenação começa pela data mais recente e usa o maior ID primeiro nos empates. O extrato inclui o histórico das categorias arquivadas.

```http
GET /movimentacoes?inicio=2026-11-01&fim=2026-11-30&categoria_id=2&tipo=despesa&pagina=2&limite=10
Authorization: Bearer <JWT>
```

O exemplo retorna até dez despesas da categoria 2 em novembro, começando pela 11ª despesa que satisfaz os filtros.

| Parâmetro opcional | Regra |
| --- | --- |
| `inicio`, `fim` | Datas válidas no formato `AAAA-MM-DD`, com ano a partir de 0001. Os dois dias entram no período. É possível informar apenas um dos extremos. |
| `categoria_id` | ID inteiro positivo de 32 bits. Uma categoria alheia ou inexistente resulta em lista vazia. |
| `tipo` | `receita` ou `despesa`. |
| `pagina` | Inteiro positivo de 32 bits, a partir de 1. Quando só o limite é informado, a consulta usa a primeira página. |
| `limite` | De 1 a 100 itens por página. Quando só a página é informada, o limite é 20. |

Sem `pagina` e `limite`, o extrato devolve todos os registros que satisfazem os filtros. Uma página além do fim ou um filtro sem resultados retorna `200` com `[]`. Um parâmetro inválido retorna `400` com o campo em `erros`. Se o período estiver invertido, o campo indicado é `fim`.

### Editar e excluir

Para alterar o valor, envie todos os campos. O ID da URL identifica o lançamento.

```http
PUT /movimentacoes/10
Authorization: Bearer <JWT>
Content-Type: application/json

{
  "nome": "Mercado",
  "tipo": "despesa",
  "valor": 42.50,
  "data": "2026-11-05",
  "categoria_id": 2
}
```

Ao tentar alterar ou excluir um lançamento alheio ou pendente, a conta recebe 404. Para um lançamento próprio, o PUT retorna 200 com o registro atualizado. `DELETE /movimentacoes/10` dispensa corpo e retorna 200 com o registro removido.

## Validação das requisições

O Zod valida os dados antes de consultar o PostgreSQL. O POST e o PUT de movimentações exigem os cinco campos. O PUT usa o ID da URL mesmo quando o corpo também contém um `id`.

| Campo | Regra |
| --- | --- |
| `nome` de categoria ou movimentação | Texto de 1 a 50 caracteres após remover espaços das pontas. |
| `tipo` | `receita` ou `despesa`, em minúsculas. |
| `valor` | Número positivo de até 9.999.999.999,99 com no máximo duas casas decimais. No JSON, use ponto decimal e envie sem aspas. |
| `data` | Data válida no formato `AAAA-MM-DD`, com ano a partir de 0001. |
| `categoria_id` | Número inteiro entre 1 e 2147483647. O serviço verifica se a categoria existe. |
| `id` na URL | Apenas dígitos decimais, com valor entre 1 e 2147483647. |

Se você enviar a despesa do exemplo com `"valor": -10`, a API responderá com HTTP 400 e indicará o campo que precisa de correção.

```json
{
  "mensagem": "Dados inválidos",
  "erros": [
    { "campo": "valor", "mensagem": "O valor deve ser maior que zero" }
  ]
}
```

### Erros previstos

| Situação | HTTP | Campo da resposta | Mensagem |
| --- | --- | --- | --- |
| Nome da categoria vazio | 400 | `mensagem` | Informe o nome da categoria |
| Autenticação ausente, inválida ou de conta removida nas rotas protegidas | 401 | `message` | Autenticação inválida |
| ID inválido na URL do PATCH, PUT ou DELETE | 400 | `mensagem` | O ID deve ser um número inteiro positivo |
| JSON malformado | 400 | `code` | `FST_ERR_CTP_INVALID_JSON_BODY` |
| Nova movimentação ou transferência para categoria própria arquivada | 409 | `message` | Categoria arquivada |
| Categoria inexistente no POST ou PUT de movimentações | 404 | `message` | Categoria não cadastrada |
| Movimentação inexistente no PUT com categoria válida ou no DELETE | 404 | `message` | Movimentação não encontrada |
| Tipo de conteúdo não suportado | 415 | `code` | `FST_ERR_CTP_INVALID_MEDIA_TYPE` |
| Falha inesperada | 500 | `mensagem` | Erro interno do servidor |

### Como a API trata as falhas

O Fastify verifica o formato da requisição antes de chamar o controller. Se o JSON for válido, o controller usa o Zod para verificar os campos. Por isso, um JSON incompleto e um valor negativo podem gerar HTTP 400 com corpos diferentes.

Os serviços usam [AppError](backend/src/errors/AppError.ts) para situações conhecidas com mensagem pública, como uma categoria inexistente. O [tratamento global](backend/src/errors/errorHandler.ts) preserva o formato dos erros 4xx de negócio e do Fastify.

Se uma consulta falhar inesperadamente, por exemplo em `GET /movimentacoes`, o cliente recebe HTTP 500 com o corpo abaixo.

```json
{
  "statusCode": 500,
  "mensagem": "Erro interno do servidor"
}
```

O log do servidor identifica a requisição pelo `reqId`, método e caminho da rota. O tratamento global omite o corpo da requisição, os valores dos parâmetros e a mensagem original da exceção. Para verificar esse comportamento sem interromper o banco, execute `npm test`. Os testes simulam falhas do PostgreSQL.
