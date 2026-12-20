import { abrirBancoTeste } from "./setup.ts";

try {
    const pool = await abrirBancoTeste();
    console.log("PostgreSQL de testes confirmado. Categorias e movimentações disponíveis.");
    await pool.end();
} catch (erro) {
    console.error(erro instanceof Error ? erro.message : "Falha ao verificar o banco de testes.");
    process.exitCode = 1;
}
