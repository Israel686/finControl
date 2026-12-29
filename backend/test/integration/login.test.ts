import assert from "node:assert/strict";
import { app, testeComBanco } from "./helpers.ts";

testeComBanco("Ana e Bruno obtêm somente o próprio perfil após cadastro e login", async () => {
    const contas = [
        { nome: "Ana", email: "ana@example.test", senha: "  Frase fictícia da Ana  " },
        { nome: "Bruno", email: "bruno@example.test", senha: "Frase fictícia do Bruno" }
    ];
    const perfis = [];
    for (const conta of contas) {
        const cadastro = await app.inject({ method: "POST", url: "/usuarios", payload: conta });
        assert.equal(cadastro.statusCode, 201);
        const { id } = cadastro.json<{ id: number }>();
        perfis.push({ id, nome: conta.nome, email: conta.email });
    }
    assert.notEqual(perfis[0].id, perfis[1].id);

    for (const [i, conta] of contas.entries()) {
        const login = await app.inject({ method: "POST", url: "/login", payload: {
            email: ` ${conta.email.toUpperCase()} `, senha: conta.senha
        } });
        assert.equal(login.statusCode, 200);
        const { token } = login.json<{ token: string }>();
        const resposta = await app.inject({ method: "GET", url: "/usuarios/me",
            headers: { authorization: `Bearer ${token}` }
        });
        assert.equal(resposta.statusCode, 200);
        assert.deepEqual(resposta.json(), perfis[i]);
    }

    const trocaDeSenha = await app.inject({ method: "POST", url: "/login", payload: {
        email: contas[0].email, senha: contas[1].senha
    } });
    assert.equal(trocaDeSenha.statusCode, 401);
    assert.equal(trocaDeSenha.json().message, "E-mail ou senha inválidos");
});
