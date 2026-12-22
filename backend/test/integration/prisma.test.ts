import assert from "node:assert/strict";
import { app, cadastrarCategoria, testeComBanco } from "./helpers.ts";

testeComBanco("Prisma lê a movimentação e a categoria cadastradas pela API", async () => {
    const categoria = await cadastrarCategoria("Alimentação");
    const resposta = await app.inject({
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
    try {
        const registro = await prisma.movimentacao.findUniqueOrThrow({
            where: { id },
            include: { categoria: true }
        });
        assert.deepEqual(registro.categoria, categoria);
        assert.equal(registro.categoriaId, categoria.id);
        assert.equal(registro.nome, "Mercado");
        assert.equal(registro.tipo, "despesa");
        assert.equal(registro.valor.toFixed(2), "35.50");
        assert.equal(registro.data.toISOString().slice(0, 10), "2024-02-29");
    } finally {
        await prisma.$disconnect();
    }
});
