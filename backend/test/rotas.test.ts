import assert from "node:assert/strict";
import type { InjectOptions } from "fastify";
import { after, before, test, type TestContext } from "node:test";
import "./ambienteSimulado.ts";
import { app } from "../src/app.ts";
import { prisma } from "../src/dataBase/prisma.ts";
import { Prisma, type Categoria, type Movimentacao } from "../src/generated/prisma/client.ts";
import type { DadosCategoria } from "../src/schemas/categoriasSchema.ts";
import type { DadosMovimentacao } from "../src/schemas/movimentacoesSchema.ts";

await app.ready();
after(() => app.close());

const buscaOriginal = prisma.usuario.findUnique;
before(() => {
    Object.assign(prisma.usuario, { findUnique: async ({ where }: Prisma.UsuarioFindUniqueArgs) =>
        [7, 8].includes(where.id ?? 0) ? { id: where.id, nome: "Teste", email: "teste@example.test" } : null
    });
});
after(() => { Object.assign(prisma.usuario, { findUnique: buscaOriginal }); });

function requisitar(opcoes: InjectOptions, usuarioId = 7) {
    const token = app.jwt.sign({ sub: String(usuarioId) });
    return app.inject({ ...opcoes, headers: { ...opcoes.headers, authorization: `Bearer ${token}` } });
}

const dados: DadosMovimentacao = {
    nome: "Mercado",
    tipo: "despesa",
    valor: 35,
    data: "2026-11-05",
    categoria_id: 2
};

const movimentacaoJSON = {
    ...dados, id: 10, valor: "35.00", data: new Date(2026, 10, 5).toISOString()
};
const registroPrisma: Movimentacao = {
    id: movimentacaoJSON.id, nome: dados.nome, tipo: dados.tipo, valor: new Prisma.Decimal(dados.valor),
    data: new Date(dados.data), categoriaId: dados.categoria_id, usuarioId: 7
};

function simularListagem(t: TestContext, registros: Movimentacao[] = []) {
    const { findMany } = prisma.movimentacao;
    const listar = t.mock.fn(async (_args: Prisma.MovimentacaoFindManyArgs) => registros);
    Object.assign(prisma.movimentacao, { findMany: listar });
    t.after(() => { Object.assign(prisma.movimentacao, { findMany }); });
    return listar;
}

function simularCategorias(t: TestContext) {
    // O Prisma cria os métodos dinamicamente, por isso t.mock.method não os encontra.
    const { findMany, create } = prisma.categoria;
    const listar = t.mock.fn(async (_args: Prisma.CategoriaFindManyArgs): Promise<Categoria[]> => []);
    const criar = t.mock.fn(async ({ data }: { data: DadosCategoria }) => ({
        id: 2, nome: data.nome
    }));

    Object.assign(prisma.categoria, { findMany: listar, create: criar });
    t.after(() => {
        Object.assign(prisma.categoria, { findMany, create });
    });
    return { listar, criar };
}

function simularEscrita(t: TestContext) {
    const { $transaction } = prisma;
    const { delete: removerOriginal } = prisma.movimentacao;
    const consultar = t.mock.fn(async (_sql: TemplateStringsArray, ..._ids: number[]):
        Promise<({ arquivada: boolean } | { categoria_id: number })[]> => [{ arquivada: false }]);
    const criar = t.mock.fn(async (_args: Prisma.MovimentacaoCreateArgs) => registroPrisma);
    const alterar = t.mock.fn(async (_args: Prisma.MovimentacaoUpdateArgs) => registroPrisma);
    const remover = t.mock.fn(async (_args: Prisma.MovimentacaoDeleteArgs) => registroPrisma);

    const tx = { $queryRaw: consultar, movimentacao: { create: criar, update: alterar } };
    Object.assign(prisma, { $transaction: (executar: (cliente: typeof tx) => Promise<Movimentacao>) => executar(tx) });
    Object.assign(prisma.movimentacao, { delete: remover });
    t.after(() => {
        Object.assign(prisma, { $transaction });
        Object.assign(prisma.movimentacao, { delete: removerOriginal });
    });
    return { consultar, criar, alterar, remover };
}

