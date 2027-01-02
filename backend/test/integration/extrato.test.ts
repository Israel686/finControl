import assert from "node:assert/strict";
import { criarSessao, pool, testeComBanco, type SessaoTeste } from "./helpers.ts";

async function lancar(sessao: SessaoTeste, categoria_id: number, data: string, tipo = "despesa") {
    const resposta = await sessao.requisitar({ method: "POST", url: "/movimentacoes",
        payload: { nome: "Teste", valor: 12.50, tipo, data, categoria_id }
    });
    assert.equal(resposta.statusCode, 201);
    return resposta.json<{ id: number }>().id;
}

async function idsDoExtrato(sessao: SessaoTeste, query = "") {
    const resposta = await sessao.requisitar({ method: "GET", url: "/movimentacoes" + query });
    assert.equal(resposta.statusCode, 200);
    return resposta.json<{ id: number }[]>().map(linha => linha.id);
}

testeComBanco("extrato combina período, categoria e tipo sem perder histórico nem misturar titulares", async () => {
    const ana = await criarSessao();
    const bruno = await criarSessao("Bruno");
    const mercado = await ana.cadastrarCategoria("Mercado");
    const outra = await ana.cadastrarCategoria("Outra");
    const mercadoBruno = await bruno.cadastrarCategoria("Mercado");
    const fim1 = await lancar(ana, mercado.id, "2026-11-30");
    const inicio = await lancar(ana, mercado.id, "2026-11-01");
    const fim2 = await lancar(ana, mercado.id, "2026-11-30");
    const receita = await lancar(ana, mercado.id, "2026-11-10", "receita");
    const transporte = await lancar(ana, outra.id, "2026-11-05");
    await lancar(ana, mercado.id, "2026-10-31");
    await lancar(ana, mercado.id, "2026-12-01");
    const alheio = await lancar(bruno, mercadoBruno.id, "2026-11-30");
    await pool.query(`INSERT INTO movimentacoes (nome, valor, tipo, data, categoria_id)
        VALUES ('Origem pendente', 12.50, 'despesa', '2026-11-30', $1)`, [mercado.id]);
    const arquivar = await ana.requisitar({ method: "PATCH", url: `/categorias/${mercado.id}/arquivar` });
    assert.equal(arquivar.statusCode, 204);

    const novembro = "?inicio=2026-11-01&fim=2026-11-30";
    assert.deepEqual(await idsDoExtrato(ana, novembro), [fim2, fim1, receita, transporte, inicio]);
    assert.deepEqual(await idsDoExtrato(bruno, novembro), [alheio]);
    assert.deepEqual(await idsDoExtrato(ana, `?categoria_id=${mercadoBruno.id}`), []);
    assert.deepEqual(await idsDoExtrato(ana, "?inicio=2026-11-30&fim=2026-11-30"), [fim2, fim1]);
    const filtro = novembro + `&categoria_id=${mercado.id}&tipo=despesa`;
    assert.deepEqual(await idsDoExtrato(ana, filtro), [fim2, fim1, inicio]);
    for (const [i, id] of [fim2, fim1, inicio].entries()) {
        assert.deepEqual(await idsDoExtrato(ana, filtro + `&pagina=${i + 1}&limite=1`), [id]);
    }
    assert.deepEqual(await idsDoExtrato(ana, filtro + "&pagina=4&limite=1"), []);
});

testeComBanco("sem paginação o extrato inclui todos os resultados mesmo acima do limite padrão", async () => {
    const ana = await criarSessao();
    const categoria = await ana.cadastrarCategoria("Teste");
    await pool.query(`INSERT INTO movimentacoes (nome, valor, tipo, data, categoria_id, usuario_id)
        SELECT 'Feira', 8.50, 'despesa', '2026-11-01', $1, $2 FROM generate_series(1, 21)`,
        [categoria.id, ana.id]);
    const todos = await idsDoExtrato(ana);
    assert.equal(todos.length, 21);
    assert.deepEqual(await idsDoExtrato(ana, "?pagina=1"), todos.slice(0, 20));
    assert.deepEqual(await idsDoExtrato(ana, "?pagina=2"), todos.slice(20));
    assert.deepEqual(await idsDoExtrato(ana, "?limite=3"), todos.slice(0, 3));
    assert.deepEqual(await idsDoExtrato(ana, "?pagina=2147483647&limite=100"), []);
});
