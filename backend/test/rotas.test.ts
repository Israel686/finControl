import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import "./ambienteSimulado.ts";
import { app } from "../src/app.ts";
import pool from "../src/dataBase/db.ts";
import { prisma } from "../src/dataBase/prisma.ts";
import { Prisma, type Categoria, type Movimentacao } from "../src/generated/prisma/client.ts";
import type { DadosCategoria } from "../src/schemas/categoriasSchema.ts";
import type { DadosMovimentacao } from "../src/schemas/movimentacoesSchema.ts";

after(() => app.close());

const dados: DadosMovimentacao = {
    nome: "Mercado",
    tipo: "despesa",
    valor: 35,
    data: "2026-11-05",
    categoria_id: 2
};

// O pg devolve NUMERIC como texto e DATE como Date. O Fastify serializa a data.
const registro = {
    ...dados,
    id: 10,
    valor: "35.00",
    data: new Date(2026, 10, 5)
};
const movimentacaoJSON = { ...registro, data: registro.data.toISOString() };
const registroPrisma: Movimentacao = {
    id: registro.id, nome: dados.nome, tipo: dados.tipo, valor: new Prisma.Decimal(dados.valor),
    data: new Date(dados.data), categoriaId: dados.categoria_id
};

function simularListagem(t: TestContext, registros: Movimentacao[] = []) {
    const { findMany } = prisma.movimentacao;
    const listar = t.mock.fn(async () => registros);
    Object.assign(prisma.movimentacao, { findMany: listar });
    t.after(() => { Object.assign(prisma.movimentacao, { findMany }); });
    return listar;
}

function simularCategorias(t: TestContext) {
    // O Prisma cria os métodos dinamicamente, por isso t.mock.method não os encontra.
    const { findMany, create } = prisma.categoria;
    const listar = t.mock.fn(async (): Promise<Categoria[]> => []);
    const criar = t.mock.fn(async ({ data }: { data: DadosCategoria }) => ({
        id: 2, nome: data.nome
    }));

    Object.assign(prisma.categoria, { findMany: listar, create: criar });
    t.after(() => {
        Object.assign(prisma.categoria, { findMany, create });
    });
    return { listar, criar };
}

function simularCategoriaExistente(t: TestContext, operacao: "INSERT" | "UPDATE", linhas: typeof registro[]) {
    return t.mock.method(pool, "query", async (sql: string, valores: unknown[]) => {
        if (sql.startsWith("SELECT")) {
            assert.deepEqual(valores, [dados.categoria_id]);
            return { rows: [{ id: dados.categoria_id }] };
        }
        assert.ok(sql.startsWith(operacao));
        return { rows: linhas };
    });
}

test("listagens vazias retornam 200 e um array vazio", async (t) => {
    const { listar } = simularCategorias(t);
    simularListagem(t);
    for (const url of ["/categorias", "/movimentacoes"]) {
        const resposta = await app.inject({ method: "GET", url });
        assert.equal(resposta.statusCode, 200);
        assert.deepEqual(resposta.json(), []);
    }
    assert.equal(listar.mock.callCount(), 1);
});

test("falha inesperada do banco retorna 500 sem expor detalhes internos", async (t) => {
    simularListagem(t).mock.mockImplementation(async () => {
        throw Object.assign(new Error("Falha interna em SELECT * FROM movimentacoes"), {
            code: "42P01",
            detail: "Informação privada do banco"
        });
    });

    const resposta = await app.inject({ method: "GET", url: "/movimentacoes" });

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

    const resposta = await app.inject({ method: "GET", url: "/categorias" });
    assert.equal(listar.mock.callCount(), 1);
    assert.equal(resposta.statusCode, 500);
    assert.deepEqual(resposta.json(), {
        statusCode: 500,
        mensagem: "Erro interno do servidor"
    });
});

test("JSON malformado retorna 400 antes de chegar ao controller", async (t) => {
    const consulta = t.mock.method(pool, "query", async () => ({ rows: [] }));
    const resposta = await app.inject({
        method: "POST", url: "/movimentacoes",
        headers: { "content-type": "application/json" },
        payload: '{"nome":'
    });

    assert.equal(resposta.statusCode, 400);
    assert.equal(resposta.json().code, "FST_ERR_CTP_INVALID_JSON_BODY");
    assert.equal(consulta.mock.callCount(), 0);
});

