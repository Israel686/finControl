import type { FastifyReply, FastifyRequest } from "fastify";
import { titularDaRequisicao } from "../hooks/autenticacao.ts";
import { erroValidacao } from "../errors/erroValidacao.ts";
import { cadastroUsuarioSchema, loginSchema } from "../schemas/usuariosSchema.ts";
import { autenticarUsuario, cadastrarUsuario } from "../services/usuariosService.ts";

export const usuariosController = {
    async perfil(request: FastifyRequest, reply: FastifyReply) {
        return reply.code(200).send(titularDaRequisicao(request));
    },

    async criar(request: FastifyRequest, reply: FastifyReply) {
        const validacao = cadastroUsuarioSchema.safeParse(request.body);
        if (!validacao.success) {
            return reply.code(400).send(erroValidacao(validacao.error));
        }

        const usuario = await cadastrarUsuario(validacao.data);
        return reply.code(201).send(usuario);
    },

    async entrar(request: FastifyRequest, reply: FastifyReply) {
        const validacao = loginSchema.safeParse(request.body);
        if (!validacao.success) {
            return reply.code(400).send(erroValidacao(validacao.error));
        }
        const id = await autenticarUsuario(validacao.data);
        const token = await reply.jwtSign({ sub: String(id) });
        return reply.header("Cache-Control", "no-store").code(200).send({ token });
    }
};
