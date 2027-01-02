import type { FastifyReply, FastifyRequest } from "fastify";
import { categoriaSchema } from "../schemas/categoriasSchema.ts";
import { idParamsSchema, mensagemId } from "../schemas/idSchema.ts";
import { titularDaRequisicao } from "../hooks/autenticacao.ts";
import { erroValidacao } from "../errors/erroValidacao.ts";
import {
    arquivarCategoria,
    criarCategoria,
    todasCategorias
} from "../services/categoriasService.ts";

export const categoriasController = {
    async arquivar(request: FastifyRequest, reply: FastifyReply) {
        const params = idParamsSchema.safeParse(request.params);
        if (!params.success) {
            return reply.code(400).send(erroValidacao(params.error, mensagemId));
        }
        await arquivarCategoria(titularDaRequisicao(request).id, params.data.id);
        return reply.code(204).send();
    },

    async listar(request: FastifyRequest, reply: FastifyReply) {
        const categorias = await todasCategorias(titularDaRequisicao(request).id);

        return reply.code(200).send(categorias);
    },

    async criar(request: FastifyRequest, reply: FastifyReply) {
        const validacao = categoriaSchema.safeParse(request.body);
        if (!validacao.success) {
            const erro = validacao.error;
            return reply.code(400).send(erroValidacao(erro, erro.issues[0].message));
        }

        const novaCategoria = await criarCategoria(titularDaRequisicao(request).id, validacao.data);

        return reply.code(201).send(novaCategoria);
    }
};
