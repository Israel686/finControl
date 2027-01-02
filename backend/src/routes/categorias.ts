import type { FastifyInstance } from "fastify";
import { categoriasController } from "../controllers/categoriasController.ts";

export default async function categoriasRoutes(app: FastifyInstance) {
    app.get("/categorias", categoriasController.listar);
    app.post("/categorias", categoriasController.criar);
    app.patch("/categorias/:id/arquivar", categoriasController.arquivar);
}