function falharComCodigo(code: string): never {
    throw new Prisma.PrismaClientKnownRequestError("Detalhe interno", { code, clientVersion: Prisma.prismaVersion.client });
}

test("listagens vazias retornam 200 e um array vazio", async (t) => {
    const { listar } = simularCategorias(t);
    const listarMovimentos = simularListagem(t);
    for (const url of ["/categorias", "/movimentacoes"]) {
        const resposta = await requisitar({ method: "GET", url });
        assert.equal(resposta.statusCode, 200);
        assert.deepEqual(resposta.json(), []);
    }
    await requisitar({ method: "GET", url: "/categorias" }, 8);
    await requisitar({ method: "GET", url: "/movimentacoes" }, 8);
    for (const [i, usuarioId] of [7, 8].entries()) {
        assert.deepEqual(listar.mock.calls[i].arguments, [{ where: { usuarioId, arquivada: false }, select: { id: true, nome: true } }]);
        assert.deepEqual(listarMovimentos.mock.calls[i].arguments, [{
            where: { usuarioId }, orderBy: [{ data: "desc" }, { id: "desc" }]
        }]);
    }
});

test("extrato combina filtros, paginação e titular em uma consulta", async t => {
    const listar = simularListagem(t);
    const resposta = await requisitar({
        method: "GET", url: "/movimentacoes",
        query: { inicio: "2024-02-01", fim: "2024-02-29", categoria_id: "2", tipo: "despesa",
            pagina: "3", limite: "5", usuario_id: "8" }
    });
    assert.equal(resposta.statusCode, 200);
    assert.deepEqual(resposta.json(), []);
    assert.deepEqual(listar.mock.calls[0].arguments, [{
        where: { usuarioId: 7, categoriaId: 2, tipo: "despesa",
            data: { gte: new Date("2024-02-01"), lte: new Date("2024-02-29") } },
        orderBy: [{ data: "desc" }, { id: "desc" }], skip: 10, take: 5
    }]);
});

test("extrato aceita filtros abertos e paginação com um só parâmetro", async t => {
    const listar = simularListagem(t);
    const casos = [
        { query: "inicio=2026-11-30", data: { gte: new Date("2026-11-30") }, paginacao: {} },
        { query: "fim=2026-11-30&pagina=2", data: { lte: new Date("2026-11-30") }, paginacao: { skip: 20, take: 20 } },
        { query: "limite=100", paginacao: { skip: 0, take: 100 } }
    ];
    for (const [i, caso] of casos.entries()) {
        const resposta = await requisitar({ method: "GET", url: `/movimentacoes?${caso.query}` });
        assert.equal(resposta.statusCode, 200);
        assert.deepEqual(listar.mock.calls[i].arguments, [{
            where: { usuarioId: 7, ...(caso.data && { data: caso.data }) },
            orderBy: [{ data: "desc" }, { id: "desc" }], ...caso.paginacao
        }]);
    }
});

test("extrato identifica parâmetros inválidos antes de consultar as movimentações", async t => {
    const listar = simularListagem(t);
    const casos = [
        ["inicio=2026-02-29", "inicio"], ["fim=2026-13-01", "fim"], ["inicio=2026-02-02&fim=2026-02-01", "fim"],
        ["tipo=entrada", "tipo"], ["categoria_id=2147483648", "categoria_id"], ["categoria_id=0", "categoria_id"],
        ["pagina=0", "pagina"], ["pagina=1.5", "pagina"], ["limite=101", "limite"], ["limite=", "limite"],
        ["limite=1e2", "limite"], ["tipo=receita&tipo=despesa", "tipo"]
    ];
    for (const [query, campo] of casos) {
        const resposta = await requisitar({ method: "GET", url: `/movimentacoes?${query}` });
        assert.equal(resposta.statusCode, 400, query);
        assert.equal(resposta.json().erros[0].campo, campo);
    }
    assert.equal(listar.mock.callCount(), 0);
});

