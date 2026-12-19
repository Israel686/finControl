import { app } from "./app.ts";
import { env } from "./config/env.ts";

async function serverInit() {
    try {
        const endereco = await app.listen({ port: env.PORT });
        console.log("Servidor rodando em", endereco);
    } catch {
        console.error("Não foi possível iniciar o servidor. Verifique se a porta está disponível.");
        process.exitCode = 1;
    }
}

serverInit();
