# finControl | Plano de evolução

O finControl é uma API de controle financeiro pessoal e um projeto de estudo de backend. A primeira versão completa deve permitir que uma pessoa crie sua conta, organize categorias, registre receitas e despesas, corrija lançamentos e confira o resultado do mês. Cada pessoa deve ver e alterar apenas os próprios dados.

O roteiro abaixo propõe entregas pequenas. Cada etapa termina com uma demonstração que você consegue repetir. Avance quando o comportamento esperado estiver coberto por testes e for possível explicar o que mudou.

## Ponto de partida

Na revisão `8b43cb0`, a API usa Fastify, TypeScript em modo estrito e PostgreSQL com consultas SQL pelo `pg`. As [rotas](backend/src/routes/movimentacoes.ts) recebem a requisição e os [serviços](backend/src/services/movimentacoesService.ts) consultam o banco.

| Área | O que funciona hoje | Onde uma mudança pode causar problemas |
| --- | --- | --- |
| Categorias | Criar e listar. O nome passa por `trim()`. | Ainda falta definir o que fazer com uma categoria em uso quando alguém quiser removê-la. |
| Movimentações | Criar, listar, substituir e excluir. O ID da URL é validado e a categoria é consultada. | POST e PUT confiam no tipo declarado para o corpo. Uma requisição externa pode enviar dados diferentes. |
| Banco | As tabelas existem e as consultas usam parâmetros. | O repositório ainda não contém o histórico necessário para recriar a estrutura. |
| Testes | [Seis testes de rotas](backend/test/rotas.test.ts) simulam as consultas. | Um erro no SQL pode passar despercebido. O comando `npm run test:db` só verifica a conexão. |
| Acesso | Todas as requisições usam as mesmas tabelas. | As listagens atuais retornam registros de todos. Ainda não há contas nem autenticação. |

## Curva de aprendizado

| Etapa | O que você vai aprender | Entrega que demonstra o aprendizado |
| --- | --- | --- |
| 1 | Contrato HTTP e testes | Identificar quando uma alteração muda a resposta da API. |
| 2 | Zod e tipos inferidos | Recusar dados inválidos antes de consultar o banco. |
| 3 | Docker para testes e integridade do banco | Repetir o CRUD completo em um PostgreSQL isolado. |
| 4 | Prisma e histórico de mudanças no banco | Trocar a implementação de uma consulta sem quebrar a rota. |
| 5 | Identidade, JWT e autorização | Provar que duas contas não acessam os dados uma da outra. |
| 6 | Regras financeiras, filtros e agregações | Conferir o resultado mensal com valores conhecidos. |
| 7 | Docker para a API e entrega | Subir o sistema em um ambiente novo e recuperar dados de um backup. |

## 1. Registrar o comportamento antes de alterá-lo

O contrato da API é o que o cliente envia e o que pode esperar de volta. Registre no README um exemplo válido por rota, com o corpo, o código HTTP e o formato da resposta. Inclua o caso de uma lista vazia e o de uma categoria inexistente.

- [x] Acrescentar um teste de criação bem-sucedida em `POST /movimentacoes`. Conferir o código 201 e os campos devolvidos.
- [x] Cobrir a exclusão bem-sucedida e a atualização de uma movimentação inexistente com categoria válida.
- [x] Cobrir a listagem com registros e documentar no [README](README.md) os exemplos de requisições e a serialização de `valor` e `data` com consultas simuladas.
- [ ] Confirmar a resposta serializada em um banco de teste na etapa 3.
- [ ] Definir quais valores de `tipo` já são usados. A proposta é `receita` e `despesa`, com valor positivo e o tipo indicando a direção. Conferir a compatibilidade antes de impor essa regra aos dados existentes.

**Concluída quando** uma mudança acidental de 201 para 200 ou do nome de um campo fizer um teste falhar. Mantenha os testes que já cobrem o ID da URL e os erros 404.

## 2. Validar as requisições com Zod

TypeScript ajuda quem escreve o código. O Zod verifica o JSON que chega com a aplicação em execução. Comece por uma única rota para enxergar essa diferença.

1. Em `backend/test/rotas.test.ts`, envie um objeto completo com `valor: -10`. Espere 400, um erro associado a `valor` e zero chamadas ao banco. Execute o teste antes de implementar a validação e confira o motivo da falha.
2. Crie `backend/src/schemas/movimentacoesSchema.ts`. Exija nome após remover espaços, tipo permitido, valor positivo, data de calendário válida e ID de categoria inteiro positivo dentro do limite da coluna.
3. Em `POST /movimentacoes`, use `safeParse`. Em caso de sucesso, passe os dados tratados ao serviço. Derive o tipo de entrada com `z.infer` e mantenha separado o tipo da linha retornada pelo banco.
4. Reaproveite o schema no PUT, que substitui todos os campos. Valide o ID da URL no PUT e DELETE. Preserve a precedência da URL sobre um eventual ID no corpo. Depois migre a validação do nome da categoria.
5. Combine um formato de erro por campo. Hoje alguns erros usam `mensagem` e outros usam `message`. Se algum cliente já consome essas respostas, planeje a transição antes de padronizar.

