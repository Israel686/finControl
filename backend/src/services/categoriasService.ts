import pool from "../dataBase/db.ts";

type Categoria = {
    id: number;
    nome: string;
};

export async function todasCategorias() {
    const resultado = await pool.query<Categoria>("SELECT * FROM categorias");

    return resultado.rows;
}

export async function criarCategoria(dados: Pick<Categoria, "nome">) {
    const { nome } = dados;

    const resultado = await pool.query<Categoria>(
        "INSERT INTO categorias (nome) VALUES ($1) RETURNING *",
        [nome]
    );

    return resultado.rows[0];
}
