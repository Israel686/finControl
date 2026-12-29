import { prisma } from "../dataBase/prisma.ts";
import { AppError } from "../errors/AppError.ts";
import { Prisma } from "../generated/prisma/client.ts";
import type { DadosCadastro } from "../schemas/usuariosSchema.ts";
import { gerarHashSenha } from "./senhas.ts";

export async function cadastrarUsuario({ nome, email, senha }: DadosCadastro) {
    const senhaHash = await gerarHashSenha(senha);
    try {
        return await prisma.usuario.create({
            data: { nome, email, senhaHash },
            select: { id: true, nome: true, email: true }
        });
    } catch (erro) {
        if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") {
            throw new AppError("E-mail já cadastrado", 409);
        }
        throw erro;
    }
}
