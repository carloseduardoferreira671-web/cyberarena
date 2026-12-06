# Arena Competitiva (v156)

Ranking e progressão competitiva no estilo Brawl Stars + Free Fire. **Tudo é calculado no servidor** (`online-server/ranking.mjs`); o cliente só exibe (`ranking_ui.js`).

## O que tem
- **Rankings Top 1000**: Global, por Região (BR, América Latina, América do Norte, Europa, Ásia, África, Oceania) e por Personagem (Cyber, Nexus, Atlas). Mostra sua posição mesmo fora do Top 1000 (“Top X%”).
- **Tiers com divisões** (Bronze → Cyber Lenda) e **Cyber Soberano** para o Top 100 da região (como o Grandmaster do Free Fire).
- **Temporadas de 28 dias** (UTC) com **reset parcial** (acima de 500 🏆 perde 60% do excedente) e **recompensas de fim de temporada** por maior tier e por posição (Top 1000 / Top 100 regional / Top 10 / pódio global / Top 1). Itens “⏳” de temporada nunca mais voltam.
- **Histórico de partidas** (50 últimas): colocação, abates, troféus, XP, personagem, bônus usados, nº de jogadores reais. Perfil público de qualquer jogador do ranking (stats, forma recente, maestria, emblemas).
- **Estrada de Troféus**: 15 marcos do seu recorde de troféus, resgate único.
- **Missões**: 3 diárias, 3 semanais, 8 **Desafios Lendários** da temporada (difíceis/longos, com cosméticos exclusivos).
- **Maestria por personagem** (nível 1–15, ranking próprio): libera itens úteis e cosméticos do personagem.
- **Prêmios úteis** (sem depender de ter mais personagens): Boost de XP, Boost de Troféus, Escudo de Troféus, Ficha de Maestria, Troca de Missão + títulos, molduras, banners e cores de nome que aparecem no ranking.
- **Sequência de Top 3** dá troféus extras (estilo win streak).

## API (online-server)
`GET /api/leaderboard?scope=global|region|char&key=&off=&lim=` · `GET /api/player?id=` · `POST /api/rank/{me,board,missions,history,claim,equip,use,region,player}`.
`POST /api/match/finish` agora devolve também `bonus`, `streak`, `tierUp`, `mastery`, `missionsReady`.

## Região
Detectada pelo cabeçalho do país (`cf-ipcountry`, `x-vercel-ip-country`, …) ou, sem ele, pelo fuso do aparelho. Troca manual: 1 vez por temporada.

## Limitações conhecidas
- Só o `online-server/` foi atualizado. `api/index.mjs` (Vercel), `netlify/` e `server/` (Postgres) continuam com o ranking antigo.
- Perfis ficam em `players.json`/Redis como antes. Para ranking competitivo de verdade use Redis ou volume persistente.
- Abates/colocação ainda vêm do cliente (anti-cheat é outro trabalho). Perfis restaurados do backup do aparelho só entram nos rankings após 10 partidas novas.
- As recompensas cosméticas aparecem no ranking/perfil; ainda não são desenhadas dentro da partida 3D.


---
# Moderação (v157)

Tudo em `online-server/moderation.mjs` + painel `online-server/admin.html` (rota `/admin`).

## Como ligar o painel (você não precisa da conta do dono)
No Render → seu serviço → **Environment** → adicione `ADMIN_TOKEN` com uma senha longa (24+ caracteres, ex.: gere em um gerenciador de senhas). Faça deploy e abra `https://SEU-SERVIDOR.onrender.com/admin`. Sem a variável o painel fica desligado. 5 erros de token = bloqueio de 15 min por IP.
Para o estado sobreviver a reinícios, use o Redis (`REDIS_URL`/token já suportados) ou um disco persistente em `DATA_DIR`.

## Fluxo
Denúncia → **caso** → **sentinelas** analisam a conta a cada 10 min durante a janela → decisão → punição → aviso ao jogador → apelo.

## Tempos (mecânica do tempo)
| Item | Valor |
|---|---|
| Janela de observação | 72 h; 7 dias se grave (3+ denunciantes ponderados) ou reincidente; cada nova denúncia estende +24 h |
| Via rápida | prova objetiva forte (≥100 pts) decide em até 6 h |
| Ciclo dos sentinelas | 10 min (`MOD_TICK_MS`) |
| Denúncia | mesmo alvo 1x/24 h; 5/dia; mínimo 5 partidas |
| Strikes | valem 90 dias (aviso 30 dias); 30 dias limpo apaga 1 |
| Chat guardado | últimas 40 msgs por jogador, 14 dias |

