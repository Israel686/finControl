import type { FastifyInstance } from "fastify";
import { movimentacaoSchema, type DadosMovimentacao } from "../schemas/movimentacoesSchema.ts";
import { erroValidacao } from "./erroValidacao.ts";
import {
    todasMovimentacoes,
    novaMovimentacao,
    removerMovimentacao,
    alterarMovimentacao
} from "../services/movimentacoesService.ts";

type Parametros = { id: string };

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

    app.delete<{ Params: Parametros }>("/movimentacoes/:id", async (request, reply) => {
        const id = Number(request.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return reply.code(400).send({
                mensagem: "O ID deve ser um número inteiro positivo"
            });
        }

        const resultado = await removerMovimentacao({ id });

        return reply.code(200).send(resultado);
    });

    app.put<{ Params: Parametros; Body: DadosMovimentacao }>("/movimentacoes/:id", async (request, reply) => {
        const id = Number(request.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return reply.code(400).send({
                mensagem: "O ID deve ser um número inteiro positivo"
            });
        }

        const resultado = await alterarMovimentacao({
            ...request.body,
            id
        });

        return reply.code(200).send(resultado);
    });
}
