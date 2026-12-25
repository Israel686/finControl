import fastify from "fastify";
import { encerrarConexoes } from "./dataBase/prisma.ts";
import { errorHandler } from "./errors/errorHandler.ts";
import categoriasRoutes from "./routes/categorias.ts";
import movimentacoesRotas from "./routes/movimentacoes.ts";

export const app = fastify({ logger: { level: "error" } });

app.addHook("onClose", encerrarConexoes);

app.setErrorHandler(errorHandler);
app.register(categoriasRoutes);
app.register(movimentacoesRotas);