test("tipo de conteúdo não suportado preserva o 415 do Fastify", async (t) => {
    const { criar } = simularCategorias(t);
    const resposta = await app.inject({
        method: "POST", url: "/categorias",
        headers: { "content-type": "application/xml" },
        payload: "<categoria/>"
    });

    assert.equal(resposta.statusCode, 415);
    assert.equal(resposta.json().code, "FST_ERR_CTP_INVALID_MEDIA_TYPE");
    assert.equal(criar.mock.callCount(), 0);
});

test("nome vazio e IDs inválidos retornam 400 sem consultar o banco", async (t) => {
    const { criar } = simularCategorias(t);
    const consulta = t.mock.method(pool, "query", async () => ({ rows: [] }));
    const categoria = await app.inject({
        method: "POST", url: "/categorias", payload: { nome: "   " }
    });
    assert.equal(categoria.statusCode, 400);
    assert.deepEqual(categoria.json(), {
        mensagem: "Informe o nome da categoria",
        erros: [{ campo: "nome", mensagem: "Informe o nome da categoria" }]
    });
    assert.equal(criar.mock.callCount(), 0);
    const excluir = await app.inject({ method: "DELETE", url: "/movimentacoes/abc" });
    assert.equal(excluir.statusCode, 400);
    const editar = await app.inject({ method: "PUT", url: "/movimentacoes/0", payload: dados });
    assert.equal(editar.statusCode, 400);
    assert.equal(consulta.mock.callCount(), 0);
});

test("POST de categorias identifica nome ausente, inválido ou longo sem consultar o banco", async (t) => {
    const { criar } = simularCategorias(t);
    for (const payload of [{}, { nome: 42 }, { nome: "  " }, { nome: "a".repeat(51) }]) {
        const resposta = await app.inject({ method: "POST", url: "/categorias", payload });
        assert.equal(resposta.statusCode, 400);
        assert.equal(resposta.json().erros[0].campo, "nome");
        assert.equal(resposta.json().mensagem, resposta.json().erros[0].mensagem);
    }
    assert.equal(criar.mock.callCount(), 0);
});

test("criar categoria remove espaços nas pontas e retorna 201", async (t) => {
    const { criar } = simularCategorias(t);
    const resposta = await app.inject({
        method: "POST", url: "/categorias", payload: { nome: "  Alimentação  " }
    });
    assert.equal(resposta.statusCode, 201);
    assert.deepEqual(resposta.json(), { id: 2, nome: "Alimentação" });
    assert.equal(criar.mock.callCount(), 1);
    assert.deepEqual(criar.mock.calls[0].arguments, [{ data: { nome: "Alimentação" } }]);
});

test("listar movimentações retorna todos os registros com valor e data serializados", async (t) => {
    const outra = { ...registroPrisma, id: 11, nome: "Transporte", valor: new Prisma.Decimal("12.50") };
    simularListagem(t, [registroPrisma, outra]);

    const resposta = await app.inject({ method: "GET", url: "/movimentacoes" });

    assert.equal(resposta.statusCode, 200);
    assert.deepEqual(resposta.json(), [
        movimentacaoJSON,
        { ...movimentacaoJSON, id: 11, nome: "Transporte", valor: "12.50" }
    ]);
});

test("criar movimentação com categoria existente retorna 201 e o registro criado", async (t) => {
    const consulta = simularCategoriaExistente(t, "INSERT", [registro]);

    const resposta = await app.inject({
        method: "POST", url: "/movimentacoes", payload: { ...dados, nome: "  Mercado  " }
    });

    assert.equal(resposta.statusCode, 201);
    assert.deepEqual(resposta.json(), movimentacaoJSON);
    assert.equal(consulta.mock.callCount(), 2);
    assert.deepEqual(consulta.mock.calls[1].arguments[1], [
        dados.nome, dados.valor, dados.tipo, dados.data, dados.categoria_id
    ]);
});

test("POST rejeita campos inválidos antes de consultar a categoria", async (t) => {
    const consulta = t.mock.method(pool, "query", async () => ({ rows: [] }));
    const casos = [
        { valor: -10 }, { valor: 0 }, { valor: "35" }, { valor: 0.001 },
        { valor: 10_000_000_000 }, { nome: "  " }, { nome: "a".repeat(51) },
        { tipo: "outro" }, { data: "2026-02-30" }, { data: undefined },
        { categoria_id: 0 }, { categoria_id: 1.5 }, { categoria_id: 2147483648 }
    ];

    for (const invalido of casos) {
        const resposta = await app.inject({
            method: "POST", url: "/movimentacoes", payload: { ...dados, ...invalido }
        });
        assert.equal(resposta.statusCode, 400, JSON.stringify(invalido));
        assert.equal(resposta.json().erros[0].campo, Object.keys(invalido)[0]);
    }
    assert.equal(consulta.mock.callCount(), 0);
});

