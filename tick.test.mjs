// node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isDue, parseTargets } from './tick.mjs';

const at = (iso) => Math.floor(Date.parse(iso) / 60_000);

test('intervalo: até 5 min, toda execução; maior, quando cruza o múltiplo', () => {
  assert.equal(isDue({ every: 5 }, at('2026-12-24T20:03:00Z')), true);
  assert.equal(isDue({ every: 1 }, at('2026-12-24T20:03:00Z')), true);
  // A cada 10: 20:10 está na janela (20:05, 20:10]; 20:07 não.
  assert.equal(isDue({ every: 10 }, at('2026-12-24T20:10:00Z')), true);
  assert.equal(isDue({ every: 10 }, at('2026-12-24T20:12:00Z')), true);
  assert.equal(isDue({ every: 10 }, at('2026-12-24T20:07:00Z')), false);
  // A cada 60: só a execução que passa pela hora cheia.
  const hits = [];
  for (let m = 0; m < 120; m += 5) if (isDue({ every: 60 }, at('2026-12-24T20:00:00Z') + m + 1)) hits.push(m + 1);
  assert.deepEqual(hits, [1, 61]);
});

test('horário fixo do dia (UTC), inclusive virando a meia-noite', () => {
  assert.equal(isDue({ at: '06:00' }, at('2026-12-24T06:02:00Z')), true);
  assert.equal(isDue({ at: '06:00' }, at('2026-12-24T06:05:00Z')), false);
  assert.equal(isDue({ at: '23:58' }, at('2026-12-25T00:01:00Z')), true);
  assert.equal(isDue({ at: 'xx' }, at('2026-12-24T06:00:00Z')), false);
});

test('alvos: só https com nome', () => {
  const list = parseTargets(JSON.stringify([
    { name: 'ok', url: 'https://api.example/tick', every: 10 },
    { name: 'http', url: 'http://inseguro/tick' },
    { url: 'https://sem-nome/tick' },
  ]));
  assert.deepEqual(list.map((t) => t.name), ['ok']);
  assert.deepEqual(parseTargets(''), []);
  assert.throws(() => parseTargets('{"a":1}'));
});
