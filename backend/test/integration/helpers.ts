import assert from "node:assert/strict";
import { after, test } from "node:test";
import { abrirBancoTeste } from "./setup.ts";

// O pool precisa apontar para o container antes de carregar as rotas.
export const pool = await abrirBancoTeste();
export const { app } = await import("../../src/app.ts");

export async function cadastrarCategoria(nome: string) {
    const resposta = await app.inject({
        method: "POST", url: "/categorias", payload: { nome }
    });
    assert.equal(resposta.statusCode, 201);
    const categoria = resposta.json<{ id: number; nome: string }>();
    assert.ok(Number.isInteger(categoria.id) && categoria.id > 0);
    return categoria;
}

after(async () => {
    try {
        await app.close();
    } finally {
        await pool.end();
    }
});

export function testeComBanco(nome: string, executar: () => Promise<void>) {
    return test(nome, async (t) => {
        await abrirBancoTeste();
        const resultado = await pool.query(`
            SELECT 1 FROM public.categorias
            UNION ALL SELECT 1 FROM public.movimentacoes
            LIMIT 1
        `);
        if (resultado.rowCount) {
            throw new Error("O banco de testes já contém dados. Use um container vazio para a suíte.");
        }

        // Só agende a limpeza quando o banco começou vazio.
        t.after(async () => {
            await abrirBancoTeste();
            await pool.query("TRUNCATE public.movimentacoes, public.categorias");
        });
        await executar();
    });
}
