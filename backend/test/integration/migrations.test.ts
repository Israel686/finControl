import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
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

testeComBanco("as migrations preservam os registros antigos, a atribuição parcial e as categorias ativas", async () => {
    const conexao = await pool.connect();
    const lerMigration = (pasta: string) => readFile(`prisma/migrations/${pasta}/migration.sql`, "utf8");
    try {
        // Recrie a versão anterior em tabelas temporárias, isoladas das rotas e do histórico público.
        await conexao.query("SET search_path TO pg_temp");
        await conexao.query(await lerMigration("0_init"));
        await conexao.query(await lerMigration("20261226195000_criar_usuarios"));
        await conexao.query(`
            INSERT INTO usuarios (nome, email, senha_hash, atualizado_em)
            VALUES ('Ana', 'ana@example.test', 'fictício', CURRENT_TIMESTAMP);
            INSERT INTO categorias (nome) VALUES ('Mercado'), ('Origem pendente');
            INSERT INTO movimentacoes (nome, valor, tipo, data, categoria_id)
            VALUES ('Compra', 35.50, 'despesa', '2024-02-29', 1),
                   ('Crédito', 100.01, 'receita', '2024-03-01', 2)
        `);
        const categorias = "SELECT id, nome FROM categorias ORDER BY id";
        const movimentos = "SELECT id, nome, valor, tipo, data, categoria_id FROM movimentacoes ORDER BY id";
        const categoriasAntes = (await conexao.query(categorias)).rows;
        const movimentosAntes = (await conexao.query(movimentos)).rows;

        await conexao.query(await lerMigration("20261227000000_propriedade_financeira"));
        for (const consulta of [
            "SELECT usuario_id FROM categorias ORDER BY id",
            "SELECT usuario_id FROM movimentacoes ORDER BY id"
        ]) {
            assert.deepEqual((await conexao.query(consulta)).rows, [{ usuario_id: null }, { usuario_id: null }]);
        }
        await conexao.query("BEGIN");
        await conexao.query("UPDATE categorias SET usuario_id = 1 WHERE id = 1");
        await conexao.query("UPDATE movimentacoes SET usuario_id = 1 WHERE id = 1");
        await conexao.query("COMMIT");
        assert.deepEqual((await conexao.query(categorias)).rows, categoriasAntes);
        assert.deepEqual((await conexao.query(movimentos)).rows, movimentosAntes);
        const donos = await conexao.query(`
            SELECT m.usuario_id AS dono, c.usuario_id AS dono_categoria
            FROM movimentacoes m JOIN categorias c ON c.id = m.categoria_id ORDER BY m.id
        `);
        assert.deepEqual(donos.rows, [{ dono: 1, dono_categoria: 1 }, { dono: null, dono_categoria: null }]);
        await conexao.query(await lerMigration("20261228000000_arquivar_categorias"));
        const ativas = await conexao.query("SELECT id, nome FROM categorias WHERE NOT arquivada ORDER BY id");
        assert.deepEqual(ativas.rows, categoriasAntes);
        assert.deepEqual((await conexao.query(movimentos)).rows, movimentosAntes);
    } finally {
        // Encerrar esta sessão também descarta suas tabelas temporárias.
        conexao.release(true);
    }
});
