import type { FastifyInstance } from "fastify";
import { categoriaSchema } from "../schemas/categoriasSchema.ts";
import { erroValidacao } from "../errors/erroValidacao.ts";
import {
    criarCategoria,
    todasCategorias
} from "../services/categoriasService.ts";

export default async function categoriasRoutes(app: FastifyInstance) {
    app.get("/categorias", async (request, reply) => {
        const categorias = await todasCategorias();

        return reply.code(200).send(categorias);
    });

    app.post("/categorias", async (request, reply) => {
        const validacao = categoriaSchema.safeParse(request.body);
        if (!validacao.success) {
            const erro = validacao.error;
            return reply.code(400).send(erroValidacao(erro, erro.issues[0].message));
        }

        const novaCategoria = await criarCategoria(validacao.data);

        return reply.code(201).send(novaCategoria);
    });
}
