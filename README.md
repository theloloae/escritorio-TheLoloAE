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
| `GET/PUT /api/settings`, `POST /api/github`, `POST /api/push-subscribe` | Configuração, GitHub, Web Push |

## Como funciona
- **Cotas** (`lib/pure.js`): 20% reserva da CEO (12% reuniões + 8% comandos); 45% alta, 23% média, 12% baixa, divididos igualmente na faixa. Teto por hora = saldo ÷ horas até 17:50.
- **Fluxo de código**: funcionário gera alteração → Viktor revisa (scan de segredos sem tokens + parecer) → commit real assinado com nome/cargo → Theo/Beto/Gabi recebem tarefas de README/teste/SEO. Com ≥5 commits em `dev`, Viktor audita e faz merge para `main`.
- **Cota zerada**: não-proativos pedem para sair (se você está online); Helena, Viktor e Caio ficam esperando as sobras das 18:00.
- **Hora extra**: sobras de quem sai viram empréstimo só para proativos com trabalho pendente; no reset (08:30) tudo volta aos donos.

`npm test` roda os testes da lógica pura (cotas, fuso, empréstimo, scan de segredos).
