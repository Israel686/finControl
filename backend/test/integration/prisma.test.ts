import assert from "node:assert/strict";
import { criarSessao, testeComBanco } from "./helpers.ts";

testeComBanco("Prisma lê a movimentação e a categoria cadastradas pela API", async () => {
    const sessao = await criarSessao();
    const categoria = await sessao.cadastrarCategoria("Alimentação");
    const resposta = await sessao.requisitar({
        method: "POST",
        url: "/movimentacoes",
        payload: {
            nome: "Mercado", tipo: "despesa", valor: 35.50,
            data: "2024-02-29", categoria_id: categoria.id
        }
    });
    assert.equal(resposta.statusCode, 201);
    const { id } = resposta.json<{ id: number }>();

    // Carregue o cliente somente depois de confirmar o destino do pool.
    const { prisma } = await import("../../src/dataBase/prisma.ts");
    const registro = await prisma.movimentacao.findUniqueOrThrow({
        where: { id },
        include: { categoria: true }
    });
    assert.deepEqual(registro.categoria, { ...categoria, usuarioId: sessao.id, arquivada: false });
    assert.equal(registro.usuarioId, sessao.id);
    assert.equal(registro.categoriaId, categoria.id);
    assert.equal(registro.nome, "Mercado");
    assert.equal(registro.tipo, "despesa");
    assert.equal(registro.valor.toFixed(2), "35.50");
    assert.equal(registro.data.toISOString().slice(0, 10), "2024-02-29");
});
