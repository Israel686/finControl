import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { pool, testeComBanco } from "./helpers.ts";

testeComBanco("o banco de testes registra cada migration do projeto uma única vez", async () => {
    const arquivos = await readdir("prisma/migrations", { withFileTypes: true });
    const esperadas = arquivos.filter(item => item.isDirectory()).map(item => item.name).sort();
    assert.ok(esperadas.includes("0_init"));

    const historico = await pool.query<{ nome: string; concluida: boolean }>(`
        SELECT migration_name AS nome, finished_at IS NOT NULL AS concluida
        FROM public._prisma_migrations
        WHERE rolled_back_at IS NULL
    `);
    assert.deepEqual(historico.rows.map(linha => linha.nome).sort(), esperadas);
    assert.ok(historico.rows.every(linha => linha.concluida));
});
