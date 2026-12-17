import type { FastifyInstance } from "fastify";
import { movimentacoesController } from "../controllers/movimentacoesController.ts";

export default async function movimentacoesRotas(app: FastifyInstance) {
    app.get("/movimentacoes", movimentacoesController.listar);
    app.post("/movimentacoes", movimentacoesController.criar);
    app.put("/movimentacoes/:id", movimentacoesController.alterar);
    app.delete("/movimentacoes/:id", movimentacoesController.remover);
}
