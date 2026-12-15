import fastify from "fastify";
import categoriasRoutes from "./routes/categorias.ts";
import movimentacoesRotas from "./routes/movimentacoes.ts";

export const app = fastify();

app.register(categoriasRoutes);
app.register(movimentacoesRotas);
