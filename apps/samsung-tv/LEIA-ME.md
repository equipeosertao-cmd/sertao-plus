# App do QuiPlus para Samsung Smart TV (Tizen)

Esta pasta é o projeto do app para TVs Samsung (sistema Tizen).

- `config.xml`: a "ficha" do app (nome, ícone, ID `QuiPlusTV1.QuiPlus`, permissões).
- `index.html`: tela de entrada. Confere a internet e abre `https://quiplus.com.br/?app=samsung`.
- `icon.png`: ícone que aparece na lista de apps da TV.

O site, quando abre com `?app=samsung` (ou dentro do app da TV), carrega o `/tv-app.js`,
que faz o site funcionar pelo controle remoto:

- setas andam entre os itens (com destaque grande no item escolhido);
- OK abre; ao apertar Assistir, o vídeo abre em tela cheia;
- OK ou Play/Pause pausa e continua; Voltar sai da tela cheia, fecha janelas e volta de tela;
- na tela inicial, Voltar duas vezes sai do app.

Como o app abre o site, toda mudança no site já aparece no app sem mandar versão nova para a Samsung.
Só precisa de versão nova se mudar esta pasta (nome, ícone, permissões).

Para empacotar (gerar o `.wgt`) e instalar na TV, use o Tizen Studio com o certificado da Samsung.
O passo a passo completo está no guia do projeto.
