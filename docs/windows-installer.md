# Instalador e atualizações do Windows

O FinanceFlow 0.1 BETA tem duas formas de instalação:

- **Aplicativo web:** no site do FinanceFlow, abra Configurações e selecione **Instalar no dispositivo**. O service worker guarda a interface no dispositivo e a própria tela de configurações pode procurar e aplicar atualizações.
- **Aplicativo Windows:** baixe o instalador na página de [releases do GitHub](https://github.com/KaykyFerro/FinanceFlow/releases/latest). O instalador NSIS x64 cria atalhos no menu Iniciar e na área de trabalho. Dentro do programa, use **Configurações → Instalação e atualizações** para verificar, baixar e instalar uma nova versão.

O aplicativo Windows abre a versão web publicada do FinanceFlow, mantém seus dados locais no perfil do aplicativo e usa o feed de releases do GitHub para atualizar o executável. O OAuth do Drive continua usando a origem pública do GitHub Pages.

## Publicar uma versão

1. Atualize a versão em `package.json` e o rótulo/versão em `config.js`.
2. Troque o nome do cache em `service-worker.js` para a mesma versão, para que os dispositivos instalados recebam a nova interface.
3. Atualize `RELEASE_NOTES.md`.
4. Envie a alteração para `main` e crie uma tag igual à versão com prefixo `v`, como `v0.1.0-beta.3`.
5. O workflow `.github/workflows/windows-installer.yml` compila o instalador no Windows e anexa o executável e os manifestos de atualização ao prerelease. Os aplicativos instalados encontram esse release pelo botão **Verificar atualizações**.

O workflow requer `contents: write` do `GITHUB_TOKEN`, já configurado. Não é necessário salvar uma chave pessoal de publicação no repositório.
