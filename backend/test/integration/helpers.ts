import type { InjectOptions } from "fastify";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { abrirBancoTeste } from "./setup.ts";

// O pool precisa apontar para o container antes de carregar as rotas.
export const pool = await abrirBancoTeste();
export const { app } = await import("../../src/app.ts");

export async function criarSessao(nome = "Ana") {
    const email = `${nome.toLowerCase()}@example.test`;
    const senha = `Uma frase de teste para ${nome}`;
    const cadastro = await app.inject({ method: "POST", url: "/usuarios", payload: { nome, email, senha } });
    assert.equal(cadastro.statusCode, 201);
    const { id } = cadastro.json<{ id: number }>();
    const login = await app.inject({ method: "POST", url: "/login", payload: { email, senha } });
    assert.equal(login.statusCode, 200);
    const { token } = login.json<{ token: string }>();

    function requisitar(opcoes: InjectOptions) {
        return app.inject({ ...opcoes, headers: { ...opcoes.headers, authorization: `Bearer ${token}` } });
    }
    async function cadastrarCategoria(nomeCategoria: string) {
        const resposta = await requisitar({
            method: "POST", url: "/categorias", payload: { nome: nomeCategoria }
        });
        assert.equal(resposta.statusCode, 201);
        const categoria = resposta.json<{ id: number; nome: string }>();
        assert.ok(Number.isInteger(categoria.id) && categoria.id > 0);
        return categoria;
    }
    return { id, requisitar, cadastrarCategoria };
}

export type SessaoTeste = Awaited<ReturnType<typeof criarSessao>>;

after(() => app.close());

export function testeComBanco(nome: string, executar: () => Promise<void>) {
    return test(nome, async (t) => {
        await abrirBancoTeste();
        const resultado = await pool.query(`
            SELECT 1 FROM public.categorias
            UNION ALL SELECT 1 FROM public.movimentacoes
            UNION ALL SELECT 1 FROM public.usuarios
            LIMIT 1
        `);
        if (resultado.rowCount) {
            throw new Error("O banco de testes já contém dados. Use um container vazio para a suíte.");
        }

        // Só agende a limpeza quando o banco começou vazio.
        t.after(async () => {
            await abrirBancoTeste();
            await pool.query("TRUNCATE public.movimentacoes, public.categorias, public.usuarios");
        });
        await executar();
    });
}
