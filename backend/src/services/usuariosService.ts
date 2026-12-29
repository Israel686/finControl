import { prisma } from "../dataBase/prisma.ts";
import { AppError } from "../errors/AppError.ts";
import { Prisma } from "../generated/prisma/client.ts";
import type { DadosCadastro, DadosLogin } from "../schemas/usuariosSchema.ts";
import { conferirSenha, gerarHashSenha } from "./senhas.ts";

const camposPublicos = { id: true, nome: true, email: true } as const;

export async function cadastrarUsuario({ nome, email, senha }: DadosCadastro) {
    const senhaHash = await gerarHashSenha(senha);
    try {
        return await prisma.usuario.create({
            data: { nome, email, senhaHash },
            select: camposPublicos
        });
    } catch (erro) {
        if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") {
            throw new AppError("E-mail já cadastrado", 409);
        }
        throw erro;
    }
}

export async function autenticarUsuario({ email, senha }: DadosLogin) {
    const usuario = await prisma.usuario.findUnique({
        where: { email }, select: { id: true, senhaHash: true }
    });
    const confere = await conferirSenha(senha, usuario?.senhaHash);
    if (!usuario || !confere) {
        throw new AppError("E-mail ou senha inválidos", 401);
    }
    return usuario.id;
}

export async function buscarPerfil(id: number) {
    const usuario = await prisma.usuario.findUnique({ where: { id }, select: camposPublicos });
    if (!usuario) {
        throw new AppError("Autenticação inválida", 401);
    }
    return usuario;
}
