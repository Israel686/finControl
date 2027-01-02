import { prisma } from "../dataBase/prisma.ts";
import { AppError } from "../errors/AppError.ts";
import type { DadosCategoria } from "../schemas/categoriasSchema.ts";

const camposPublicos = { id: true, nome: true } as const;

export async function todasCategorias(usuarioId: number) {
    return prisma.categoria.findMany({ where: { usuarioId, arquivada: false }, select: camposPublicos });
}

export async function arquivarCategoria(usuarioId: number, id: number) {
    const resultado = await prisma.categoria.updateMany({
        where: { id, usuarioId }, data: { arquivada: true }
    });
    if (resultado.count === 0) throw new AppError("Categoria não cadastrada", 404);
}

export async function criarCategoria(usuarioId: number, dados: DadosCategoria) {
    return prisma.categoria.create({
        data: { nome: dados.nome, usuarioId }, select: camposPublicos
    });
}