test("falha inesperada do banco retorna 500 sem expor detalhes internos", async (t) => {
    simularListagem(t).mock.mockImplementation(async () => {
        throw Object.assign(new Error("Falha interna em SELECT * FROM movimentacoes"), {
            code: "42P01",
            detail: "Informação privada do banco"
        });
    });

    const resposta = await requisitar({ method: "GET", url: "/movimentacoes" });

    assert.equal(resposta.statusCode, 500);
    assert.deepEqual(resposta.json(), {
        statusCode: 500,
        mensagem: "Erro interno do servidor"
    });
});

test("um status 4xx em uma exceção desconhecida não torna a mensagem pública", async (t) => {
    const { listar } = simularCategorias(t);
    listar.mock.mockImplementation(async () => {
        throw Object.assign(new Error("Detalhe privado do serviço"), { statusCode: 400 });
    });

    const resposta = await requisitar({ method: "GET", url: "/categorias" });
    assert.equal(listar.mock.callCount(), 1);
    assert.equal(resposta.statusCode, 500);
    assert.deepEqual(resposta.json(), {
        statusCode: 500,
        mensagem: "Erro interno do servidor"
    });
});

test("JSON malformado retorna 400 antes de chegar ao controller", async (t) => {
    const { consultar, criar } = simularEscrita(t);
    const resposta = await requisitar({
        method: "POST", url: "/movimentacoes",
        headers: { "content-type": "application/json" },
        payload: '{"nome":'
    });

    assert.equal(resposta.statusCode, 400);
    assert.equal(resposta.json().code, "FST_ERR_CTP_INVALID_JSON_BODY");
    assert.equal(consultar.mock.callCount(), 0);
    assert.equal(criar.mock.callCount(), 0);
});

test("tipo de conteúdo não suportado preserva o 415 do Fastify", async (t) => {
    const { criar } = simularCategorias(t);
    const resposta = await requisitar({
        method: "POST", url: "/categorias",
        headers: { "content-type": "application/xml" },
        payload: "<categoria/>"
    });

    assert.equal(resposta.statusCode, 415);
    assert.equal(resposta.json().code, "FST_ERR_CTP_INVALID_MEDIA_TYPE");
    assert.equal(criar.mock.callCount(), 0);
});

test("nome vazio e IDs inválidos retornam 400 sem consultar os registros financeiros", async (t) => {
    const { criar } = simularCategorias(t);
    const { consultar, remover, alterar } = simularEscrita(t);
    const categoria = await requisitar({
        method: "POST", url: "/categorias", payload: { nome: "   " }
    });
    assert.equal(categoria.statusCode, 400);
    assert.deepEqual(categoria.json(), {
        mensagem: "Informe o nome da categoria",
        erros: [{ campo: "nome", mensagem: "Informe o nome da categoria" }]
    });
    assert.equal(criar.mock.callCount(), 0);
    const excluir = await requisitar({ method: "DELETE", url: "/movimentacoes/abc" });
    assert.equal(excluir.statusCode, 400);
    const editar = await requisitar({ method: "PUT", url: "/movimentacoes/0", payload: dados });
    assert.equal(editar.statusCode, 400);
    assert.equal(consultar.mock.callCount(), 0);
    assert.equal(remover.mock.callCount(), 0);
    assert.equal(alterar.mock.callCount(), 0);
});

test("POST de categorias identifica nome ausente, inválido ou longo sem consultar os registros financeiros", async (t) => {
    const { criar } = simularCategorias(t);
    for (const payload of [{}, { nome: 42 }, { nome: "  " }, { nome: "a".repeat(51) }]) {
        const resposta = await requisitar({ method: "POST", url: "/categorias", payload });
        assert.equal(resposta.statusCode, 400);
        assert.equal(resposta.json().erros[0].campo, "nome");
        assert.equal(resposta.json().mensagem, resposta.json().erros[0].mensagem);
    }
    assert.equal(criar.mock.callCount(), 0);
});

