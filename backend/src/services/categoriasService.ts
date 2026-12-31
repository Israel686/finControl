import { prisma } from "../dataBase/prisma.ts";
import type { DadosCategoria } from "../schemas/categoriasSchema.ts";

const camposPublicos = { id: true, nome: true } as const;

export async function todasCategorias(usuarioId: number) {
    return prisma.categoria.findMany({ where: { usuarioId }, select: camposPublicos });
}

export async function criarCategoria(usuarioId: number, dados: DadosCategoria) {
    return prisma.categoria.create({
        data: { nome: dados.nome, usuarioId }, select: camposPublicos
    });
}
