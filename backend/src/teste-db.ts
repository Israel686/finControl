import pool from "./dataBase/db.ts";

async function testarConexao() {
    try {
        const resultado = await pool.query<{ now: Date }>("SELECT NOW()");

        console.log("Conexão realizada com sucesso!");
        console.log(resultado.rows);
    } catch (erro) {
        console.error("Erro ao conectar:", erro);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

testarConexao();
