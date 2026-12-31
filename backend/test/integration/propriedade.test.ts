import assert from "node:assert/strict";
import { criarSessao, pool, testeComBanco } from "./helpers.ts";

testeComBanco("as criações e a edição usam somente o proprietário da sessão", async () => {
    const { prisma } = await import("../../src/dataBase/prisma.ts");
    const ana = await criarSessao("Ana");
    const bruno = await criarSessao("Bruno");
    const donoInformado = { usuarioId: bruno.id, usuario_id: bruno.id };
    const categoria = await ana.requisitar({
        method: "POST", url: "/categorias", payload: { nome: "Mercado", ...donoInformado }
    });
    assert.equal(categoria.statusCode, 201);
    const { id: categoriaId } = categoria.json<{ id: number }>();
    const payload = {
        nome: "Feira", valor: 20, tipo: "despesa", data: "2024-02-29", categoria_id: categoriaId,
        ...donoInformado
    };
    const criada = await ana.requisitar({ method: "POST", url: "/movimentacoes", payload });
    assert.equal(criada.statusCode, 201);
    const { id } = criada.json<{ id: number }>();
    const edicao = await ana.requisitar({ method: "PUT", url: `/movimentacoes/${id}`, payload });
    assert.equal(edicao.statusCode, 200);
    assert.deepEqual(edicao.json(), criada.json());
    const gravada = await prisma.movimentacao.findUniqueOrThrow({ where: { id }, include: { categoria: true } });
    assert.equal(gravada.usuarioId, ana.id);
    assert.equal(gravada.categoria.usuarioId, ana.id);
    await assert.rejects(pool.query("INSERT INTO categorias (nome, usuario_id) VALUES ($1, 0)", ["Inválida"]),
        { code: "23503", constraint: "categorias_usuario_id_fkey" });
});

testeComBanco("uma movimentação com dono só aceita categorias do mesmo usuário", async () => {
    const { prisma } = await import("../../src/dataBase/prisma.ts");
    const contas = [];
    for (const nome of ["Ana", "Bruno"]) {
        const usuario = await prisma.usuario.create({ data: {
            nome, email: `${nome.toLowerCase()}@example.test`, senhaHash: "fictício"
        } });
        const categoria = await prisma.categoria.create({ data: { nome: "Mercado", usuarioId: usuario.id } });
        contas.push({ usuario, categoria });
    }
    const [ana, bruno] = contas;
    const dados = {
        nome: "Compra", tipo: "despesa", data: new Date("2024-02-29"), valor: "35.50",
        usuarioId: ana.usuario.id, categoriaId: ana.categoria.id
    };
    const compra = await prisma.movimentacao.create({ data: dados });
    const erroDePropriedade = { code: "23503", constraint: "movimentacoes_usuario_id_categoria_id_fkey" };
    await assert.rejects(pool.query(`
        INSERT INTO movimentacoes (nome, tipo, valor, data, usuario_id, categoria_id)
        VALUES ('Outra compra', 'despesa', 12, '2024-02-29', $1, $2)
    `, [ana.usuario.id, bruno.categoria.id]), erroDePropriedade);
    await assert.rejects(pool.query(
        "UPDATE movimentacoes SET categoria_id = $1 WHERE id = $2", [bruno.categoria.id, compra.id]
    ), erroDePropriedade);
    await assert.rejects(pool.query(
        "UPDATE categorias SET usuario_id = $1 WHERE id = $2", [bruno.usuario.id, ana.categoria.id]
    ), erroDePropriedade);
    const gravado = await prisma.movimentacao.findUniqueOrThrow({ where: { id: compra.id } });
    assert.equal(gravado.usuarioId, ana.usuario.id);
    assert.equal(gravado.categoriaId, ana.categoria.id);

});
