# Comercial QuiPlus (60s) — projeto Remotion

1. Copie os trechos (nome_1.mp4, nome_2.mp4, nome_3.mp4) para `public/clips/`.
2. `npm install`
3. Ajuste `src/cuts.json`: cada corte tem `src`, `from` (segundo no comercial), `dur` e `seek` (de onde começa dentro do trecho de 8 s). Escolha um `seek` entre 0 e 7 com imagem forte (pessoas, ação, rostos), evitando créditos, telas pretas, letreiros e logos. Pode trocar o sufixo _1/_2/_3 se nenhum momento do arquivo servir. Não mude `from` nem `dur`.
4. `npm run render` → `out/quiplus-comercial-60s.mp4` (1920x1080).  `npm run render:vertical` → versão 9:16.
