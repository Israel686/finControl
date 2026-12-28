import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import "./ambienteSimulado.ts";
import { app } from "../src/app.ts";
import { prisma } from "../src/dataBase/prisma.ts";
import type { Prisma } from "../src/generated/prisma/client.ts";

after(() => app.close());

const dados = { nome: " Ana ", email: " ANA@Example.test ", senha: "Uma senha de teste" };

function simularCriacao(t: TestContext) {
    const { create } = prisma.usuario;
    const criar = t.mock.fn(async ({ data }: Prisma.UsuarioCreateArgs) => ({
        id: 1, nome: data.nome, email: data.email
    }));
    Object.assign(prisma.usuario, { create: criar });
    t.after(() => { Object.assign(prisma.usuario, { create }); });
    return criar;
}

test("cadastro normaliza nome e e-mail e seleciona somente os campos públicos", async (t) => {
    const criar = simularCriacao(t);
    const resposta = await app.inject({
        method: "POST", url: "/usuarios",
        payload: { ...dados, id: 99, senhaHash: "valor fornecido pelo cliente" }
    });
    assert.equal(resposta.statusCode, 201);
    assert.deepEqual(resposta.json(), { id: 1, nome: "Ana", email: "ana@example.test" });
    const [{ data, select }] = criar.mock.calls[0].arguments;
    assert.deepEqual(select, { id: true, nome: true, email: true });
    assert.deepEqual(Object.keys(data).sort(), ["email", "nome", "senhaHash"]);
    assert.match(data.senhaHash, /^scrypt\$/);
    assert.ok(!data.senhaHash.includes(dados.senha));
});

test("cadastro inválido indica o campo sem enviar dados ao Prisma", async (t) => {
    const criar = simularCriacao(t);
    const casos = [
        { nome: " " }, { nome: "a".repeat(101) }, { nome: "A\0B" },
        { email: "ana" }, { email: "a".repeat(250) + "@x.test" },
        { senha: "a".repeat(14) }, { senha: "a".repeat(129) }, { senha: " ".repeat(15) },
        { senha: 123 }, { senha: undefined }
    ];
    for (const invalido of casos) {
        const resposta = await app.inject({
            method: "POST", url: "/usuarios", payload: { ...dados, ...invalido }
        });
        assert.equal(resposta.statusCode, 400);
        assert.equal(resposta.json().erros[0].campo, Object.keys(invalido)[0]);
    }
    assert.equal(criar.mock.callCount(), 0);
});

test("cadastro válido aceita os limites de comprimento da senha", async (t) => {
    simularCriacao(t);
    for (const tamanho of [15, 128]) {
        const resposta = await app.inject({
            method: "POST", url: "/usuarios", payload: { ...dados, senha: "🔑".repeat(tamanho) }
        });
        assert.equal(resposta.statusCode, 201);
    }
});

test("falha inesperada ao cadastrar recebe resposta 500 genérica", async (t) => {
    const criar = simularCriacao(t);
    criar.mock.mockImplementation(async () => { throw new Error("Detalhe interno da gravação"); });
    const resposta = await app.inject({ method: "POST", url: "/usuarios", payload: dados });
    assert.equal(resposta.statusCode, 500);
    assert.deepEqual(resposta.json(), { statusCode: 500, mensagem: "Erro interno do servidor" });
});
