# App Android do QuiPlus

O app abre https://quiplus.com.br em tela cheia usando o navegador do celular por baixo (Trusted Web Activity). Tudo que muda no site aparece no app sem precisar de versão nova.

- Identificação: `br.com.quiplus.app` (não pode mudar depois de publicado).
- O arquivo `/.well-known/assetlinks.json` na raiz do site libera a tela cheia. Sem ele, ou com a impressão digital errada, aparece uma barra de endereço no topo.
- Na Play Store o Google assina o app com outra chave: copie a impressão digital SHA-256 dela em Play Console > Integridade do app e acrescente em `sha256_cert_fingerprints`, sem tirar a que já está lá.

## Gerar uma versão

1. Em `app/build.gradle`, some 1 no `versionCode` e troque o `versionName`.
2. O GitHub Actions ("App Android") compila, testa num celular virtual e guarda os arquivos sem assinatura.
3. Assine com a chave do QuiPlus, que fica fora do repositório. Sempre a mesma chave, senão o celular recusa a atualização:

```
zipalign -p -f 4 app-release-unsigned.apk quiplus.apk
apksigner sign --ks quiplus.jks --ks-key-alias quiplus quiplus.apk
jarsigner -keystore quiplus.jks -sigalg SHA256withRSA -digestalg SHA-256 app-release.aab quiplus
```
