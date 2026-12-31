import type { FastifyInstance } from "fastify";
import { usuariosController } from "../controllers/usuariosController.ts";
import { autenticarRequisicao } from "../hooks/autenticacao.ts";

export default async function rotasAutenticadas(app: FastifyInstance) {
    app.decorateRequest("titular", null);
    app.addHook("onRequest", autenticarRequisicao);
    app.get("/usuarios/me", usuariosController.perfil);
}