## Sentinelas
Duração (vitória < 90 s, 10+ abates < 150 s), Velocidade (>11 partidas/h, +700 🏆/24 h), Estatística (win rate >75%/90%), Conluio (mesmo par 4+ vezes em 7 dias: um vence, o outro morre cedo), Chat (ofensa, ódio, ameaça real, dados pessoais, aliciamento, spam/golpe, flood), Nome, Volume de denúncias (teto 30 pts).

## Escada de punição (por categoria, pontos 20/40/60/80/100/140 = degraus 1–6)
- **hack**: aviso → ranqueado 3d → ban 7d → 30d → 90d → 365d (permanente só com humano)
- **conluio**: aviso → ranqueado 3d → 14d → ban 30d → 90d → 365d (com remoção de troféus)
- **chat**: aviso → mute 24h → 3d → 7d → 30d → ban 30d
- **spam**: aviso → mute 6h → 24h → 3d → 7d → ban 7d
- **nome**: troca automática → +mute 24h → +mute 72h → ban 3d → 7d → 30d
- **segurança**: mute preventivo 7d e **sempre humano** (nunca ban automático)
Reincidência (strikes ativos) sobe até +2 degraus.

## Salvaguardas contra punir inocente
Denúncia sozinha nunca pune; punição forte exige 2 fontes de prova (ou 1 prova forte); o bot só aplica sozinho até o degrau configurado (padrão 4º) e pede revisão acima disso; falta de prova não penaliza o denunciante (só arquivo manual por humano); apelo com revisão automática para infração leve; tudo na auditoria. Falas comuns de jogo ("vou te matar") não contam como ameaça.

## Eventos por horário
Hora Dourada (19h–21h BRT: +20% troféus em Top 3) e Fim de Semana de XP (+50% XP).

## Privacidade (LGPD)
Os chats ficam guardados por 14 dias só para moderação. Atualize sua Política de Privacidade para informar isso e o uso de análise automatizada com revisão humana/apelo. Ameaças graves e segurança de menores podem exigir acionar as autoridades: isso é decisão sua, não do bot.
Edite as listas de palavras em `moderation.mjs` (const WORDS) conforme a comunidade.

---
# v158 · Telas cheias, Ranqueada, Clubes, Replays e Passe

## Interface (paisagem, tela cheia como a Loja)
- **ARENA** (`ranking_ui.js`): abas Ranking (global/região/personagem/amigos), Ranqueada, Missões, Estrada, Maestria, Histórico (com ▶ Replay) e Prêmios.
- **CLUBE** (`club_ui.js`): Clube, Chat, Membros, Metas, Top, Buscar, Ajustes.
- **REPLAY** (`replay_ui.js`): player de minimapa.
- Lobby (`ui2/lobby_v3.css`): botão JOGAR menor, perfil/oferta compactos, trilho direito com ARENA, CLUBE, PASSE, MISSÕES e PROGRESSÃO. Personagem 3D ganha mais espaço.
- `arena_kit.js` concentra helpers/moldura; `ranking_ui.css` os estilos.

## Ranqueada (modo "RANQUEADA" no seletor de modos)
Fila separada (Batalha com `ranked`), só **RP**. Libera com 300 🏆. Ranks Bronze→Cyber Lenda (0/300/700/1200/1800/2500/3300 RP) + Cyber Soberano (Top 100 da região). Ganho cai e perda sobe em ranks altos; menos RP quando há quase só bots (anti-farm); sem escudo/boost/eventos. Reset parcial e prêmios exclusivos por temporada (tier + posição). Top 1000 global/região de RP. Só solo (sem grupo/código).

## Clubes
Até 30 membros; cargos Presidente/Vice/Sênior/Membro; tipo aberto/convite/fechado; mínimo de troféus; pedidos de entrada; chat (moderado: silenciados não falam, texto vai para os sentinelas); emblema (24 ícones × 12 cores); #código; ranking global/regional de clubes; **Metas semanais cooperativas** (vitórias por membro, prêmios para quem jogou 2+ partidas); cooldown de 6 h após sair.

## Replays
O servidor grava a Batalha (posição/vida/abates de todos 1×/s + linha de mortes), comprime em gzip e guarda **7 dias** (máx. 400). O botão ▶ aparece ~30 s após o fim. Player: play/pause, 1x/2x/4x, barra de tempo, próximo abate, lista de vivos e feed de abates.

