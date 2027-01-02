import assert from "node:assert/strict";
import { setTimeout as esperar } from "node:timers/promises";
import { criarSessao, pool, testeComBanco } from "./helpers.ts";

const compra = { nome: "Feira", tipo: "despesa", valor: 35.50, data: "2024-02-29" };

testeComBanco("arquivar preserva a compra, admite correção e impede novos usos da categoria", async () => {
    const ana = await criarSessao("Ana");
    const bruno = await criarSessao("Bruno");
    const mercado = await ana.cadastrarCategoria("Mercado");
    const transporte = await ana.cadastrarCategoria("Transporte");
    const mercadoBruno = await bruno.cadastrarCategoria("Mercado");
    const payload = { ...compra, categoria_id: mercado.id };
    const criar = () => ana.requisitar({ method: "POST", url: "/movimentacoes", payload });
    const inicial = await criar();
    assert.equal(inicial.statusCode, 201);
    const historico = inicial.json();
    const destino = `/categorias/${mercado.id}/arquivar`;

    assert.equal((await bruno.requisitar({ method: "PATCH", url: destino })).statusCode, 404);
    const { rows: [pendente] } = await pool.query<{ id: number }>(
        "INSERT INTO categorias (nome) VALUES ($1) RETURNING id", ["Sem dono"]
    );
    const respostaPendente = await ana.requisitar({ method: "PATCH", url: `/categorias/${pendente.id}/arquivar` });
    assert.equal(respostaPendente.statusCode, 404);
    for (let vez = 0; vez < 2; vez++) {
        const resposta = await ana.requisitar({ method: "PATCH", url: destino });
        assert.equal(resposta.statusCode, 204);
        assert.equal(resposta.body, "");
    }
    const ativas = await ana.requisitar({ method: "GET", url: "/categorias" });
    assert.deepEqual(ativas.json(), [transporte]);
    const lista = await ana.requisitar({ method: "GET", url: "/movimentacoes" });
    assert.deepEqual(lista.json(), [historico]);
    const bloqueada = await criar();
    assert.equal(bloqueada.statusCode, 409);
    assert.equal(bloqueada.json().message, "Categoria arquivada");
    const gravados = await pool.query("SELECT id, valor, categoria_id FROM movimentacoes");
    assert.deepEqual(gravados.rows, [{ id: historico.id, valor: "35.50", categoria_id: mercado.id }]);

    const url = `/movimentacoes/${historico.id}`;
    const corrigida = await ana.requisitar({ method: "PUT", url, payload: { ...payload, valor: 39.90 } });
    assert.equal(corrigida.statusCode, 200);
    assert.deepEqual(corrigida.json(), { ...historico, valor: "39.90" });
    const transferida = await ana.requisitar({ method: "PUT", url, payload: { ...payload, categoria_id: transporte.id } });
    assert.equal(transferida.statusCode, 200);
    assert.equal((await ana.requisitar({ method: "PUT", url, payload })).statusCode, 409);
    const final = await ana.requisitar({ method: "GET", url: "/movimentacoes" });
    assert.deepEqual(final.json(), [{ ...historico, categoria_id: transporte.id }]);

    const alheia = await bruno.requisitar({ method: "POST", url: "/movimentacoes", payload });
    assert.equal(alheia.statusCode, 404);
    const propria = await bruno.requisitar({ method: "POST", url: "/movimentacoes",
        payload: { ...payload, categoria_id: mercadoBruno.id }
    });
    assert.equal(propria.statusCode, 201);
    const listaBruno = await bruno.requisitar({ method: "GET", url: "/categorias" });
    assert.deepEqual(listaBruno.json(), [mercadoBruno]);
});

testeComBanco("criação concorrente aguarda o arquivamento e devolve 409 após o commit", async () => {
    const ana = await criarSessao();
    const categoria = await ana.cadastrarCategoria("Mercado");
    const conexao = await pool.connect();
    let criacao;
    try {
        await conexao.query("BEGIN");
        const { rows: [{ pid }] } = await conexao.query<{ pid: number }>(
            "UPDATE categorias SET arquivada = true WHERE id = $1 RETURNING pg_backend_pid() AS pid", [categoria.id]
        );
        criacao = ana.requisitar({ method: "POST", url: "/movimentacoes",
            payload: { ...compra, categoria_id: categoria.id }
        }).then(resposta => resposta.statusCode);
        // Confirme a espera real entre sessões antes de liberar a categoria.
        const limite = Date.now() + 4000;
        while (true) {
            const espera = await pool.query(
                "SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))", [pid]
            );
            if (espera.rowCount) break;
            assert.ok(Date.now() < limite, "A criação deveria aguardar o arquivamento");
            await esperar(20);
        }
        await conexao.query("COMMIT");
        assert.equal(await criacao, 409);
        const gravadas = await pool.query("SELECT id FROM movimentacoes");
        assert.equal(gravadas.rowCount, 0);
    } finally {
        conexao.release(true);
        await criacao;
    }
});
