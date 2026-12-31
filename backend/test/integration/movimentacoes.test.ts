import assert from "node:assert/strict";
import type { DadosMovimentacao } from "../../src/schemas/movimentacoesSchema.ts";
import { criarSessao, pool, testeComBanco, type SessaoTeste } from "./helpers.ts";

const despesa = {
    nome: "Mercado",
    tipo: "despesa",
    valor: 35.50,
    data: "2026-11-05"
} as const;

type MovimentoJSON = Omit<DadosMovimentacao, "valor"> & { id: number; valor: string };

async function cadastrarMovimentacao(sessao: SessaoTeste, dados: DadosMovimentacao) {
    const resposta = await sessao.requisitar({
        method: "POST", url: "/movimentacoes", payload: dados
    });
    assert.equal(resposta.statusCode, 201);
    const registro = resposta.json<MovimentoJSON>();
    assert.ok(Number.isInteger(registro.id) && registro.id > 0);
    return registro;
}

async function listarMovimentacoes(sessao: SessaoTeste) {
    const resposta = await sessao.requisitar({ method: "GET", url: "/movimentacoes" });
    assert.equal(resposta.statusCode, 200);
    return resposta.json<MovimentoJSON[]>();
}

testeComBanco("GET preserva o formato de uma movimentação já existente no banco", async () => {
    const sessao = await criarSessao();
    const categoria = await sessao.cadastrarCategoria("Alimentação");
    const { rows } = await pool.query<{ id: number }>(
        `INSERT INTO movimentacoes (nome, valor, tipo, data, categoria_id, usuario_id)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        ["Mercado", "9999999999.90", "despesa", "2024-02-29", categoria.id, sessao.id]
    );
    assert.deepEqual(await listarMovimentacoes(sessao), [{
        id: rows[0].id, nome: "Mercado", valor: "9999999999.90", tipo: "despesa",
        data: new Date(2024, 1, 29).toISOString(), categoria_id: categoria.id
    }]);
});

testeComBanco("PUT e DELETE com movimentação inexistente retornam 404", async () => {
    const sessao = await criarSessao();
    const categoria = await sessao.cadastrarCategoria("Alimentação");
    for (const method of ["PUT", "DELETE"] as const) {
        const resposta = await sessao.requisitar({
            method, url: "/movimentacoes/1",
            payload: method === "PUT" ? { ...despesa, categoria_id: categoria.id } : undefined
        });
        assert.equal(resposta.statusCode, 404);
        assert.equal(resposta.json().message, "Movimentação não encontrada");
    }
});

testeComBanco("cria receita e despesa, altera e exclui somente a despesa", async () => {
    const sessao = await criarSessao();
    const mercado = await sessao.cadastrarCategoria("Alimentação");
    const trabalho = await sessao.cadastrarCategoria("Trabalho");
    const compra = await cadastrarMovimentacao(sessao, { ...despesa, categoria_id: mercado.id });
    const salario = await cadastrarMovimentacao(sessao, {
        nome: "Salário", tipo: "receita", valor: 2000,
        data: "2026-11-01", categoria_id: trabalho.id
    });
    assert.notEqual(compra.id, salario.id);
    assert.equal(compra.tipo, "despesa");
    assert.equal(salario.tipo, "receita");
    assert.equal(salario.valor, "2000.00");
    assert.equal(salario.categoria_id, trabalho.id);
    assert.deepEqual((await listarMovimentacoes(sessao)).sort((a, b) => a.id - b.id), [compra, salario]);

    const url = `/movimentacoes/${compra.id}`;
    const edicao = await sessao.requisitar({
        method: "PUT", url,
        payload: { ...despesa, nome: "Almoço", valor: 42.90, categoria_id: mercado.id, id: salario.id }
    });
    assert.equal(edicao.statusCode, 200);
    const atualizada = { ...compra, nome: "Almoço", valor: "42.90" };
    assert.deepEqual(edicao.json(), atualizada);
    assert.deepEqual((await listarMovimentacoes(sessao)).sort((a, b) => a.id - b.id), [atualizada, salario]);

    const exclusao = await sessao.requisitar({ method: "DELETE", url });
    assert.equal(exclusao.statusCode, 200);
    assert.deepEqual(exclusao.json(), atualizada);
    assert.deepEqual(await listarMovimentacoes(sessao), [salario]);
    const restantes = await pool.query("SELECT id FROM movimentacoes");
    assert.deepEqual(restantes.rows, [{ id: salario.id }]);
});

testeComBanco("POST com categoria inexistente retorna 404 e não grava a movimentação", async () => {
    const sessao = await criarSessao();
    const resposta = await sessao.requisitar({
        method: "POST", url: "/movimentacoes", payload: { ...despesa, categoria_id: 1 }
    });
    assert.equal(resposta.statusCode, 404);
    assert.equal(resposta.json().message, "Categoria não cadastrada");
    assert.deepEqual(await listarMovimentacoes(sessao), []);
});

testeComBanco("PUT com categoria inexistente retorna 404 e preserva o registro original", async () => {
    const sessao = await criarSessao();
    const categoria = await sessao.cadastrarCategoria("Alimentação");
    const compra = await cadastrarMovimentacao(sessao, { ...despesa, categoria_id: categoria.id });
    const resposta = await sessao.requisitar({
        method: "PUT", url: `/movimentacoes/${compra.id}`,
        payload: { ...despesa, valor: 100, categoria_id: categoria.id + 1 }
    });
    assert.equal(resposta.statusCode, 404);
    assert.equal(resposta.json().message, "Categoria não cadastrada");
    assert.deepEqual(await listarMovimentacoes(sessao), [compra]);
});

testeComBanco("preserva centavos e o último dia de fevereiro de um ano bissexto", async () => {
    const sessao = await criarSessao();
    const categoria = await sessao.cadastrarCategoria("Alimentação");
    const compra = await cadastrarMovimentacao(sessao, {
        ...despesa, valor: 0.29, data: "2024-02-29", categoria_id: categoria.id
    });

    // DATE é lido à meia-noite local pelo pg e serializado em UTC pelo Fastify.
    assert.equal(compra.data, new Date(2024, 1, 29).toISOString());
    assert.equal(compra.valor, "0.29");
    const gravado = await pool.query(
        "SELECT valor, to_char(data, 'YYYY-MM-DD') AS dia FROM movimentacoes WHERE id = $1",
        [compra.id]
    );
    assert.deepEqual(gravado.rows, [{ valor: "0.29", dia: "2024-02-29" }]);
    assert.deepEqual(await listarMovimentacoes(sessao), [compra]);
});

testeComBanco("o PostgreSQL rejeita uma categoria inexistente mesmo sem passar pelo serviço", async () => {
    const sessao = await criarSessao();
    await assert.rejects(
        pool.query(
            `INSERT INTO movimentacoes (nome, valor, tipo, data, categoria_id)
             VALUES ($1, $2, $3, $4, $5)`,
            [despesa.nome, despesa.valor, despesa.tipo, despesa.data, 1]
        ),
        { code: "23503", constraint: "movimentacoes_categoria_id_fkey" }
    );
    assert.deepEqual(await listarMovimentacoes(sessao), []);
});
