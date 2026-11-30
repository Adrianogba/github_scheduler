// Relógio dos projetos: roda a cada 5 minutos (GitHub Actions) e chama o
// /tick de quem está na vez. Os alvos vêm do secret TICK_TARGETS (JSON); o
// log mostra só o nome e o código de resposta, nunca o endereço.
//
// Cada chamada leva um token OIDC do GitHub com a audiência do alvo: a API
// confere a assinatura, o repositório, a branch e o workflow. Sem segredo.

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Janela de cada execução, em minutos (o intervalo do agendamento). */
export const WINDOW = 5;

/**
 * Diz se o alvo está na vez no minuto `now` (minutos desde 1970, UTC).
 * - every: N minutos (N ≤ janela = toda execução).
 * - at: "HH:MM" UTC, uma vez por dia.
 * A janela é (now - WINDOW, now]: atrasos do GitHub podem pular uma vez de
 * quem tem intervalo maior que a janela; os /tick são idempotentes e as APIs
 * também rodam as rotinas quando estão em uso, então só atrasa.
 */
export function isDue(target, now) {
  if (target.every) {
    const n = Math.max(1, Math.floor(target.every));
    if (n <= WINDOW) return true;
    return Math.floor(now / n) !== Math.floor((now - WINDOW) / n);
  }
  if (target.at) {
    const m = /^(\d{2}):(\d{2})$/.exec(target.at);
    if (!m) return false;
    const minuteOfDay = Number(m[1]) * 60 + Number(m[2]);
    const dayStart = now - (now % 1440);
    for (const t of [dayStart + minuteOfDay, dayStart - 1440 + minuteOfDay]) {
      if (t > now - WINDOW && t <= now) return true;
    }
    return false;
  }
  return false;
}

/** Lê e valida a lista de alvos. */
export function parseTargets(raw) {
  const list = JSON.parse(raw || '[]');
  if (!Array.isArray(list)) throw new Error('TICK_TARGETS deve ser uma lista');
  return list.filter((t) => t && typeof t.name === 'string' && typeof t.url === 'string' && /^https:\/\//.test(t.url));
}

async function oidcToken(audience) {
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const token = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !token) throw new Error('sem permissão id-token no workflow');
  const res = await fetch(`${url}&audience=${encodeURIComponent(audience)}`, { headers: { Authorization: `bearer ${token}` } });
  if (!res.ok) throw new Error(`token OIDC: ${res.status}`);
  return (await res.json()).value;
}

async function call(target) {
  const headers = { 'Content-Length': '0' };
  if (target.audience) headers.Authorization = `Bearer ${await oidcToken(target.audience)}`;
  const res = await fetch(target.url, { method: 'POST', headers, signal: AbortSignal.timeout(30_000) });
  return res.status;
}

async function main() {
  const targets = parseTargets(process.env.TICK_TARGETS);
  // Endereços viram segredo no log, por garantia (o mascaramento do GitHub
  // só pega o texto exato do secret inteiro).
  for (const t of targets) console.log(`::add-mask::${t.url}`);

  const now = Math.floor(Date.now() / 60_000);
  // Execução manual (Actions → Run workflow): chama todos, para testar.
  const force = process.env.TICK_FORCE === 'true';
  const due = force ? targets : targets.filter((t) => isDue(t, now));
  if (due.length === 0) {
    console.log('nada na vez');
    return;
  }
  const results = await Promise.allSettled(due.map(call));
  let failed = 0;
  results.forEach((r, i) => {
    const name = due[i].name;
    if (r.status === 'fulfilled' && r.value >= 200 && r.value < 300) {
      console.log(`${name}: ${r.value}`);
    } else {
      failed++;
      // Sem o endereço na mensagem: só o código ou o tipo de erro.
      const why = r.status === 'fulfilled' ? r.value : (r.reason && r.reason.name) || 'erro';
      console.log(`::warning::${name}: ${why}`);
    }
  });
  // Falha visível no Actions (e e-mail do GitHub) quando algum alvo falhou.
  if (failed > 0) process.exitCode = 1;
}

// Só roda quando chamado direto (`node tick.mjs`), não quando os testes importam.
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await main();
}
