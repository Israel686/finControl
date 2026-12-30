BEGIN;

-- NULL identifica os registros cuja propriedade ainda precisa ser confirmada.
ALTER TABLE categorias ADD COLUMN usuario_id integer REFERENCES usuarios(id);
ALTER TABLE movimentacoes ADD COLUMN usuario_id integer REFERENCES usuarios(id);

CREATE UNIQUE INDEX categorias_usuario_id_id_key ON categorias(usuario_id, id);
CREATE INDEX movimentacoes_usuario_id_categoria_id_idx ON movimentacoes(usuario_id, categoria_id);

-- A FK original de categoria_id segue válida inclusive para lançamentos sem dono.
ALTER TABLE movimentacoes
    ADD CONSTRAINT movimentacoes_usuario_id_categoria_id_fkey
    FOREIGN KEY (usuario_id, categoria_id) REFERENCES categorias(usuario_id, id);

COMMIT;
