CREATE TABLE usuarios (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome varchar(100) NOT NULL,
    email varchar(254) NOT NULL,
    senha_hash text NOT NULL,
    criado_em timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em timestamp(3) NOT NULL
);

CREATE UNIQUE INDEX usuarios_email_key ON usuarios(email);
