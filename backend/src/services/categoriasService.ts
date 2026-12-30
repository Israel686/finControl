import { prisma } from "../dataBase/prisma.ts";
import type { DadosCategoria } from "../schemas/categoriasSchema.ts";

const camposPublicos = { id: true, nome: true } as const;

export async function todasCategorias() {
    return prisma.categoria.findMany({ select: camposPublicos });
}

export async function criarCategoria(dados: DadosCategoria) {
    return prisma.categoria.create({
        data: { nome: dados.nome }, select: camposPublicos
    });
}