## Passe de temporada
O **Cyber Pass** (grátis + premium) já existia. Agora segue a temporada do servidor (28 dias): na virada resgata automaticamente o que sobrou e reinicia. Missões (+40/+150/+500 XP) e metas de clube (+120 XP) dão XP de passe, além das partidas.

## Render / dados
Arquivos criados em `DATA_DIR`: `moddata.json`, `clubs.json`, `replays/`. Com Redis ligado, clubes, moderação e replays são espelhados lá (sobrevivem a reinício). Sem Redis, o disco gratuito do Render é apagado a cada deploy.


---
# v159 · Persistência sem perda, Ranqueada própria, Estrada repetível, Replay fiel

## Por que "só aparecia eu" no ranking (e o que mudou)
1. **Dados não eram guardados de verdade:** todos os jogadores iam numa única chave do Redis (limite ~1 MB por requisição no plano grátis), então o salvamento falhava quando o jogo crescia e todo reinício do Render apagava perfis.
2. **Quem voltava pelo backup do aparelho ficava escondido do ranking por 10 partidas** (regra anti-fraude minha, severa demais).
3. O backup do aparelho só guardava troféus/XP/vitórias (perdia Ranqueada, maestria, itens, cosméticos, região).

**Correções**
- `online-server/store.mjs`: Redis com **um registro por jogador/clube/caso** (só o que mudou é enviado, em pedaços < 700 KB), arquivo local com gravação atômica + `.bak`, snapshots por hora em `DATA_DIR/backups` (48 h), migração automática do formato antigo (a chave antiga fica como `...:backup-migrado`), retomada segura se o Redis cair (modo degradado, sem apagar nada, e funde quando volta) e salvamento forçado no desligamento (SIGTERM/erro fatal).
- **Backup assinado (HMAC)**: o servidor entrega ao aparelho uma cópia COMPLETA do perfil; se o servidor perder o perfil, ela é restaurada na hora e o jogador aparece no ranking imediatamente. Adulterar a cópia é recusado. Backups antigos (sem assinatura) continuam aceitos; só os implausíveis (ex.: 6000 🏆 com 1 partida) são limitados e escondidos por 5 partidas. `ALLOW_LEGACY_BACKUPS=0` desliga os antigos depois da migração.
- Painel `/admin` → aba **Dados**: status do Redis, quantas contas existem, **quantas aparecem no ranking e por que alguém não aparece**, baixar backup completo e restaurar (com cópia de segurança automática antes).

## Variáveis no Render (obrigatório para não perder nada)
`UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` (ou `KV_REST_API_URL`/`KV_REST_API_TOKEN`). Opcionais: `BACKUP_SECRET` (assinatura; se não existir é criado e guardado no próprio Redis), `STORE_REDIS_GAP_MS` (intervalo mínimo entre envios, padrão 12000), `ALLOW_LEGACY_BACKUPS`.
Consumo no Upstash: ~1 comando a cada 12 s com atividade (cabe no plano grátis).

## Ranqueada: tela própria e fila que não vira offline
- Tela **RANQUEADA** (botão no trilho do lobby): emblema grande, Caminho de Ranks com prêmios coletáveis, Top 1000 global/região, partidas com replay e regras.
- Antes, abaixo de 300 🏆 o servidor recusava a fila e o jogo caía em Batalha offline sem avisar. Agora o lobby bloqueia com a mensagem e, se o servidor recusar, o jogo volta ao lobby (a Ranqueada **nunca** vira offline).
- Dentro do jogo: abertura com seu rank, selo "⚔ RANQUEADA · rank · RP" no HUD, borda dourada e resultado em RP com barra de progresso.
- Corrigido bug de rede: resposta ilegível/cancelada era tratada como sucesso com `{}`.

## Estrada e patamares repetíveis
- **Estrada da Temporada** (itens): volta a cada temporada; "COLETAR TUDO".
- **Marcos Eternos** (cosméticos): uma vez na vida da conta.
- **Patamares da Ranqueada**: itens coletáveis assim que o rank é alcançado, toda temporada; cosméticos exclusivos chegam no fim da temporada.

## Replay v2 (fiel à partida)
Gravação de 2 amostras/s de posição, direção, vida, estado e abates de todos; cada golpe (quem, em quem, dano, tipo, local); cada morte; resultado oficial da sala. Quantização de 0,5 unidade (erro máx. ≈ 0,35) e diferença entre quadros + gzip (poucos KB). Marca **PARCIAL** se a partida foi interrompida. Testado: posições idênticas às enviadas, mortes, colocações e resultado iguais aos entregues aos jogadores.
