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