| Cenário | Resultado esperado |
| --- | --- |
| Nome só com espaços, valor zero, data `2026-02-30` ou campo obrigatório ausente | 400 com identificação do campo. Nenhuma consulta. |
| ID de categoria válido, mas sem registro correspondente | 404 depois da consulta. Nenhuma inserção. |
| Categoria existente e dados válidos | 201 com a movimentação criada. |
| PUT na URL `/movimentacoes/10` com `id: 99` no corpo | Somente o registro 10 pode mudar. |
| Erro inesperado do banco | 500 com resposta genérica, sem expor SQL ou credenciais. |

**Concluída quando** esses cenários estiverem automatizados e o serviço receber apenas os dados validados. A existência da categoria continua sendo uma regra do serviço.

## 3. Exercitar o PostgreSQL de verdade

Introduza Docker em duas etapas. Agora use apenas o PostgreSQL para testar a persistência. Na etapa 7, acrescente a API. Assim você consegue descobrir problemas de SQL antes de trocar o acesso ao banco.

- [ ] Registrar a estrutura atual em SQL, sem registros pessoais. Incluir chaves, restrições, precisão de valores, limites e índices. Usar essa estrutura como referência até o histórico do Prisma assumir essa função.
- [ ] Criar um banco descartável com configuração própria, separado do banco de uso pessoal. A rotina de limpeza deve recusar qualquer destino que não seja o banco de testes identificado explicitamente.
- [ ] Criar um comando de integração separado, por exemplo `npm run test:integration`. Usar dados fictícios e repetir os testes a partir de um estado conhecido.
- [ ] Criar categoria, lançar uma despesa, listar, alterar, consultar novamente, excluir e confirmar a ausência. Verificar o registro persistido e a resposta HTTP.
- [ ] Testar uma categoria inexistente e conferir a chave estrangeira. Definir a precisão de dinheiro e a representação de datas sem horário. Conferir que uma data de fim de mês não muda de dia entre gravação e leitura.
- [ ] Automatizar instalação, tipos, testes, integração e compilação a cada proposta de mudança usando um banco isolado.

**Concluída quando** o fluxo completo passar duas vezes em uma base recriada do zero, sem depender de registros locais. Guarde esses testes para comparar `pg` e Prisma.

## 4. Introduzir Prisma preservando os dados

Faça a troca de acesso ao banco separada da criação de contas. Se o resultado de uma consulta mudar, será mais fácil descobrir a causa.

1. Faça backup e ensaie a restauração em outra base. Compare contagens, totais por tipo e referências entre categorias e movimentações.
2. Leia a estrutura existente com o Prisma, revise o mapeamento de nomes e tipos e registre uma versão inicial do esquema. Essa versão deve construir uma base vazia e poder ser reconhecida como já aplicada na base equivalente.
3. Em uma cópia, confira o SQL de cada alteração antes da execução. Interrompa se houver exclusão inesperada de coluna, tabela ou dados. Não use uma redefinição do banco para resolver divergências em uma base com dados úteis.
4. Migre primeiro categorias e depois movimentações. Rode a mesma suíte de integração após cada troca. Preserve `categoria_id`, a precisão do valor, o dia da movimentação, os códigos HTTP e os erros esperados.
5. Substitua os testes que simulam diretamente `pool.query` quando a rota deixar de usar esse caminho. Remova o acesso antigo apenas depois de conferir todos os consumidores, inclusive o teste de conexão.

**Concluída quando** uma instalação vazia e uma cópia com dados chegarem ao mesmo esquema, com o CRUD funcionando e os totais originais preservados. Se a comparação falhar, pare antes da troca definitiva e mantenha a versão anterior funcionando.

## 5. Tornar as informações privadas por usuário

A autenticação identifica quem fez a requisição. A autorização decide se essa pessoa pode acessar o registro solicitado. Implemente e teste as duas antes de liberar acesso compartilhado.

**Primeira entrega — contas e login.** Criar usuário com e-mail único e senha armazenada como hash adequado para senhas. Implementar cadastro, login e consulta do próprio perfil. Validar a assinatura e a expiração do JWT nas rotas protegidas. Não devolver o hash nem registrar senhas ou tokens nos logs.

**Segunda entrega — propriedade dos registros.** A proposta é que cada usuário tenha suas categorias. Criar o vínculo de proprietário, definir a quem pertencem os registros antigos e preencher esse vínculo em uma cópia. Conferir registros sem dono e relações inconsistentes antes de tornar o vínculo obrigatório. Se a origem de um registro for desconhecida, mantê-lo fora das consultas de usuários até esclarecer a propriedade.