test("criar categoria remove espaços nas pontas e retorna 201", async (t) => {
    const { criar } = simularCategorias(t);
    const resposta = await requisitar({
        method: "POST", url: "/categorias", payload: { nome: "  Alimentação  " }
    });
    assert.equal(resposta.statusCode, 201);
    assert.deepEqual(resposta.json(), { id: 2, nome: "Alimentação" });
    assert.equal(criar.mock.callCount(), 1);
    assert.deepEqual(criar.mock.calls[0].arguments, [{
        data: { nome: "Alimentação", usuarioId: 7 }, select: { id: true, nome: true }
    }]);
});

test("listar movimentações retorna todos os registros com valor e data serializados", async (t) => {
    const outra = { ...registroPrisma, id: 11, nome: "Transporte", valor: new Prisma.Decimal("12.50") };
    simularListagem(t, [registroPrisma, outra]);

    const resposta = await requisitar({ method: "GET", url: "/movimentacoes" });

    assert.equal(resposta.statusCode, 200);
    assert.deepEqual(resposta.json(), [
        movimentacaoJSON,
        { ...movimentacaoJSON, id: 11, nome: "Transporte", valor: "12.50" }
    ]);
});

test("criar movimentação com categoria existente retorna 201 e o registro criado", async (t) => {
    const { consultar, criar } = simularEscrita(t);

    const resposta = await requisitar({
        method: "POST", url: "/movimentacoes", payload: { ...dados, nome: "  Mercado  " }
    });

    assert.equal(resposta.statusCode, 201);
    assert.deepEqual(resposta.json(), movimentacaoJSON);
    assert.deepEqual(consultar.mock.calls[0].arguments.slice(1), [2, 7]);
    assert.deepEqual(criar.mock.calls[0].arguments, [{ data: {
        nome: dados.nome, tipo: dados.tipo, valor: dados.valor,
        data: new Date(dados.data), categoriaId: dados.categoria_id, usuarioId: 7
    } }]);
});

test("POST rejeita campos inválidos antes de consultar a categoria", async (t) => {
    const { consultar, criar } = simularEscrita(t);
    const casos = [
        { valor: -10 }, { valor: 0 }, { valor: "35" }, { valor: 0.001 },
        { valor: 10_000_000_000 }, { nome: "  " }, { nome: "a".repeat(51) },
        { tipo: "outro" }, { data: "2026-02-30" }, { data: undefined },
        { categoria_id: 0 }, { categoria_id: 1.5 }, { categoria_id: 2147483648 }
    ];

    for (const invalido of casos) {
        const resposta = await requisitar({
            method: "POST", url: "/movimentacoes", payload: { ...dados, ...invalido }
        });
        assert.equal(resposta.statusCode, 400, JSON.stringify(invalido));
        assert.equal(resposta.json().erros[0].campo, Object.keys(invalido)[0]);
    }
    assert.equal(consultar.mock.callCount(), 0);
    assert.equal(criar.mock.callCount(), 0);
});

test("categoria inexistente impede a criação da movimentação", async (t) => {
    const { consultar, criar } = simularEscrita(t);
    consultar.mock.mockImplementation(async () => []);
    const resposta = await requisitar({ method: "POST", url: "/movimentacoes", payload: dados });
    assert.equal(resposta.statusCode, 404);
    assert.deepEqual(resposta.json(), {
        statusCode: 404,
        error: "Not Found",
        message: "Categoria não cadastrada"
    });
    assert.equal(criar.mock.callCount(), 0);
});