test("categoria inexistente impede a criação da movimentação", async (t) => {
    const consulta = t.mock.method(pool, "query", async () => ({ rows: [] }));
    const resposta = await app.inject({ method: "POST", url: "/movimentacoes", payload: dados });
    assert.equal(resposta.statusCode, 404);
    assert.deepEqual(resposta.json(), {
        statusCode: 404,
        error: "Not Found",
        message: "Categoria não cadastrada"
    });
    assert.equal(consulta.mock.callCount(), 1);
});

test("PUT e DELETE rejeitam IDs fora do formato ou do limite da coluna", async (t) => {
    const consulta = t.mock.method(pool, "query", async () => ({ rows: [] }));
    for (const id of ["1e2", "0x10", "1.5", "-1", "2147483648"]) {
        const url = `/movimentacoes/${id}`;
        for (const method of ["PUT", "DELETE"] as const) {
            const resposta = await app.inject({ method, url, payload: method === "PUT" ? dados : undefined });
            assert.equal(resposta.statusCode, 400);
            assert.equal(resposta.json().erros[0].campo, "id");
        }
    }
    assert.equal(consulta.mock.callCount(), 0);
});

test("PUT informa todos os campos inválidos e exige a movimentação completa", async (t) => {
    const consulta = t.mock.method(pool, "query", async () => ({ rows: [] }));
    const resposta = await app.inject({
        method: "PUT", url: "/movimentacoes/10",
        payload: { nome: "  ", valor: -1, tipo: "receita", categoria_id: 2 }
    });
    assert.equal(resposta.statusCode, 400);
    const campos = resposta.json().erros.map((erro: { campo: string }) => erro.campo);
    assert.deepEqual(campos.sort(), ["data", "nome", "valor"]);
    assert.equal(consulta.mock.callCount(), 0);
});

test("atualização usa o ID numérico da URL mesmo se o corpo contiver outro ID", async (t) => {
    t.mock.method(pool, "query", async (sql: string, valores: unknown[]) => {
        if (sql.startsWith("SELECT")) return { rows: [{ id: 2 }] };
        assert.equal(valores[0], "Salário");
        return { rows: [{ ...dados, id: valores.at(-1) }] };
    });
    const resposta = await app.inject({
        method: "PUT", url: "/movimentacoes/10",
        payload: { ...dados, nome: "  Salário  ", tipo: "receita", id: 99 }
    });
    assert.equal(resposta.statusCode, 200);
    assert.equal(resposta.json().id, 10);
});

test("atualizar movimentação inexistente com categoria válida retorna 404", async (t) => {
    const consulta = simularCategoriaExistente(t, "UPDATE", []);

    const resposta = await app.inject({
        method: "PUT", url: "/movimentacoes/10", payload: dados
    });

    assert.equal(resposta.statusCode, 404);
    assert.equal(resposta.json().message, "Movimentação não encontrada");
    assert.equal(consulta.mock.callCount(), 2);
});

test("excluir movimentação pelo ID da URL retorna 200 e o registro removido", async (t) => {
    const consulta = t.mock.method(pool, "query", async (sql: string, valores: unknown[]) => {
        assert.ok(sql.startsWith("DELETE"));
        assert.deepEqual(valores, [registro.id]);
        return { rows: [registro] };
    });

    const resposta = await app.inject({ method: "DELETE", url: "/movimentacoes/10" });

    assert.equal(resposta.statusCode, 200);
    assert.deepEqual(resposta.json(), movimentacaoJSON);
    assert.equal(consulta.mock.callCount(), 1);
});

test("excluir movimentação inexistente retorna 404", async (t) => {
    t.mock.method(pool, "query", async () => ({ rows: [] }));
    const resposta = await app.inject({ method: "DELETE", url: "/movimentacoes/10" });
    assert.equal(resposta.statusCode, 404);
    assert.equal(resposta.json().message, "Movimentação não encontrada");
});
