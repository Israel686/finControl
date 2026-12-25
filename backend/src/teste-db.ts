import { encerrarConexoes, prisma } from "./dataBase/prisma.ts";

async function testarConexao() {
    try {
        const resultado = await prisma.$queryRaw<{ now: Date }[]>`SELECT NOW()`;

        console.log("Conexão realizada com sucesso!");
        console.log(resultado);
    } catch {
        console.error("Não foi possível conectar ao PostgreSQL. Verifique o banco e a configuração.");
        process.exitCode = 1;
    } finally {
        await encerrarConexoes();
    }
}

await testarConexao();
