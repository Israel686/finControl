import type { FastifyInstance } from "fastify";
import { usuariosController } from "../controllers/usuariosController.ts";
import { autenticarRequisicao } from "../hooks/autenticacao.ts";
import categoriasRoutes from "./categorias.ts";
import movimentacoesRotas from "./movimentacoes.ts";

export default async function rotasAutenticadas(app: FastifyInstance) {
    app.decorateRequest("titular", null);
    app.addHook("onRequest", autenticarRequisicao);
    app.register(categoriasRoutes);
    app.register(movimentacoesRotas);
    app.get("/usuarios/me", usuariosController.perfil);
}
