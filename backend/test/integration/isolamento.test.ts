import assert from "node:assert/strict";
import { criarSessao, pool, testeComBanco } from "./helpers.ts";

testeComBanco("as duas contas só podem consultar e modificar os próprios lançamentos", async () => {
    const ana = await criarSessao("Ana");
    const bruno = await criarSessao("Bruno");
    const categoriaAna = await ana.cadastrarCategoria("Mercado");
    const categoriaBruno = await bruno.cadastrarCategoria("Mercado");
    const dados = { nome: "Compra", tipo: "despesa", valor: 32.50, data: "2024-02-29" };
    const dadosAna = { ...dados, categoria_id: categoriaAna.id };
    const dadosBruno = { ...dados, categoria_id: categoriaBruno.id };
    const compraAna = await ana.requisitar({ method: "POST", url: "/movimentacoes", payload: dadosAna });
    const compraBruno = await bruno.requisitar({ method: "POST", url: "/movimentacoes", payload: dadosBruno });
    assert.equal(compraAna.statusCode, 201);
    assert.equal(compraBruno.statusCode, 201);

    const { rows: [pendente] } = await pool.query<{ id: number }>(
        "INSERT INTO categorias (nome) VALUES ($1) RETURNING id", ["Origem pendente"]
    );
    const { rows: [legado] } = await pool.query<{ id: number }>(
        `INSERT INTO movimentacoes (nome, tipo, valor, data, categoria_id)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        ["Antiga", "receita", "13.01", "2024-01-02", pendente.id]
    );

    const idAna = compraAna.json<{ id: number }>().id;
    const idBruno = compraBruno.json<{ id: number }>().id;
    for (const id of [idAna, legado.id]) {
        const url = `/movimentacoes/${id}`;
        const edicao = await bruno.requisitar({ method: "PUT", url, payload: { ...dadosBruno, valor: 99 } });
        const exclusao = await bruno.requisitar({ method: "DELETE", url });
        for (const resposta of [edicao, exclusao]) {
            assert.equal(resposta.statusCode, 404);
            assert.equal(resposta.json().message, "Movimentação não encontrada");
        }
    }
    for (const categoria_id of [categoriaAna.id, pendente.id]) {
        const payload = { ...dadosBruno, categoria_id };
        const criacao = await bruno.requisitar({ method: "POST", url: "/movimentacoes", payload });
        const edicao = await bruno.requisitar({ method: "PUT", url: `/movimentacoes/${idBruno}`, payload });
        for (const resposta of [criacao, edicao]) {
            assert.equal(resposta.statusCode, 404);
            assert.equal(resposta.json().message, "Categoria não cadastrada");
        }
    }

    for (const [sessao, categoria, compra] of [
        [ana, categoriaAna, compraAna], [bruno, categoriaBruno, compraBruno]
    ] as const) {
        const categorias = await sessao.requisitar({ method: "GET", url: "/categorias" });
        const movimentos = await sessao.requisitar({ method: "GET", url: "/movimentacoes" });
        assert.equal(categorias.statusCode, 200);
        assert.equal(movimentos.statusCode, 200);
        assert.deepEqual(categorias.json(), [categoria]);
        assert.deepEqual(movimentos.json(), [compra.json()]);
    }
    const registros = await pool.query(
        "SELECT id, usuario_id, categoria_id, valor FROM movimentacoes ORDER BY id"
    );
    assert.deepEqual(registros.rows, [
        { id: idAna, usuario_id: ana.id, categoria_id: categoriaAna.id, valor: "32.50" },
        { id: idBruno, usuario_id: bruno.id, categoria_id: categoriaBruno.id, valor: "32.50" },
        { id: legado.id, usuario_id: null, categoria_id: pendente.id, valor: "13.01" }
    ]);
});
