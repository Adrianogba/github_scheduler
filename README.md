# github_scheduler

Relógio compartilhado dos projetos: um workflow do GitHub Actions que chama o
endpoint de rotinas (`/tick`) de cada API.

## ⚠️ Leia antes de usar: o horário não é confiável

O workflow pede execução **a cada 5 minutos**, mas o GitHub **não cumpre** isso.
O agendamento (`on: schedule`) é "melhor esforço": pode atrasar e pode ser
descartado.

Medido neste repositório, de 1 a 22/12/2026 (59 execuções):

| Intervalo entre execuções | Horas |
|---|---|
| Menor | 2,7 |
| Mediana | 6,8 |
| Maior | 23,6 |

Se fosse a cada 5 minutos, seriam cerca de 6 mil execuções no período.

### Problema conhecido no `tick.mjs` (ainda não corrigido)

`isDue` supõe que as execuções são pontuais. Com elas atrasadas:

- `every: N` com N maior que 5: a execução só chama o alvo se cair na janela de
  5 minutos certa. Com `every: 10`, cerca de metade das execuções é pulada
  (o log mostra `nada na vez`). Já houve um alvo cerca de 30 horas sem chamada.
- `at: "HH:MM"`: só chama se a execução cair nos 5 minutos depois do horário, o
  que quase nunca acontece. **Não use `at`** enquanto isso não mudar.

Até a correção, `every: 5` (ou menos) faz o alvo ser chamado em toda execução,
mas os intervalos de horas continuam.

### Quando serve e quando não serve

- **Serve:** limpeza, manutenção e rede de segurança, que podem atrasar um dia.
- **Não serve:** lembretes, notificações, sorteios ou cobranças com hora marcada,
  nem nada que perca o sentido se atrasar horas.

### Se for avaliar este projeto (pessoa ou IA)

1. Não presuma que o `/tick` roda a cada 5 ou 10 minutos. Confira os horários
   reais na aba Actions.
2. Execução verde não quer dizer que o alvo foi chamado: veja no log se aparece
   `nome: 200` ou `nada na vez`.
3. O `/tick` deve ser idempotente e processar **tudo o que venceu** desde a
   última vez, não só o que vence agora.
4. Se a rotina tem hora marcada, use outro relógio.

## Como funciona

- Os alvos ficam no secret `TICK_TARGETS`, uma lista JSON. O repositório é
  público: não coloque nomes de projetos nem endereços no código ou aqui.

  ```json
  [{"name": "exemplo", "url": "https://api.example.com/tick", "audience": "https://api.example.com", "every": 5}]
  ```

- Com `audience`, a chamada leva um token OIDC do GitHub. A API deve conferir a
  assinatura, a audiência, o repositório, a branch e o workflow.
- Actions → tick → Run workflow chama todos os alvos na hora, para testar.
- Testes: `node --test`.
