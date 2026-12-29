import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, test, type TestContext } from "node:test";
import "./ambienteSimulado.ts";
import { app } from "../src/app.ts";
import { prisma } from "../src/dataBase/prisma.ts";
import type { Prisma, Usuario } from "../src/generated/prisma/client.ts";
import { gerarHashSenha } from "../src/services/senhas.ts";

after(() => app.close());
const senha = "  Uma frase de teste  ";
const email = "ana@example.test";
const senhaHash = await gerarHashSenha(senha);

function simularBusca(t: TestContext, resultado: Partial<Usuario> | null) {
    const { findUnique } = prisma.usuario;
    const buscar = t.mock.fn(async (_args: Prisma.UsuarioFindUniqueArgs) => resultado);
    Object.assign(prisma.usuario, { findUnique: buscar });
    t.after(() => { Object.assign(prisma.usuario, { findUnique }); });
    return buscar;
}

test("login normaliza o e-mail e emite um token de uma hora para o ID da conta", async (t) => {
    const buscar = simularBusca(t, { id: 7, senhaHash });
    const resposta = await app.inject({ method: "POST", url: "/login", payload: {
        email: " ANA@example.test ", senha
    } });
    assert.equal(resposta.statusCode, 200);
    assert.deepEqual(buscar.mock.calls[0].arguments, [{
        where: { email }, select: { id: true, senhaHash: true }
    }]);
    const corpo = resposta.json();
    assert.deepEqual(Object.keys(corpo), ["token"]);
    const claims = app.jwt.verify<{ sub: string; iat: number; exp: number }>(corpo.token);
    assert.deepEqual(Object.keys(claims).sort(), ["exp", "iat", "sub"]);
    assert.equal(claims.sub, "7");
    assert.equal(claims.exp - claims.iat, 3600);
});

test("login rejeita dados inválidos antes da consulta", async (t) => {
    const buscar = simularBusca(t, null);
    for (const [campo, valor] of [["email", "ana"], ["senha", 123], ["senha", undefined]] as const) {
        const resposta = await app.inject({ method: "POST", url: "/login", payload: {
            email, senha, [campo]: valor
        } });
        assert.equal(resposta.statusCode, 400);
        assert.equal(resposta.json().erros[0].campo, campo);
    }
    assert.equal(buscar.mock.callCount(), 0);
});

test("senha incorreta e conta ausente recebem a mesma resposta", async (t) => {
    const buscar = simularBusca(t, { id: 7, senhaHash });
    const entrar = () => app.inject({ method: "POST", url: "/login", payload: { email, senha: senha.trim() } });
    const incorreta = await entrar();
    buscar.mock.mockImplementation(async () => null);
    const ausente = await entrar();
    for (const resposta of [incorreta, ausente]) {
        assert.equal(resposta.statusCode, 401);
        assert.deepEqual(resposta.json(), {
            statusCode: 401, error: "Unauthorized", message: "E-mail ou senha inválidos"
        });
    }
});

test("perfil rejeita credenciais ausentes, inválidas ou expiradas antes de consultar o banco", async (t) => {
    const buscar = simularBusca(t, null);
    await app.ready();
    const expirado = app.jwt.sign({ sub: "7", iat: Math.floor(Date.now() / 1000) - 7200 });
    const outraChave = app.jwt.sign({ sub: "7" }, { key: randomBytes(32) });
    const semIdValido = app.jwt.sign({ sub: "0" });
    for (const token of [undefined, "invalido", expirado, outraChave, semIdValido]) {
        const resposta = await app.inject({ method: "GET", url: "/usuarios/me",
            headers: token ? { authorization: `Bearer ${token}` } : {}
        });
        assert.equal(resposta.statusCode, 401);
        assert.equal(resposta.json().message, "Autenticação inválida");
    }
    assert.equal(buscar.mock.callCount(), 0);
});

test("perfil usa o ID do token e exige que o usuário ainda exista", async (t) => {
    const usuario = { id: 7, nome: "Ana", email };
    const buscar = simularBusca(t, usuario);
    await app.ready();
    const token = app.jwt.sign({ sub: "7" });
    const consultar = () => app.inject({ method: "GET", url: "/usuarios/me?id=8",
        headers: { authorization: `Bearer ${token}` }
    });
    const resposta = await consultar();
    assert.equal(resposta.statusCode, 200);
    assert.deepEqual(resposta.json(), usuario);
    assert.deepEqual(buscar.mock.calls[0].arguments, [{
        where: { id: 7 }, select: { id: true, nome: true, email: true }
    }]);
    buscar.mock.mockImplementation(async () => null);
    assert.equal((await consultar()).statusCode, 401);
});
