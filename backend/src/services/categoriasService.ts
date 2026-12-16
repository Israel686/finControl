import pool from "../dataBase/db.ts";
import type { DadosCategoria } from "../schemas/categoriasSchema.ts";

type Categoria = DadosCategoria & { id: number };

export async function todasCategorias() {
    const resultado = await pool.query<Categoria>("SELECT * FROM categorias");

    return resultado.rows;
}

export async function criarCategoria(dados: DadosCategoria) {
    const { nome } = dados;

    const resultado = await pool.query<Categoria>(
        "INSERT INTO categorias (nome) VALUES ($1) RETURNING *",
        [nome]
    );

    return resultado.rows[0];
}
