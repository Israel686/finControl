-- Identifique o banco descartável antes de permitir migrations e testes.
BEGIN;

DO $$
BEGIN
    IF current_database() <> 'fincontrol_test' OR current_user <> 'fincontrol_test' THEN
        RAISE EXCEPTION 'Inicialização permitida apenas no banco de testes';
    END IF;
END $$;

COMMENT ON DATABASE fincontrol_test IS 'fincontrol:docker-test';

COMMIT;
