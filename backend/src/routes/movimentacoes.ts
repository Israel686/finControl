import type { FastifyInstance } from "fastify";
import { movimentacaoSchema, movimentacaoParamsSchema } from "../schemas/movimentacoesSchema.ts";
import { erroValidacao } from "../errors/erroValidacao.ts";
import {
    todasMovimentacoes,
    novaMovimentacao,
    removerMovimentacao,
    alterarMovimentacao
} from "../services/movimentacoesService.ts";

const mensagemId = "O ID deve ser um número inteiro positivo";

export default async function movimentacoesRotas(app: FastifyInstance) {
    app.get("/movimentacoes", async (request, reply) => {
        const resultado = await todasMovimentacoes();

        return reply.code(200).send(resultado);
    });

    app.post("/movimentacoes", async (request, reply) => {
        const validacao = movimentacaoSchema.safeParse(request.body);
        if (!validacao.success) {
            return reply.code(400).send(erroValidacao(validacao.error));
        }

        const resultado = await novaMovimentacao(validacao.data);

        return reply.code(201).send(resultado);
    });

    app.delete("/movimentacoes/:id", async (request, reply) => {
        const params = movimentacaoParamsSchema.safeParse(request.params);
        if (!params.success) {
            return reply.code(400).send(erroValidacao(params.error, mensagemId));
        }

        const resultado = await removerMovimentacao(params.data);

        return reply.code(200).send(resultado);
    });

    app.put("/movimentacoes/:id", async (request, reply) => {
        const params = movimentacaoParamsSchema.safeParse(request.params);
        if (!params.success) {
            return reply.code(400).send(erroValidacao(params.error, mensagemId));
        }

        const validacao = movimentacaoSchema.safeParse(request.body);
        if (!validacao.success) {
            return reply.code(400).send(erroValidacao(validacao.error));
        }

        const resultado = await alterarMovimentacao({
            ...validacao.data,
            id: params.data.id
        });

        return reply.code(200).send(resultado);
    });
}
