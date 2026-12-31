import { prisma } from "../dataBase/prisma.ts";
import { AppError } from "../errors/AppError.ts";
import { Prisma, type Movimentacao } from "../generated/prisma/client.ts";
import type { DadosMovimentacao } from "../schemas/movimentacoesSchema.ts";

function formatarMovimentacao({ id, nome, tipo, valor, data, categoriaId }: Movimentacao) {
    // O Prisma lê DATE em UTC. A API representa o dia à meia-noite do servidor.
    const [dia] = data.toISOString().split("T");
    return {
        id, nome, tipo, valor: valor.toFixed(2), data: new Date(dia + "T00:00:00"),
        categoria_id: categoriaId
    };
}

export async function todasMovimentacoes(usuarioId: number) {
    const registros = await prisma.movimentacao.findMany({ where: { usuarioId } });
    return registros.map(formatarMovimentacao);
}

async function prepararDados(usuarioId: number, { nome, tipo, valor, data, categoria_id }: DadosMovimentacao) {
    const categoria = await prisma.categoria.findUnique({
        where: { id: categoria_id, usuarioId }, select: { id: true }
    });
    if (!categoria) {
        throw new AppError("Categoria não cadastrada", 404);
    }
    return { nome, tipo, valor, data: new Date(data), categoriaId: categoria_id };
}

function tratarErroDeEscrita(erro: unknown): never {
    if (erro instanceof Prisma.PrismaClientKnownRequestError) {
        if (erro.code === "P2025") {
            throw new AppError("Movimentação não encontrada", 404);
        }
        // A categoria pode ter sido removida entre a consulta e a gravação.
        if (erro.code === "P2003") {
            throw new AppError("Categoria não cadastrada", 404);
        }
    }
    throw erro;
}

export async function novaMovimentacao(usuarioId: number, move: DadosMovimentacao) {
    const data = await prepararDados(usuarioId, move);
    const registro = await prisma.movimentacao.create({ data: { ...data, usuarioId } }).catch(tratarErroDeEscrita);
    return formatarMovimentacao(registro);
}

export async function alterarMovimentacao(usuarioId: number, { id, ...move }: DadosMovimentacao & { id: number }) {
    const data = await prepararDados(usuarioId, move);
    const registro = await prisma.movimentacao.update({ where: { id, usuarioId }, data }).catch(tratarErroDeEscrita);
    return formatarMovimentacao(registro);
}

export async function removerMovimentacao(usuarioId: number, { id }: { id: number }) {
    const registro = await prisma.movimentacao.delete({ where: { id, usuarioId } }).catch(tratarErroDeEscrita);
    return formatarMovimentacao(registro);
}
