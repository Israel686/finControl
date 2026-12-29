import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 32768;
const r = 8;
const p = 3;
const prefixo = `scrypt$${N}$${r}$${p}$`;

function derivarChave(senha: string, sal: Buffer) {
    return new Promise<Buffer>((resolve, reject) => {
        scrypt(senha, sal, 64, { N, r, p, maxmem: 64 * 1024 * 1024 }, (erro, resultado) => {
            if (erro) reject(erro);
            else resolve(resultado);
        });
    });
}

export async function gerarHashSenha(senha: string) {
    const sal = randomBytes(16);
    const chave = await derivarChave(senha, sal);
    return `${prefixo}${sal.toString("hex")}$${chave.toString("hex")}`;
}

export async function conferirSenha(senha: string, hash?: string) {
    // Aceite somente o formato e os custos usados no cadastro.
    const partes = hash?.startsWith(prefixo)
        ? /^([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(hash.slice(prefixo.length))
        : null;
    // Faça a mesma derivação quando o e-mail for desconhecido.
    const sal = partes ? Buffer.from(partes[1], "hex") : Buffer.alloc(16);
    const chave = await derivarChave(senha, sal);
    return !!partes && timingSafeEqual(chave, Buffer.from(partes[2], "hex"));
}
