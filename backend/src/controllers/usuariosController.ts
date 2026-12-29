import type { FastifyReply, FastifyRequest } from "fastify";
import { AppError } from "../errors/AppError.ts";
import { erroValidacao } from "../errors/erroValidacao.ts";
import { cadastroUsuarioSchema, identidadeSchema, loginSchema } from "../schemas/usuariosSchema.ts";
import { autenticarUsuario, buscarPerfil, cadastrarUsuario } from "../services/usuariosService.ts";

export const usuariosController = {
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
    },

    async perfil(request: FastifyRequest, reply: FastifyReply) {
        let identidade: unknown;
        try {
            identidade = await request.jwtVerify();
        } catch {
            throw new AppError("Autenticação inválida", 401);
        }
        const validacao = identidadeSchema.safeParse(identidade);
        if (!validacao.success) {
            throw new AppError("Autenticação inválida", 401);
        }
        const usuario = await buscarPerfil(validacao.data.sub);
        return reply.header("Cache-Control", "no-store").code(200).send(usuario);
    }
};
