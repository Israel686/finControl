import pool from "../dataBase/db.ts";
import { prisma } from "../dataBase/prisma.ts";
import type { Movimentacao as RegistroPrisma } from "../generated/prisma/client.ts";
import { AppError } from "../errors/AppError.ts";
import type { DadosMovimentacao } from "../schemas/movimentacoesSchema.ts";

// O pg lê NUMERIC como texto e DATE como Date.
type Movimentacao = Omit<DadosMovimentacao, "valor" | "data"> & {
    id: number;
    valor: string;
    data: Date;
};

async function verificarCategoria(categoriaId: number) {
    const resultado = await pool.query<{ id: number }>(
        "SELECT id FROM categorias WHERE id = $1",
        [categoriaId]
    );

    if (resultado.rows.length === 0) {
        throw new AppError("Categoria não cadastrada", 404);
    }
}

export async function novaMovimentacao(move: DadosMovimentacao) {
    const { nome, tipo, valor, data, categoria_id } = move;
    await verificarCategoria(categoria_id);

    const resultado = await pool.query<Movimentacao>(
        `INSERT INTO movimentacoes
            (nome, valor, tipo, data, categoria_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [nome, valor, tipo, data, categoria_id]
    );

    return resultado.rows[0];
}

function formatarMovimentacao({ valor, data, categoriaId, ...campos }: RegistroPrisma) {
    // O Prisma lê DATE em UTC. A API representa o dia à meia-noite do servidor.
    const [dia] = data.toISOString().split("T");
    return {
        ...campos, valor: valor.toFixed(2), data: new Date(dia + "T00:00:00"),
        categoria_id: categoriaId
    };
}

export async function todasMovimentacoes() {
    const registros = await prisma.movimentacao.findMany();
    return registros.map(formatarMovimentacao);
}

export async function removerMovimentacao(move: { id: number }) {
    const { id } = move;

    const resultado = await pool.query<Movimentacao>(
        "DELETE FROM movimentacoes WHERE id = $1 RETURNING *",
        [id]
    );

    if (resultado.rows.length === 0) {
        throw new AppError("Movimentação não encontrada", 404);
    }

    return resultado.rows[0];
}

export async function alterarMovimentacao(move: DadosMovimentacao & { id: number }) {
    const { id, nome, tipo, valor, data, categoria_id } = move;
    await verificarCategoria(categoria_id);

    const resultado = await pool.query<Movimentacao>(
        `UPDATE movimentacoes
         SET nome = $1,
             valor = $2,
             tipo = $3,
             data = $4,
             categoria_id = $5
         WHERE id = $6
         RETURNING *`,
        [nome, valor, tipo, data, categoria_id, id]
    );

    if (resultado.rows.length === 0) {
        throw new AppError("Movimentação não encontrada", 404);
    }

    return resultado.rows[0];
}
