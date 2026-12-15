import pool from "../dataBase/db.ts";

export type DadosMovimentacao = {
    nome: string;
    tipo: string;
    valor: number;
    data: string;
    categoria_id: number;
};

// O pg lê NUMERIC como texto e DATE como Date.
type Movimentacao = Omit<DadosMovimentacao, "valor" | "data"> & {
    id: number;
    valor: string;
    data: Date;
};

class ErroNaoEncontrado extends Error {
    readonly statusCode = 404;
}

async function verificarCategoria(categoriaId: number) {
    const resultado = await pool.query<{ id: number }>(
        "SELECT id FROM categorias WHERE id = $1",
        [categoriaId]
    );

    if (resultado.rows.length === 0) {
        throw new ErroNaoEncontrado("Categoria não cadastrada");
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

export async function todasMovimentacoes() {
    const resultado = await pool.query<Movimentacao>(
        "SELECT * FROM movimentacoes"
    );

    return resultado.rows;
}

export async function removerMovimentacao(move: { id: number }) {
    const { id } = move;

    const resultado = await pool.query<Movimentacao>(
        "DELETE FROM movimentacoes WHERE id = $1 RETURNING *",
        [id]
    );

    if (resultado.rows.length === 0) {
        throw new ErroNaoEncontrado("Movimentação não encontrada");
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
        throw new ErroNaoEncontrado("Movimentação não encontrada");
    }

    return resultado.rows[0];
}
