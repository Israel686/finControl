import assert from "node:assert/strict";
import { after, test } from "node:test";
import { app } from "../src/app.ts";
import pool from "../src/dataBase/db.ts";

after(async () => {
    await app.close();
    await pool.end();
});

const dados = {
    nome: "Mercado",
    tipo: "despesa",
    valor: 35,
    data: "2026-11-05",
    categoria_id: 2
};

test("listagens vazias retornam 200 e um array vazio", async (t) => {
    t.mock.method(pool, "query", async () => ({ rows: [] }));
    for (const url of ["/categorias", "/movimentacoes"]) {
        const resposta = await app.inject({ method: "GET", url });
        assert.equal(resposta.statusCode, 200);
        assert.deepEqual(resposta.json(), []);
    }
});

test("nome vazio e IDs inválidos retornam 400 sem consultar o banco", async (t) => {
    const consulta = t.mock.method(pool, "query", async () => ({ rows: [] }));
    const categoria = await app.inject({
        method: "POST", url: "/categorias", payload: { nome: "   " }
    });
    assert.equal(categoria.statusCode, 400);
    const excluir = await app.inject({ method: "DELETE", url: "/movimentacoes/abc" });
    assert.equal(excluir.statusCode, 400);
    const editar = await app.inject({ method: "PUT", url: "/movimentacoes/0", payload: dados });
    assert.equal(editar.statusCode, 400);
    assert.equal(consulta.mock.callCount(), 0);
});

test("criar categoria remove espaços nas pontas e retorna 201", async (t) => {
    t.mock.method(pool, "query", async (_sql: string, valores: string[]) => ({
        rows: [{ id: 2, nome: valores[0] }]
    }));
    const resposta = await app.inject({
        method: "POST", url: "/categorias", payload: { nome: "  Alimentação  " }
    });
    assert.equal(resposta.statusCode, 201);
    assert.deepEqual(resposta.json(), { id: 2, nome: "Alimentação" });
});

test("categoria inexistente impede a criação da movimentação", async (t) => {
    const consulta = t.mock.method(pool, "query", async () => ({ rows: [] }));
    const resposta = await app.inject({ method: "POST", url: "/movimentacoes", payload: dados });
    assert.equal(resposta.statusCode, 404);
    assert.equal(resposta.json().message, "Categoria não cadastrada");
    assert.equal(consulta.mock.callCount(), 1);
});

test("atualização usa o ID numérico da URL mesmo se o corpo contiver outro ID", async (t) => {
    t.mock.method(pool, "query", async (sql: string, valores: unknown[]) => {
        if (sql.startsWith("SELECT")) return { rows: [{ id: 2 }] };
        return { rows: [{ ...dados, id: valores.at(-1) }] };
    });
    const resposta = await app.inject({
        method: "PUT", url: "/movimentacoes/10", payload: { ...dados, id: 99 }
    });
    assert.equal(resposta.statusCode, 200);
    assert.equal(resposta.json().id, 10);
});

test("excluir movimentação inexistente retorna 404", async (t) => {
    t.mock.method(pool, "query", async () => ({ rows: [] }));
    const resposta = await app.inject({ method: "DELETE", url: "/movimentacoes/10" });
    assert.equal(resposta.statusCode, 404);
    assert.equal(resposta.json().message, "Movimentação não encontrada");
});
