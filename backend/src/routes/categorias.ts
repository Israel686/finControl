import type { FastifyInstance } from "fastify";
import {
    criarCategoria,
    todasCategorias
} from "../services/categoriasService.ts";

export default async function categoriasRoutes(app: FastifyInstance) {
    app.get("/categorias", async (request, reply) => {
        const categorias = await todasCategorias();

        return reply.code(200).send(categorias);
    });

    app.post<{ Body: { nome?: unknown } }>("/categorias", async (request, reply) => {
        const nome = request.body?.nome;

        if (typeof nome !== "string" || nome.trim() === "") {
            return reply.code(400).send({
                mensagem: "Informe o nome da categoria"
            });
        }

        const novaCategoria = await criarCategoria({
            nome: nome.trim()
        });

        return reply.code(201).send(novaCategoria);
    });
}
