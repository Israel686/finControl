import fastify from "fastify";
import fastifyJwt from "@fastify/jwt";
import { carregarSegredoJwt } from "./config/env.ts";
import { encerrarConexoes } from "./dataBase/prisma.ts";
import { errorHandler } from "./errors/errorHandler.ts";
import categoriasRoutes from "./routes/categorias.ts";
import movimentacoesRotas from "./routes/movimentacoes.ts";
import usuariosRoutes from "./routes/usuarios.ts";
import rotasAutenticadas from "./routes/autenticadas.ts";

export const app = fastify({ logger: { level: "error" } });

app.addHook("onClose", encerrarConexoes);

app.setErrorHandler(errorHandler);
app.register(fastifyJwt, {
    secret: carregarSegredoJwt(),
    sign: { algorithm: "HS256", expiresIn: "1h" },
    verify: { algorithms: ["HS256"], requiredClaims: ["sub", "exp"] }
});
app.register(categoriasRoutes);
app.register(movimentacoesRotas);
app.register(usuariosRoutes);
app.register(rotasAutenticadas);
