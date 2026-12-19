import { errorCodes, type FastifyReply, type FastifyRequest } from "fastify";
import { AppError } from "./AppError.ts";

const errosFastify = Object.values(errorCodes);

export function errorHandler(erro: unknown, request: FastifyRequest, reply: FastifyReply) {
    // Só repasse mensagens públicas de negócio ou do próprio Fastify.
    if (erro instanceof Error && "statusCode" in erro) {
        const { statusCode } = erro;
        if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500
            && (erro instanceof AppError || errosFastify.some(Tipo => erro instanceof Tipo))) {
            reply.code(statusCode).send(erro);
            return;
        }
    }

    // O logger da requisição já inclui o ID. A URL da rota não contém valores dos parâmetros.
    request.log.error({
        metodo: request.method,
        rota: request.routeOptions.url
    }, "Falha inesperada ao processar requisição");

    reply.code(500).send({
        statusCode: 500,
        mensagem: "Erro interno do servidor"
    });
}
