import { prisma } from "../dataBase/prisma.ts";
import { AppError } from "../errors/AppError.ts";
import { Prisma, type Movimentacao } from "../generated/prisma/client.ts";
import type { DadosMovimentacao } from "../schemas/movimentacoesSchema.ts";
import type { FiltrosExtrato } from "../schemas/extratoSchema.ts";

function formatarMovimentacao({ id, nome, tipo, valor, data, categoriaId }: Movimentacao) {
    // O Prisma lê DATE em UTC. A API representa o dia à meia-noite do servidor.
    const [dia] = data.toISOString().split("T");
    return {
        id, nome, tipo, valor: valor.toFixed(2), data: new Date(dia + "T00:00:00"),
        categoria_id: categoriaId
    };
}

export async function todasMovimentacoes(usuarioId: number, filtros: FiltrosExtrato) {
    const where: Prisma.MovimentacaoWhereInput = { usuarioId };
    if (filtros.tipo) where.tipo = filtros.tipo;
    if (filtros.categoria_id) where.categoriaId = filtros.categoria_id;
    if (filtros.inicio || filtros.fim) {
        where.data = {};
        if (filtros.inicio) where.data.gte = new Date(filtros.inicio);
        if (filtros.fim) where.data.lte = new Date(filtros.fim);
    }

    const consulta: Prisma.MovimentacaoFindManyArgs = {
        where, orderBy: [{ data: "desc" }, { id: "desc" }]
    };
    if (filtros.pagina !== undefined || filtros.limite !== undefined) {
        const limite = filtros.limite ?? 20;
        consulta.take = limite;
        consulta.skip = ((filtros.pagina ?? 1) - 1) * limite;
    }
    const registros = await prisma.movimentacao.findMany(consulta);
    return registros.map(formatarMovimentacao);
}

async function verificarDestino(
    tx: Prisma.TransactionClient, usuarioId: number, categoriaId: number, movimentacaoId?: number
) {
    // FOR SHARE deixa outros lançamentos passar, mas serializa a gravação com o arquivamento.
    const [categoria] = await tx.$queryRaw<{ arquivada: boolean }[]>`
        SELECT arquivada FROM categorias WHERE id = ${categoriaId} AND usuario_id = ${usuarioId} FOR SHARE
    `;
    if (!categoria) {
        throw new AppError("Categoria não cadastrada", 404);
    }
    if (!categoria.arquivada) return;

    if (movimentacaoId !== undefined) {
        // Confira e mantenha a categoria original mesmo que outro PUT chegue ao mesmo tempo.
        const [atual] = await tx.$queryRaw<{ categoria_id: number }[]>`
            SELECT categoria_id FROM movimentacoes WHERE id = ${movimentacaoId} AND usuario_id = ${usuarioId} FOR UPDATE
        `;
        if (!atual) throw new AppError("Movimentação não encontrada", 404);
        if (atual.categoria_id === categoriaId) return;
    }
    throw new AppError("Categoria arquivada", 409);
}

function prepararDados({ nome, tipo, valor, data, categoria_id }: DadosMovimentacao) {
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
    const registro = await prisma.$transaction(async tx => {
        await verificarDestino(tx, usuarioId, move.categoria_id);
        return tx.movimentacao.create({ data: { ...prepararDados(move), usuarioId } });
    }).catch(tratarErroDeEscrita);
    return formatarMovimentacao(registro);
}

export async function alterarMovimentacao(usuarioId: number, { id, ...move }: DadosMovimentacao & { id: number }) {
    const registro = await prisma.$transaction(async tx => {
        await verificarDestino(tx, usuarioId, move.categoria_id, id);
        return tx.movimentacao.update({ where: { id, usuarioId }, data: prepararDados(move) });
    }).catch(tratarErroDeEscrita);
    return formatarMovimentacao(registro);
}

export async function removerMovimentacao(usuarioId: number, { id }: { id: number }) {
    const registro = await prisma.movimentacao.delete({ where: { id, usuarioId } }).catch(tratarErroDeEscrita);
    return formatarMovimentacao(registro);
}
