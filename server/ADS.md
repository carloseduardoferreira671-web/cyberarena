# Anúncios, roleta e prêmios (v213)

Contas online: tudo é decidido no servidor (`ad_spin`, `ad_pass`, `unlock_character`, `set_title`, `use_boost`, sorteio de personagem em caixas).

Segurança do anúncio:
1. O app pede `POST /api/ads/nonce` antes de abrir o vídeo (código único, 10 min, só da própria conta).
2. O comando só vale com esse código, uma única vez. Sem SSV: exige >= `ADS_MIN_WATCH_MS` (padrão 4000) desde o pedido.
3. Com SSV (recomendado em produção): no AdMob, em cada bloco de recompensa, ative "Verificação do lado do servidor" e use
   `https://SEU-SERVIDOR/api/ads/ssv`. Defina `ADS_SSV_REQUIRED=true` no Render. O app envia `userId` = Cyber ID e `customData` = código.
4. Limites diários (5 giros, 3 patamares) ficam na conta (`state.ad`), dia no fuso UTC-3. O servidor guarda o código em memória (1 instância).

Contas locais/convidado continuam com limites no aparelho (não dá para impedir edição local).
