import assert from "node:assert/strict";
import { scryptSync } from "node:crypto";
import { app, pool, testeComBanco } from "./helpers.ts";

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

testeComBanco("POST /usuarios preserva a senha informada e usa um sal diferente por conta", async () => {
    const senha = "  Minha frase de teste  ";
    const sais = new Set<string>();
    for (const email of ["ANA@example.test", "BIA@example.test"]) {
        const resposta = await app.inject({
            method: "POST", url: "/usuarios", payload: { nome: " Ana ", email: ` ${email} `, senha }
        });
        assert.equal(resposta.statusCode, 201);
        const { rows: [usuario] } = await pool.query<{ id: number; senha_hash: string }>(
            "SELECT id, senha_hash FROM usuarios WHERE email = $1", [email.toLowerCase()]
        );
        assert.deepEqual(resposta.json(), { id: usuario.id, nome: "Ana", email: email.toLowerCase() });
        const [algoritmo, N, r, p, sal, chave] = usuario.senha_hash.split("$");
        assert.deepEqual([algoritmo, N, r, p], ["scrypt", "32768", "8", "3"]);
        assert.match(sal, /^[0-9a-f]{32}$/);
        sais.add(sal);
        const esperada = scryptSync(senha, Buffer.from(sal, "hex"), 64, {
            N: Number(N), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024
        });
        assert.equal(chave, esperada.toString("hex"));
    }
    assert.equal(sais.size, 2);
});

testeComBanco("cadastros simultâneos com o mesmo e-mail normalizado retornam 201 e 409", async () => {
    const respostas = await Promise.all([" ANA@example.test ", "ana@example.test"].map(email =>
        app.inject({ method: "POST", url: "/usuarios", payload: {
            nome: "Ana", email, senha: "Uma senha fictícia"
        } })
    ));
    const [sucesso, conflito] = respostas.sort((a, b) => a.statusCode - b.statusCode);
    assert.equal(sucesso.statusCode, 201);
    assert.equal(conflito.statusCode, 409);
    assert.deepEqual(conflito.json(), {
        statusCode: 409, error: "Conflict", message: "E-mail já cadastrado"
    });
    const { rows } = await pool.query("SELECT id, nome, email FROM usuarios");
    assert.deepEqual(rows, [sucesso.json()]);
});
