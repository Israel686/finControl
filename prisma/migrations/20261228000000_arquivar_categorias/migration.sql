-- Categorias novas e já existentes começam ativas.
ALTER TABLE categorias ADD COLUMN arquivada boolean NOT NULL DEFAULT false;
