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
