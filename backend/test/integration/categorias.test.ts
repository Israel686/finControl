import assert from "node:assert/strict";
import { app, cadastrarCategoria, pool, testeComBanco } from "./helpers.ts";

testeComBanco("POST e GET de categorias preservam o nome sem espaços nas pontas", async () => {
    const categoria = await cadastrarCategoria("  Alimentação  ");
    assert.equal(categoria.nome, "Alimentação");

    const gravadas = await pool.query("SELECT id, nome FROM categorias");
    assert.deepEqual(gravadas.rows, [categoria]);

    const lista = await app.inject({ method: "GET", url: "/categorias" });
    assert.equal(lista.statusCode, 200);
    assert.deepEqual(lista.json(), [categoria]);
});

testeComBanco("nome inválido retorna 400 e não grava categoria", async () => {
    const resposta = await app.inject({
        method: "POST", url: "/categorias", payload: { nome: "   " }
    });
    assert.equal(resposta.statusCode, 400);
    assert.equal(resposta.json().erros[0].campo, "nome");

    const gravadas = await pool.query("SELECT id FROM categorias");
    assert.equal(gravadas.rowCount, 0);
});
