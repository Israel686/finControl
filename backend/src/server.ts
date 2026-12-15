import { app } from "./app.ts";

async function serverInit() {
    try {
        const endereco = await app.listen({ port: 3333 });
        console.log("Servidor rodando em", endereco);
    } catch (erro) {
        console.error("Erro no servidor:", erro);
        process.exitCode = 1;
    }
}

serverInit();
