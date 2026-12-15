# finControl

API de controle financeiro usada para estudar backend. Responda em português
do Brasil. Explique conceitos novos com exemplos das rotas do projeto e prefira
mudanças pequenas que o estudante consiga acompanhar.

## Como executar e verificar

Use o terminal na raiz, onde ficam `package.json` e `package-lock.json`.
O projeto usa Node.js 22.18+ (testado com 22.21), npm, TypeScript em modo
estrito, módulos ESM, Fastify 5 e PostgreSQL via `pg`.

| Comando | O que faz |
| --- | --- |
| `npm ci` | Instala as versões do lockfile em uma cópia nova. |
| `npm run dev` | Executa os arquivos TypeScript e reinicia ao salvar. |
| `npm run typecheck` | Verifica os tipos sem gerar JavaScript. |
| `npm test` | Testa as rotas com Fastify inject e consultas simuladas. |
| `npm run build` | Compila o backend para `dist/`. |
| `npm start` | Executa `dist/src/server.js` após o build. |
| `npm run test:db` | Executa `SELECT NOW()` no PostgreSQL configurado. |

Execute a checagem de tipos, os testes e o build após mudar o código. O Node
executa os fontes removendo os tipos, sem fazer a verificação do compilador.
Use extensões `.ts` nos imports relativos e `import type` para tipos. O
compilador troca as extensões por `.js` no build. Edite os fontes em `backend/`.

## Organização

- `backend/src/app.ts` cria a instância Fastify e registra as rotas.
  Importe essa instância nos testes. `server.ts` inicia o servidor na porta 3333.
- `backend/src/routes/` recebe parâmetros e corpo, valida a entrada e monta
  respostas HTTP com `reply.code(...).send(...)`.
- `backend/src/services/` implementa as regras de negócio e usa consultas
  parametrizadas com `$1`, `$2` etc. Mantenha os valores do usuário fora do SQL.
- `backend/src/dataBase/db.ts` exporta o pool compartilhado. O arquivo `.env`
  na raiz define `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` e `DB_NAME`.
  Preserve o arquivo local e nunca registre as credenciais em código ou logs.
- `backend/test/rotas.test.ts` cobre as respostas HTTP sem gravar dados.
  Os testes simulados não conferem o SQL nem a estrutura das tabelas.

## Contrato atual

- `GET /categorias` e `GET /movimentacoes` retornam 200 com uma lista, inclusive vazia.
- `POST /categorias` exige `nome` em texto, remove espaços nas pontas e
  rejeita um nome vazio com 400. A criação retorna 201.
- `POST /movimentacoes` retorna 201. `PUT /movimentacoes/:id` substitui os
  campos e retorna 200. Ambos recebem `nome`, `tipo`, `valor`, `data` e
  `categoria_id`. O serviço verifica se a categoria existe e pode retornar 404.
- `DELETE /movimentacoes/:id` retorna 200 com a movimentação removida.
  No PUT e DELETE, use o ID da URL convertido em inteiro positivo. O ID
  inválido resulta em 400 e uma movimentação inexistente em 404.
- O banco existente usa `categorias(id, nome)` e
  `movimentacoes(id, nome, valor, tipo, data, categoria_id)`. O driver retorna
  `NUMERIC` como texto e `DATE` como `Date`. Diferencie os tipos de entrada
  dos tipos de leitura. Ainda não há migrations versionadas.

## Próximas etapas de estudo

1. Zod 4 já está instalado. Criar schemas para corpo e parâmetros, começando
   pelo POST de movimentações. Usar `safeParse`, retornar 400 por campo e
   encaminhar `data` ao serviço. Derivar os tipos com `z.infer`. Confirmar os
   valores de `tipo` antes de restringi-los a `receita` e `despesa`.
2. Integrar Prisma ao banco existente. Conferir os modelos e criar o histórico
   inicial de migrations preservando os dados. Migrar um serviço por vez.
3. Implementar cadastro, login, JWT e autorização sobre os registros de cada
   usuário. Testar também tentativas de acesso entre dois usuários.
4. Configurar Docker Compose com persistência do PostgreSQL e inicialização da API.

Atualize este arquivo quando os comandos, o contrato ou as etapas mudarem.
