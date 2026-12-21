import assert from "node:assert/strict";
import { app, testeComBanco } from "./helpers.ts";

testeComBanco("as listagens retornam arrays vazios no PostgreSQL sem registros", async () => {
    for (const url of ["/categorias", "/movimentacoes"]) {
        const resposta = await app.inject({ method: "GET", url });
        assert.equal(resposta.statusCode, 200);
        assert.deepEqual(resposta.json(), []);
    }
});
