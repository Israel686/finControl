import type { FastifyInstance } from "fastify";
import { usuariosController } from "../controllers/usuariosController.ts";

export default async function usuariosRoutes(app: FastifyInstance) {
    app.post("/usuarios", usuariosController.criar);
    app.post("/login", usuariosController.entrar);
    app.get("/usuarios/me", usuariosController.perfil);
}
