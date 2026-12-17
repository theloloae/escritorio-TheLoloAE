# Escritório Virtual na Cobertura — Etapa 1 (backend)

Serverless na Vercel + Supabase (Postgres/Realtime) + Gemini + GitHub (Octokit) + WhatsApp Cloud API.

## Subir (rápido)
```bash
git remote add origin https://github.com/SEU-USUARIO/escritorio-virtual.git
git push -u origin main        # com o repo importado na Vercel, o deploy é automático
```
Antes do primeiro deploy: rode a migração no Supabase e preencha as variáveis na Vercel (passos abaixo).

## Deploy
1. **Supabase**: crie o projeto, rode `supabase/migrations/20261214000000_init.sql` no SQL Editor (ou `supabase link` + `supabase db push`). Crie um usuário em *Auth → Users* para a Eloá (o Realtime do front lê as tabelas com esse login; escrita só pelo backend).
2. **Vercel**: importe o repositório, copie as variáveis de `.env.example` em *Settings → Environment Variables* e faça o deploy.
3. **Planos**: Cron Jobs a cada 10 min exigem **Vercel Pro** (Hobby só permite 1×/dia). Os horários no `vercel.json` estão em **UTC** (Brasília = UTC−3): reset 08:30, daily 09:05, tick 08:50–21:00.
4. **Configurar** (header `x-ceo-token: $CEO_API_TOKEN`): `PUT /api/settings` com `{"github":{"owner":"..","repo":".."},"github_pat":"..","daily_budget":180000}`. Para criar repositório novo: `POST /api/github {"action":"create_repo","name":"..."}`.
5. **WhatsApp**: em developers.facebook.com cole `https://SEU-APP.vercel.app/api/whatsapp-webhook` com o `WHATSAPP_VERIFY_TOKEN`. Texto livre só é entregue dentro da janela de 24 h após sua última mensagem (regra da Meta).

## Rotas (todas exigem `x-ceo-token`, exceto cron/health/webhook)
| Rota | Função |
|---|---|
| `GET/POST /api/internal-chat` | Mensageiro: histórico + atalhos; resposta pronta (0 tokens) ou mensagem livre (reserva de 8%) |
| `POST /api/presence` | Batimento da Eloá (online/offline) a cada ~30 s |
| `GET/POST /api/decisions` | Cota zerada (aceitar/negar/pedir emprestado) e ideias (explicar/autorizar/adiar/recusar) |
| `GET/PATCH/DELETE /api/topics` | Assuntos pendentes (marcar pauta / excluir) |
| `GET/POST/PATCH/DELETE /api/hr` | Contratar, editar, demitir, liberar verba extra |
| `GET/PUT /api/settings`, `POST /api/github`, `POST /api/presence (Web Push)` | Configuração, GitHub, Web Push |

## Etapa 2 — o escritório (front-end em `public/`)
Canvas 2D em pixel art, sem build e sem dependências (Supabase é carregado por ESM só ao logar). Abra `/?demo=1` para ver sem backend.
- **Variáveis extras na Vercel:** `SUPABASE_ANON_KEY` e `CEO_EMAIL`. Crie o usuário da Eloá em *Supabase → Auth → Users* com esse e-mail: o site pede login e usa o Realtime com essa conta.
- **Planta:** 6 salas privativas (Diretoria em roxo + 5), Sala Grande com 12 vagas de mesa (5 ocupadas, o resto livre para contratações), reunião, copa com mural, lounge com pet, sanitários, almoxarifado/TI e hall com elevadores. Fora do prédio: fachada, rua, estacionamento com vaga VIP e floresta (use *Vista externa*).
- **Tempo real:** o status de cada funcionário vira lugar + animação (andar, digitar, ler, café, falar, mão levantada, celular) e expressão pelo humor. Chegada e saída de carro, elevador que abre, balões e 💡 de ideias pendentes.
- **Clima e luz:** geolocalização (fallback São Paulo) + Open-Meteo a cada 20 min: nascer/pôr do sol, nublado, chuva e tempestade. Cada cômodo acende por presença; depois das 18:00 só ficam acesas as mesas de quem está de hora extra e uma luz baixa no lounge.
- **Controles:** arrastar/pinçar/rolar para navegar, *Seguir Eloá*, paredes (altas, recortadas, baixas).
- **Cliques (para a Etapa 3):** disparam `office:employee`, `office:notebook`, `office:mural` e `office:ceo-desk` em `window`.
- **Testar rápido:** `?demo=1&hour=21.5&weather=rain&walls=raised&zoom=3` (no demo: tecla `P` liga/desliga a Eloá, `L`/`A` saída/chegada da Maya).

## Como funciona
- **Cotas** (`lib/pure.js`): 20% reserva da CEO (12% reuniões + 8% comandos); 45% alta, 23% média, 12% baixa, divididos igualmente na faixa. Teto por hora = saldo ÷ horas até 17:50.
- **Fluxo de código**: funcionário gera alteração → Viktor revisa (scan de segredos sem tokens + parecer) → commit real assinado com nome/cargo → Theo/Beto/Gabi recebem tarefas de README/teste/SEO. Com ≥5 commits em `dev`, Viktor audita e faz merge para `main`.
- **Cota zerada**: não-proativos pedem para sair (se você está online); Helena, Viktor e Caio ficam esperando as sobras das 18:00.
- **Hora extra**: sobras de quem sai viram empréstimo só para proativos com trabalho pendente; no reset (08:30) tudo volta aos donos.

`npm test` roda os testes da lógica pura (cotas, fuso, empréstimo, scan de segredos).

## Etapa 3 — HUD, primeira pessoa e PWA

- **HUD**: barra de tokens (verde→vermelho, saldo exato, reserva da Eloá, contagem até 17:50/reinício), relógio America/Sao_Paulo, clima, paredes (Altas/Recortadas/Baixas), celular com contador, som (5 atmosferas + efeitos) e retratos da equipe com humor (clique = autoavaliação + **Liberar Verba Extra**).
- **Pop-up de cota zerada** com Aceitar Saída / Negar / Mandar Pedir Emprestado; **Mural** (post-its de commits, bugs e Funcionário da Semana).
- **Modos em 1ª pessoa**: A) clique no PC da Eloá (GitHub, WhatsApp, Reunião, Monitoramento, RH); B) reunião (Convocar → equipe e Eloá caminham até a sala → quadro, mão levantada, fala só da Helena e dos especialistas, Encerrar vira tarefas); C) clique no 💡; D) clique na caderneta; E) botão 📱.
- **PWA**: `manifest.json`, `sw.js`, push (VAPID). Gere as chaves com `npx web-push generate-vapid-keys` e preencha `VAPID_*` + `VAPID_SUBJECT` na Vercel; depois use 🔊 → "Ativar notificações".
- Demonstração sem backend: `/?demo=1`.

## Plano gratuito (Hobby) da Vercel

- Só **11 funções** (limite 12) e **sem crons sub-diários**: a rotina roda por `api/cron?job=tick|standup|reset`, disparada pelo GitHub Actions (`.github/workflows/rotina.yml`, secrets `APP_URL` e `CRON_SECRET`) e também a cada 5 min pelo próprio site aberto.
