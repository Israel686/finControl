import assert from "node:assert/strict";
import { pool, testeComBanco } from "./helpers.ts";

const dados = {
    nome: "Ana",
    email: "ana@example.test",
    senhaHash: "hash-ficticio-para-teste"
};

testeComBanco("o Prisma cria um usuário com ID e datas automáticas", async () => {
    const { prisma } = await import("../../src/dataBase/prisma.ts");
    const usuario = await prisma.usuario.create({ data: dados });

    assert.ok(Number.isInteger(usuario.id) && usuario.id > 0);
    assert.ok(Number.isFinite(usuario.criadoEm.getTime()));
    assert.ok(Number.isFinite(usuario.atualizadoEm.getTime()));

    const gravado = await pool.query(
        "SELECT nome, email, senha_hash FROM public.usuarios WHERE id = $1",
        [usuario.id]
    );
    assert.deepEqual(gravado.rows, [{
        nome: dados.nome, email: dados.email, senha_hash: dados.senhaHash
    }]);
});

testeComBanco("e-mail duplicado é rejeitado e o usuário original permanece intacto", async () => {
    const { prisma } = await import("../../src/dataBase/prisma.ts");
    const original = await prisma.usuario.create({ data: dados });

    await assert.rejects(
        prisma.usuario.create({ data: { ...dados, nome: "Bruno", senhaHash: "outro-hash-ficticio" } }),
        { code: "P2002" }
    );
    assert.deepEqual(await prisma.usuario.findMany(), [original]);
});