test("PUT e DELETE rejeitam IDs fora do formato ou do limite da coluna", async (t) => {
    const { consultar, remover, alterar } = simularEscrita(t);
    for (const id of ["1e2", "0x10", "1.5", "-1", "2147483648"]) {
        const url = `/movimentacoes/${id}`;
        for (const method of ["PUT", "DELETE"] as const) {
            const resposta = await requisitar({ method, url, payload: method === "PUT" ? dados : undefined });
            assert.equal(resposta.statusCode, 400);
            assert.equal(resposta.json().erros[0].campo, "id");
        }
    }
    assert.equal(consultar.mock.callCount(), 0);
    assert.equal(remover.mock.callCount(), 0);
    assert.equal(alterar.mock.callCount(), 0);
});

test("PUT informa todos os campos inválidos e exige a movimentação completa", async (t) => {
    const { consultar, alterar } = simularEscrita(t);
    const resposta = await requisitar({
        method: "PUT", url: "/movimentacoes/10",
        payload: { nome: "  ", valor: -1, tipo: "receita", categoria_id: 2 }
    });
    assert.equal(resposta.statusCode, 400);
    const campos = resposta.json().erros.map((erro: { campo: string }) => erro.campo);
    assert.deepEqual(campos.sort(), ["data", "nome", "valor"]);
    assert.equal(consultar.mock.callCount(), 0);
    assert.equal(alterar.mock.callCount(), 0);
});

test("atualização usa o ID numérico da URL mesmo se o corpo contiver outro ID", async (t) => {
    const { alterar } = simularEscrita(t);
    const resposta = await requisitar({
        method: "PUT", url: "/movimentacoes/10",
        payload: { ...dados, nome: "  Salário  ", tipo: "receita", id: 99 }
    });
    assert.equal(resposta.statusCode, 200);
    assert.deepEqual(alterar.mock.calls[0].arguments, [{
        where: { id: 10, usuarioId: 7 }, data: {
            nome: "Salário", tipo: "receita", valor: dados.valor,
            data: new Date(dados.data), categoriaId: dados.categoria_id
        }
    }]);
});

test("atualizar movimentação inexistente com categoria válida retorna 404", async (t) => {
    const { alterar } = simularEscrita(t);
    alterar.mock.mockImplementation(async () => falharComCodigo("P2025"));

    const resposta = await requisitar({
        method: "PUT", url: "/movimentacoes/10", payload: dados
    });

    assert.equal(resposta.statusCode, 404);
    assert.equal(resposta.json().message, "Movimentação não encontrada");
});

test("excluir movimentação pelo ID da URL retorna 200 e o registro removido", async (t) => {
    const { remover } = simularEscrita(t);

    const resposta = await requisitar({ method: "DELETE", url: "/movimentacoes/10" });

    assert.equal(resposta.statusCode, 200);
    assert.deepEqual(resposta.json(), movimentacaoJSON);
    assert.deepEqual(remover.mock.calls[0].arguments, [{ where: { id: 10, usuarioId: 7 } }]);
});

test("excluir movimentação inexistente retorna 404", async (t) => {
    const { remover } = simularEscrita(t);
    remover.mock.mockImplementation(async () => falharComCodigo("P2025"));
    const resposta = await requisitar({ method: "DELETE", url: "/movimentacoes/10" });
    assert.equal(resposta.statusCode, 404);
    assert.equal(resposta.json().message, "Movimentação não encontrada");
});

test("categoria removida durante a gravação resulta em 404 no POST e no PUT", async (t) => {
    const { criar, alterar } = simularEscrita(t);
    criar.mock.mockImplementation(async () => falharComCodigo("P2003"));
    alterar.mock.mockImplementation(async () => falharComCodigo("P2003"));
    for (const method of ["POST", "PUT"] as const) {
        const url = method === "POST" ? "/movimentacoes" : "/movimentacoes/10";
        const resposta = await requisitar({ method, url, payload: dados });
        assert.equal(resposta.statusCode, 404);
        assert.equal(resposta.json().message, "Categoria não cadastrada");
    }
});

