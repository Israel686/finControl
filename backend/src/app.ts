import fastify from "fastify";
import pool from "./dataBase/db.ts";
import { prisma } from "./dataBase/prisma.ts";
import { errorHandler } from "./errors/errorHandler.ts";
import categoriasRoutes from "./routes/categorias.ts";
import movimentacoesRotas from "./routes/movimentacoes.ts";

export const app = fastify({ logger: { level: "error" } });

app.addHook("onClose", async () => {
    try {
        await prisma.$disconnect();
    } finally {
        // O pool é compartilhado e continua aberto após desconectar o Prisma.
        await pool.end();
    }
});

app.setErrorHandler(errorHandler);
app.register(categoriasRoutes);
app.register(movimentacoesRotas);