**Terceira entrega — isolamento.** Obter a identidade do token validado. Filtrar leitura, alteração e exclusão pelo proprietário. Na criação e na edição, exigir que a categoria pertença ao mesmo usuário. Reforçar esse vínculo no banco. Liberar as rotas financeiras protegidas e os filtros de proprietário juntos.

| Teste com duas contas | Resultado esperado |
| --- | --- |
| Acesso sem token, com token inválido ou expirado | 401. |
| Ana e Bruno cadastram despesas | Cada um vê somente as próprias despesas. |
| Bruno tenta editar ou excluir um lançamento de Ana | 404 pela política proposta. O lançamento permanece intacto. |
| Bruno envia a categoria de Ana ou tenta informar outro proprietário no corpo | Nenhum registro é criado ou alterado em nome de Ana. |

**Concluída quando** esses testes passarem em banco isolado e nenhuma rota financeira puder retornar dados de outra conta. Se o isolamento falhar, mantenha o acesso compartilhado desativado.

## 6. Entregar um extrato e um resumo mensal confiáveis

- [ ] Definir uma política para categorias em uso. Uma opção é arquivar a categoria, preservar o histórico e impedir novos lançamentos nela.
- [ ] Permitir filtros por período, categoria e tipo. Adotar ordenação previsível por data e ID, com paginação para listas grandes.
- [ ] Calcular receitas, despesas e resultado do mês com aritmética decimal ou em centavos inteiros. Aplicar o mesmo filtro de usuário e período à listagem e ao resumo. O resumo deve considerar todos os registros do período, mesmo com a lista paginada.
- [ ] Diferenciar o resultado do mês de um saldo acumulado, que precisaria de saldo inicial e histórico anterior.

**Exercício de aceite.** Ana registra R$ 2.000,00 de receita e despesas de R$ 150,50 e R$ 49,50 em novembro. O resumo deve mostrar R$ 200,00 em despesas e R$ 1.800,00 de resultado. Uma despesa de Bruno em novembro e outra de Ana em 1º de dezembro não podem alterar esse total. Se Ana corrigir R$ 49,50 para R$ 59,50, o resultado deve cair para R$ 1.790,00.

## 7. Preparar a execução em outro ambiente

- [ ] Adicionar a API ao Docker Compose, com conexão pelo nome do serviço do banco, volume persistente e verificação de disponibilidade. Configurar o servidor para aceitar conexões no container.
- [ ] Documentar as variáveis em `.env.example` sem segredos. Validar a configuração ao iniciar e indicar quais variáveis faltam sem exibir valores sensíveis.
- [ ] Documentar como instalar, aplicar mudanças de banco, iniciar, verificar a saúde da API e restaurar um backup. Registrar erros com identificador de requisição sem incluir dados financeiros pessoais.
- [ ] Ensaiar a entrega em uma cópia limpa. Criar um lançamento fictício, reiniciar os serviços, conferir a persistência e restaurar o backup em uma base separada.

**Concluída quando** outra pessoa conseguir seguir o README e reproduzir o exercício mensal sem depender de configurações escondidas na máquina do autor.

## Rotina para reduzir quebras

1. Escolha um comportamento por mudança e escreva um exemplo de entrada e saída. Separe refatorações de mudanças nas regras da API.
2. Para corrigir um erro, escreva primeiro um teste que o reproduza. Para substituir uma tecnologia, registre o comportamento atual e repita o teste depois da troca.
3. Rode os comandos abaixo na raiz. Inclua os testes de integração assim que estiverem disponíveis.

   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

4. Revise os arquivos alterados e faça um commit por entrega verificável. Documente qualquer mudança de formato, configuração ou banco junto com o código.
5. Se uma verificação falhar, reproduza a falha e corrija a etapa atual antes de empilhar outras mudanças. Se o banco mudou, confira a compatibilidade antes de voltar o código. Reverter um commit não desfaz alterações nos dados.

## Primeiras três sessões de estudo

| Sessão | Trabalho | Como demonstrar que terminou |
| --- | --- | --- |
| 1 | Completar os testes do comportamento atual e documentar um exemplo do POST. | Um cadastro válido retorna 201 e a resposta contém os campos combinados. |
| 2 | Escrever o teste de valor negativo e integrar Zod ao POST de movimentações. | O valor negativo retorna 400 sem tocar no banco e o cadastro válido continua passando. |
| 3 | Reutilizar o schema no PUT, validar parâmetros e cobrir categorias. | A atualização inválida é recusada, o ID da URL prevalece e o nome da categoria continua sendo tratado. |

Depois dessas sessões, siga para o PostgreSQL isolado. Uma interface, metas de gastos, recorrências e importação de extratos podem entrar em uma segunda versão, quando o fluxo principal já for confiável.