test("DELETE procura o lançamento pelo ID da URL e pela conta de cada token", async (t) => {
    const { remover } = simularEscrita(t);
    remover.mock.mockImplementation(async ({ where }) => {
        if (where.id !== registroPrisma.id || where.usuarioId !== registroPrisma.usuarioId) {
            falharComCodigo("P2025");
        }
        return registroPrisma;
    });
    const rota = { method: "DELETE", url: `/movimentacoes/${registroPrisma.id}?usuario_id=7` } as const;
    const alheio = await requisitar(rota, 8);
    assert.equal(alheio.statusCode, 404);
    const proprio = await requisitar(rota, 7);
    assert.equal(proprio.statusCode, 200);
    assert.deepEqual(proprio.json(), movimentacaoJSON);
});

test("as rotas financeiras exigem token válido e conta existente", async () => {
    const rotas: InjectOptions[] = [
        { method: "GET", url: "/categorias" }, { method: "POST", url: "/categorias" },
        { method: "PATCH", url: "/categorias/2/arquivar" },
        { method: "GET", url: "/movimentacoes" }, { method: "POST", url: "/movimentacoes" },
        { method: "PUT", url: "/movimentacoes/10" }, { method: "DELETE", url: "/movimentacoes/10" }
    ];
    const expirado = app.jwt.sign({ sub: "7", iat: Math.floor(Date.now() / 1000) - 7200 });
    const contaRemovida = app.jwt.sign({ sub: "9" });
    for (const rota of rotas) {
        for (const token of [undefined, "invalido", expirado, contaRemovida]) {
            const headers = token ? { authorization: `Bearer ${token}` } : {};
            const resposta = await app.inject({ ...rota, headers });
            assert.equal(resposta.statusCode, 401);
            assert.equal(resposta.json().message, "Autenticação inválida");
        }
    }
});

test("categoria arquivada recusa criação e transferência, mas permite corrigir o lançamento original", async t => {
    const { consultar, criar, alterar } = simularEscrita(t);
    consultar.mock.mockImplementation(async () => [{ arquivada: true }]);
    const nova = await requisitar({ method: "POST", url: "/movimentacoes", payload: dados });
    assert.equal(nova.statusCode, 409);
    assert.equal(nova.json().message, "Categoria arquivada");
    assert.equal(criar.mock.callCount(), 0);

    for (const [categoriaAtual, esperado] of [[3, 409], [2, 200]] as const) {
        consultar.mock.mockImplementation(async () => [{ categoria_id: categoriaAtual }]);
        consultar.mock.mockImplementationOnce(async () => [{ arquivada: true }]);
        const resposta = await requisitar({ method: "PUT", url: "/movimentacoes/10", payload: dados });
        assert.equal(resposta.statusCode, esperado);
    }
    assert.equal(alterar.mock.callCount(), 1);
});

test("arquivamento valida o ID e usa o titular do token", async t => {
    const { updateMany } = prisma.categoria;
    const atualizar = t.mock.fn(async (_args: Prisma.CategoriaUpdateManyArgs) => ({ count: 1 }));
    Object.assign(prisma.categoria, { updateMany: atualizar });
    t.after(() => { Object.assign(prisma.categoria, { updateMany }); });

    const invalida = await requisitar({ method: "PATCH", url: "/categorias/0/arquivar" });
    assert.equal(invalida.statusCode, 400);
    assert.equal(invalida.json().erros[0].campo, "id");
    assert.equal(atualizar.mock.callCount(), 0);
    const arquivar = () => requisitar({ method: "PATCH", url: "/categorias/2/arquivar" }, 8);
    const resposta = await arquivar();
    assert.equal(resposta.statusCode, 204);
    assert.equal(resposta.body, "");
    assert.deepEqual(atualizar.mock.calls[0].arguments, [{ where: { id: 2, usuarioId: 8 }, data: { arquivada: true } }]);
    atualizar.mock.mockImplementation(async () => ({ count: 0 }));
    assert.equal((await arquivar()).statusCode, 404);
});
