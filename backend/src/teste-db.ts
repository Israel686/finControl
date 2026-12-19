import pool from "./dataBase/db.ts";

async function testarConexao() {
    try {
        const resultado = await pool.query<{ now: Date }>("SELECT NOW()");

        console.log("Conexão realizada com sucesso!");
        console.log(resultado.rows);
    } catch {
        console.error("Não foi possível conectar ao PostgreSQL. Verifique o banco e a configuração.");
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

testarConexao();
