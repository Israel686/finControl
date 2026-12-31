import assert from "node:assert/strict";
import { criarSessao, pool, testeComBanco } from "./helpers.ts";

testeComBanco("POST e GET de categorias preservam o nome sem espaços nas pontas", async () => {
    const sessao = await criarSessao();
    const categoria = await sessao.cadastrarCategoria("  Alimentação  ");
    assert.equal(categoria.nome, "Alimentação");

    const gravadas = await pool.query("SELECT id, nome FROM categorias");
    assert.deepEqual(gravadas.rows, [categoria]);

    const lista = await sessao.requisitar({ method: "GET", url: "/categorias" });
    assert.equal(lista.statusCode, 200);
    assert.deepEqual(lista.json(), [categoria]);
});

testeComBanco("GET lista as categorias existentes e as criadas pela API nos limites de tamanho", async () => {
    const sessao = await criarSessao();
    const existente = await pool.query<{ id: number; nome: string }>(
        "INSERT INTO categorias (nome, usuario_id) VALUES ($1, $2) RETURNING id, nome",
        ["Transporte", sessao.id]
    );
    const curta = await sessao.cadastrarCategoria(" A ");
    const nome = "a".repeat(50);
    const longa = await sessao.cadastrarCategoria(`  ${nome}  `);
    assert.equal(curta.nome, "A");
    assert.equal(longa.nome, nome);

    const resposta = await sessao.requisitar({ method: "GET", url: "/categorias" });
    assert.equal(resposta.statusCode, 200);
    const lista = resposta.json<{ id: number; nome: string }[]>();
    assert.deepEqual(lista.sort((a, b) => a.id - b.id), [existente.rows[0], curta, longa]);
});

testeComBanco("nome vazio ou acima de 50 caracteres retorna 400 e não grava categoria", async () => {
    const sessao = await criarSessao();
    for (const nome of ["   ", "a".repeat(51)]) {
        const resposta = await sessao.requisitar({
            method: "POST", url: "/categorias", payload: { nome }
        });
        assert.equal(resposta.statusCode, 400);
        assert.equal(resposta.json().erros[0].campo, "nome");
    }

    const gravadas = await pool.query("SELECT id FROM categorias");
    assert.equal(gravadas.rowCount, 0);
});
