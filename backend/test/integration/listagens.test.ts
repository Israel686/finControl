import assert from "node:assert/strict";
import { criarSessao, testeComBanco } from "./helpers.ts";

testeComBanco("as listagens retornam arrays vazios no PostgreSQL sem registros", async () => {
    const sessao = await criarSessao();
    for (const url of ["/categorias", "/movimentacoes"]) {
        const resposta = await sessao.requisitar({ method: "GET", url });
        assert.equal(resposta.statusCode, 200);
        assert.deepEqual(resposta.json(), []);
    }
});
