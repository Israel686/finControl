-- Estrutura original do finControl. Preserve a geração dos IDs pelo PostgreSQL.
CREATE TABLE categorias (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome varchar(50) NOT NULL
);

CREATE TABLE movimentacoes (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome varchar(50) NOT NULL,
    valor numeric(12, 2) NOT NULL,
    tipo varchar(10) NOT NULL,
    data date NOT NULL,
    categoria_id integer NOT NULL REFERENCES categorias(id)
);
