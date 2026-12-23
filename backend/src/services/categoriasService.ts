import { prisma } from "../dataBase/prisma.ts";
import type { DadosCategoria } from "../schemas/categoriasSchema.ts";

export async function todasCategorias() {
    return prisma.categoria.findMany();
}

export async function criarCategoria(dados: DadosCategoria) {
    return prisma.categoria.create({
        data: { nome: dados.nome }
    });
}
