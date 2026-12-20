-- Estrutura inicial exclusiva do PostgreSQL descartável de testes.
BEGIN;

DO $$
BEGIN
    IF current_database() <> 'fincontrol_test' OR current_user <> 'fincontrol_test' THEN
        RAISE EXCEPTION 'Inicialização permitida apenas no banco de testes';
    END IF;
END $$;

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

COMMENT ON DATABASE fincontrol_test IS 'fincontrol:docker-test';

COMMIT;
