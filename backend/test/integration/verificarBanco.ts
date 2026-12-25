import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { conferirTabelas, confirmarDestinoTeste } from "./setup.ts";

function executarPrisma(acao: "deploy" | "status") {
    // A CLI local herda as variáveis DB_* fixadas pelo setup, inclusive no Windows.
    const cli = fileURLToPath(import.meta.resolve("prisma/build/index.js"));
    const resultado = spawnSync(process.execPath, [cli, "migrate", acao], { encoding: "utf8" });
    if (resultado.status !== 0) {
        const codigo = resultado.stderr?.match(/\bP\d{4}\b/)?.[0];
        throw new Error(`Falha em prisma migrate ${acao} no banco de testes${codigo ? " (" + codigo + ")" : ""}.`);
    }
}

try {
    const pool = await confirmarDestinoTeste();
    try {
        if (process.argv[2] === "--migrar") {
            executarPrisma("deploy");
        }
        await conferirTabelas(pool);
        executarPrisma("status");
        console.log("PostgreSQL de testes confirmado. Tabelas disponíveis e migrations em dia.");
    } finally {
        await pool.end();
    }
} catch (erro) {
    console.error(erro instanceof Error ? erro.message : "Falha ao verificar o banco de testes.");
    process.exitCode = 1;
}
