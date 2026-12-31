import type { FastifyReply, FastifyRequest } from "fastify";
import { AppError } from "../errors/AppError.ts";
import { identidadeSchema } from "../schemas/usuariosSchema.ts";
import { buscarPerfil } from "../services/usuariosService.ts";

type Perfil = Awaited<ReturnType<typeof buscarPerfil>>;

export function titularDaRequisicao(request: FastifyRequest) {
    return request.getDecorator<Perfil>("titular");
}

export async function autenticarRequisicao(request: FastifyRequest, reply: FastifyReply) {
    let identidade: unknown;
    try {
        identidade = await request.jwtVerify();
    } catch {
        throw new AppError("Autenticação inválida", 401);
    }
    const validacao = identidadeSchema.safeParse(identidade);
    if (!validacao.success) throw new AppError("Autenticação inválida", 401);
    request.setDecorator("titular", await buscarPerfil(validacao.data.sub));
    reply.header("Cache-Control", "no-store");
}
