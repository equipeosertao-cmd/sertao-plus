# Vídeo convite (Enviar canal + Gráficos) com narração

1. Copie as falas geradas (n01..n11.mp3 e/ou f01..f11.mp3) para `public/narr/`.
2. `npm install`
3. Renderize a voz escolhida (F = Francisca, N = Antonio):
   - `npx remotion render src/index.ts ConviteF out/quiplus-convite-canais-horizontal.mp4 --codec=h264 --crf=20`
   - `npx remotion render src/index.ts ConviteFVertical out/quiplus-convite-canais-vertical.mp4 --codec=h264 --crf=20`
4. Normalize o volume: `ffmpeg -i entrada.mp4 -c:v copy -af loudnorm=I=-16:TP=-1.5:LRA=11 -c:a aac -b:a 192k saida.mp4`
