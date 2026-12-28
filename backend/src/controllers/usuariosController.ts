import type { FastifyReply, FastifyRequest } from "fastify";
import { erroValidacao } from "../errors/erroValidacao.ts";
import { cadastroUsuarioSchema } from "../schemas/usuariosSchema.ts";
import { cadastrarUsuario } from "../services/usuariosService.ts";

export const usuariosController = {
    async criar(request: FastifyRequest, reply: FastifyReply) {
        const validacao = cadastroUsuarioSchema.safeParse(request.body);
        if (!validacao.success) {
            return reply.code(400).send(erroValidacao(validacao.error));
        }

        const usuario = await cadastrarUsuario(validacao.data);
        return reply.code(201).send(usuario);
    }
};
