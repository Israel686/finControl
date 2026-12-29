import assert from "node:assert/strict";
import { test } from "node:test";
import { validarEnv, validarSegredoJwt } from "../src/config/envSchema.ts";

const banco = {
    DB_HOST: "localhost",
    DB_PORT: "5432",
    DB_USER: "teste",
    DB_PASSWORD: "  senha fictícia  ",
    DB_NAME: "fincontrol_test"
};

test("valida a chave de assinatura da API sem divulgar seu conteúdo", () => {
    assert.equal(validarSegredoJwt("ab".repeat(32)).length, 32);
    for (const invalido of [undefined, "", "ab".repeat(31), "z".repeat(64)]) {
        assert.throws(() => validarSegredoJwt(invalido), {
            message: "JWT_SECRET deve conter 64 caracteres hexadecimais."
        });
    }
});

test("aplica os padrões da API, converte a porta e preserva a senha", () => {
    const env = validarEnv({ ...banco, DB_HOST: " localhost ", OUTRA: "ignorada" });
    assert.deepEqual(env, { ...banco, DB_PORT: 5432, NODE_ENV: "development", PORT: 3333 });
});

test("aceita os ambientes previstos e os limites das portas", () => {
    for (const NODE_ENV of ["development", "test", "production"]) {
        const env = validarEnv({ ...banco, NODE_ENV, PORT: "65535", DB_PORT: "1" });
        assert.equal(env.NODE_ENV, NODE_ENV);
        assert.equal(env.PORT, 65535);
        assert.equal(env.DB_PORT, 1);
    }
});

test("recusa portas vazias, fracionárias, fora dos limites ou em outra notação", () => {
    for (const campo of ["PORT", "DB_PORT"]) {
        for (const valor of ["", " ", "0", "-1", "1.5", "65536", "1e3", "0x10", "abc"]) {
            assert.throws(() => validarEnv({ ...banco, [campo]: valor }), new RegExp(campo));
        }
    }
});

test("exige todas as variáveis do banco mesmo no ambiente de testes", () => {
    for (const campo of Object.keys(banco)) {
        for (const valor of [undefined, "", "   "]) {
            assert.throws(() => validarEnv({ ...banco, NODE_ENV: "test", [campo]: valor }),
                new RegExp(campo));
        }
    }
});

test("informa todos os campos inválidos sem divulgar os valores recebidos", () => {
    assert.throws(() => validarEnv({
        ...banco, NODE_ENV: "inexistente", DB_PORT: "dado privado", DB_USER: ""
    }), {
        message: "Variáveis de ambiente ausentes ou inválidas: NODE_ENV, DB_PORT, DB_USER"
    });
});
