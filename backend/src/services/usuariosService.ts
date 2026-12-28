import { randomBytes, scrypt } from "node:crypto";
import { prisma } from "../dataBase/prisma.ts";
import { AppError } from "../errors/AppError.ts";
import { Prisma } from "../generated/prisma/client.ts";
import type { DadosCadastro } from "../schemas/usuariosSchema.ts";

async function gerarHashSenha(senha: string) {
    const sal = randomBytes(16);
    const N = 32768;
    const r = 8;
    const p = 3;
    const chave = await new Promise<Buffer>((resolve, reject) => {
        scrypt(senha, sal, 64, { N, r, p, maxmem: 64 * 1024 * 1024 }, (erro, resultado) => {
            if (erro) reject(erro);
            else resolve(resultado);
        });
    });
    // Guarde também os parâmetros e o sal para verificar a senha no login.
    return `scrypt$${N}$${r}$${p}$${sal.toString("hex")}$${chave.toString("hex")}`;
}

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
