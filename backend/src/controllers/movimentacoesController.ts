import type { FastifyReply, FastifyRequest } from "fastify";
import { movimentacaoSchema } from "../schemas/movimentacoesSchema.ts";
import { extratoSchema } from "../schemas/extratoSchema.ts";
import { idParamsSchema, mensagemId } from "../schemas/idSchema.ts";
import { titularDaRequisicao } from "../hooks/autenticacao.ts";
import { erroValidacao } from "../errors/erroValidacao.ts";
import {
    todasMovimentacoes,
    novaMovimentacao,
    removerMovimentacao,
    alterarMovimentacao
} from "../services/movimentacoesService.ts";

export const movimentacoesController = {
    async listar(request: FastifyRequest, reply: FastifyReply) {
        const consulta = extratoSchema.safeParse(request.query);
        if (!consulta.success) {
            return reply.code(400).send(erroValidacao(consulta.error));
        }
        const resultado = await todasMovimentacoes(titularDaRequisicao(request).id, consulta.data);

        return reply.code(200).send(resultado);
    },

    async criar(request: FastifyRequest, reply: FastifyReply) {
        const validacao = movimentacaoSchema.safeParse(request.body);
        if (!validacao.success) {
            return reply.code(400).send(erroValidacao(validacao.error));
        }

        const resultado = await novaMovimentacao(titularDaRequisicao(request).id, validacao.data);

        return reply.code(201).send(resultado);
    },

    async remover(request: FastifyRequest, reply: FastifyReply) {
        const params = idParamsSchema.safeParse(request.params);
        if (!params.success) {
            return reply.code(400).send(erroValidacao(params.error, mensagemId));
        }

        const resultado = await removerMovimentacao(titularDaRequisicao(request).id, params.data);

        return reply.code(200).send(resultado);
    },

    async alterar(request: FastifyRequest, reply: FastifyReply) {
        const params = idParamsSchema.safeParse(request.params);
        if (!params.success) {
            return reply.code(400).send(erroValidacao(params.error, mensagemId));
        }

        const validacao = movimentacaoSchema.safeParse(request.body);
        if (!validacao.success) {
            return reply.code(400).send(erroValidacao(validacao.error));
        }

        const resultado = await alterarMovimentacao(titularDaRequisicao(request).id, {
            ...validacao.data,
            id: params.data.id
        });

        return reply.code(200).send(resultado);
    }
};
