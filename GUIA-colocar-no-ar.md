# Sertão Plus: como colocar no ar

A plataforma é um arquivo só: `index.html`. Sem configurar nada, ela abre em **modo demonstração**, e tudo que você cadastra fica salvo só no seu navegador. Para valer para todo mundo, siga os 4 passos abaixo. Tudo é gratuito.

## 1. Criar o projeto no Firebase (uns 10 minutos)

1. Entre em https://console.firebase.google.com com a sua conta Google e clique em **Criar projeto**. Dê o nome `sertao-plus` e conclua (pode desligar o Google Analytics).
2. **Firestore** (onde ficam os cadastros): menu *Criação > Firestore Database > Criar banco de dados*. Escolha a região `southamerica-east1 (São Paulo)` e o *modo de produção*.
3. Na aba **Regras** do Firestore, apague tudo, cole o texto abaixo, troque `SEU_EMAIL@gmail.com` pelo e-mail que você vai usar no painel e clique em **Publicar**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function admin() {
      return request.auth != null && request.auth.token.email == 'SEU_EMAIL@gmail.com';
    }
    match /conteudos/{id} { allow read: if true; allow write: if admin(); }
    match /novidades/{id} { allow read: if true; allow write: if admin(); }
    match /config/{id}    { allow read: if true; allow write: if admin(); }
  }
}
```

4. **Login do painel**: menu *Criação > Authentication > Vamos começar > E-mail/senha > Ativar*. Depois, na aba *Usuários*, clique em **Adicionar usuário** e crie o seu e-mail e senha (o mesmo e-mail das regras).
5. **Assistente de IA**: menu *Criação > AI Logic > Vamos começar* e escolha **Gemini Developer API** (é a opção gratuita, sem cartão).
6. **Pegar a configuração**: clique na engrenagem > *Configurações do projeto* > em *Seus apps*, clique no ícone `</>` (Web), dê um apelido e registre. Vai aparecer um bloco `const firebaseConfig = { ... }`. Copie só o que está entre as chaves.

## 2. Colar a configuração no arquivo

Abra o `index.html` num editor de texto (até o Bloco de Notas serve). Lá no começo tem:

```
firebase: null,
```

Troque `null` pelo que você copiou, assim:

```
firebase: { apiKey: "AIza...", authDomain: "sertao-plus.firebaseapp.com", projectId: "sertao-plus", storageBucket: "sertao-plus.appspot.com", messagingSenderId: "123...", appId: "1:123...:web:abc..." },
```

Salve o arquivo. Essas chaves podem ficar no site sem problema: quem protege os dados são as regras do passo 1.

## 3. Hospedar de graça

O jeito mais simples é o **Netlify Drop**:

1. Coloque o `index.html` sozinho numa pasta chamada `sertao-plus`.
2. Abra https://app.netlify.com/drop, crie uma conta grátis e arraste a pasta para a página.
3. Em segundos você recebe um link do tipo `https://nome-qualquer.netlify.app`. Em *Site configuration > Change site name* dá para trocar para algo como `sertaoplus.netlify.app`.
4. Para atualizar no futuro, é só arrastar a pasta de novo na aba *Deploys*.

Os cadastros (programas, capas, episódios) **não** precisam de novo envio: você faz tudo pelo painel e aparece na hora para o público.

## 4. Incorporar no Google Sites

1. No Google Sites, abra a página onde a plataforma vai ficar.
2. No menu da direita, clique em **Inserir > Incorporar**, aba **Por URL**, e cole o link do Netlify.
3. Escolha a opção de **página inteira** e estique o quadro até ocupar toda a largura e altura.
4. Publique o site.

## Usando o painel

- Abra o site e toque no ícone de pessoa no canto superior direito (ou acrescente `#admin` no fim do link). Entre com o e-mail e senha do passo 1.4.
- **Conteúdos > Adicionar conteúdo**: escolha o tipo (Programa, Podcast, Série, Filme, Especial ou Leitura), preencha nome, gênero, classificação indicativa, sobre, capa (em pé, 2:3) e, se quiser, um banner deitado para o destaque. Depois adicione episódios ou capítulos, cada um com link do YouTube, código de incorporação do Sua Música (no Sua Música: Compartilhar > Incorporar, copie o código que começa com `<iframe`), ou texto para leitura. Vídeo e áudio tocam dentro da própria plataforma.
- **Novidades**: avisos que aparecem na aba Novidades.
- **Ao vivo e ajustes**: link M3U8 da web TV, link do stream da web rádio e a grade de programação de cada uma (horário, dias da semana, nome do programa). O Ao vivo mostra sozinho o que está passando agora, o que vem a seguir e um botão com a programação completa.
- **Personalizar**: nome da plataforma, logo, texto do rodapé e cor de destaque.

## Bom saber

- O navegador não toca RTMP. Use o link **M3U8** da TV no painel; o RTMP continua servindo para você transmitir.
- O link da TV e da rádio precisa começar com `https://`, senão o navegador bloqueia dentro do site.
- A IA gratuita do Gemini tem um limite de uso por dia. Se passar do limite, o assistente continua funcionando com a busca simples pelo catálogo.
- Cada capa enviada é reduzida automaticamente para carregar rápido.
