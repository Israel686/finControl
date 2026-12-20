import { validarEnv } from "../../src/config/envSchema.ts";

// Defina o destino antes de importar a aplicação, que cria o pool ao carregar.
const teste = validarEnv({
    NODE_ENV: "test",
    DB_HOST: "127.0.0.1",
    DB_PORT: "5433",
    DB_USER: "fincontrol_test",
    DB_NAME: "fincontrol_test",
    DB_PASSWORD: process.env.TEST_DB_PASSWORD
});

Object.assign(process.env, teste);

export async function abrirBancoTeste() {
    const { default: pool } = await import("../../src/dataBase/db.ts");
    const { host, port, user, database } = pool.options;
    if (host !== teste.DB_HOST || port !== teste.DB_PORT ||
        user !== teste.DB_USER || database !== teste.DB_NAME) {
        throw new Error("O pool não aponta para o PostgreSQL de testes.");
    }

    try {
        const resultado = await pool.query<{ pronto: boolean }>(`
            SELECT current_database() = $1
               AND current_user = $2
               AND shobj_description(oid, 'pg_database') = 'fincontrol:docker-test'
               AND to_regclass('public.categorias') IS NOT NULL
               AND to_regclass('public.movimentacoes') IS NOT NULL AS pronto
            FROM pg_database
            WHERE datname = current_database()
        `, [teste.DB_NAME, teste.DB_USER]);

        if (!resultado.rows[0]?.pronto) {
            throw new Error("Identificação ou tabelas do banco de testes ausentes.");
        }
        return pool;
    } catch {
        await pool.end();
        throw new Error("Não foi possível confirmar o banco de testes. Confira o Compose e a senha de teste.");
    }
}
