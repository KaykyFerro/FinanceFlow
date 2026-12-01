<!-- FinanceFlow | documentação principal -->

<p align="center">
  <img src="frontend/assets/financeflow-logo.svg" alt="FinanceFlow" width="220">
</p>

<h1 align="center">FinanceFlow</h1>

<p align="center">
  Gestão financeira e controle de estoque para pequenos negócios.
  <br>
  Organize lojas, caixa, compras, vendas e produtos em uma interface web ou aplicativo Windows.
</p>

<p align="center">
  <a href="https://github.com/KaykyFerro/FinanceFlow/releases/latest"><img src="https://img.shields.io/github/v/release/KaykyFerro/FinanceFlow?display_name=tag&include_prereleases&style=for-the-badge" alt="Última versão"></a>
  <a href="https://github.com/KaykyFerro/FinanceFlow/actions/workflows/static.yml"><img src="https://img.shields.io/github/actions/workflow/status/KaykyFerro/FinanceFlow/static.yml?branch=main&label=GitHub%20Pages&style=for-the-badge" alt="Deploy GitHub Pages"></a>
  <a href="https://github.com/KaykyFerro/FinanceFlow/actions/workflows/windows-installer.yml"><img src="https://img.shields.io/github/actions/workflow/status/KaykyFerro/FinanceFlow/windows-installer.yml?branch=main&label=Windows%20Installer&style=for-the-badge" alt="Build Windows"></a>
  <img src="https://img.shields.io/badge/Platform-Web%20%7C%20Windows-2563EB?style=for-the-badge" alt="Web e Windows">
  <img src="https://img.shields.io/badge/Status-Beta-F59E0B?style=for-the-badge" alt="Beta">
</p>

---

## Visão geral

O **FinanceFlow** é uma aplicação de gestão para pequenos negócios que reúne fluxo financeiro, caixa e estoque. O projeto foi construído como uma aplicação web estática, que pode funcionar diretamente no navegador, ser instalada como PWA ou aberta em um aplicativo Windows baseado em Electron.

Os dados são armazenados primeiro no próprio dispositivo, usando **IndexedDB**. A sincronização compartilhada é opcional e utiliza uma pasta do **Google Drive** escolhida pelo usuário. Não existe uma API própria, servidor de aplicação, banco PostgreSQL ou sistema de contas FinanceFlow nesta versão.

**Aplicação publicada:** [abrir FinanceFlow](https://kaykyferro.github.io/FinanceFlow/)

## Funcionalidades

### Gestão de lojas

- Cadastro e seleção de mais de uma loja.
- Dados separados por loja: contas, categorias, orçamentos, lançamentos, produtos e movimentações de estoque.
- Configuração independente para cada operação.

### Financeiro e fluxo de caixa

- Registro de receitas e despesas.
- Contas com saldo inicial e saldo calculado a partir dos lançamentos.
- Categorias para organizar as movimentações.
- Orçamentos mensais.
- Visão de fluxo de caixa e relatórios.
- Histórico de operações associado à loja ativa.

Os saldos são derivados dos registros financeiros. O aplicativo não depende de um saldo duplicado que precise ser atualizado manualmente a cada operação.

### Produtos e estoque

- Cadastro de produtos com SKU, unidade, custo, preço de venda e estoque mínimo.
- Imagem por produto, redimensionada antes de ser armazenada.
- Histórico de movimentações de estoque.
- Ajustes de estoque com justificativa.
- Registro de compras e vendas integrado ao financeiro.

**Compra:** registra a compra, aumenta o estoque de cada item e cria uma despesa pelo valor total na conta selecionada.

**Venda:** reduz o estoque e registra a receita na conta selecionada.

As operações relacionadas são gravadas em conjunto para manter o estoque e o caixa consistentes. Compras, vendas e movimentos vinculados não devem ser tratados como lançamentos independentes para exclusão.

### Sincronização colaborativa com Google Drive

O Drive é opcional. Sem configuração do Google, o FinanceFlow funciona normalmente em um único dispositivo.

Quando conectado:

- O usuário escolhe explicitamente uma pasta no Google Drive pelo seletor oficial.
- Cada alteração local gera um evento versionado.
- Os eventos são enviados em pequenos arquivos JSON, sem sobrescrever um arquivo mestre compartilhado.
- Outros dispositivos consultam a pasta e incorporam eventos ainda não processados.
- Alterações de cadastro são mescladas por campo.
- Compras, vendas e movimentações são registros de evento, permitindo somar operações simultâneas sem substituir o histórico umas das outras.
- A sincronização automática verifica alterações a cada 15 segundos enquanto o token do Google estiver válido.
- O botão **Atualizar agora** solicita uma sincronização manual.
- É possível importar todas as lojas e configurações da pasta selecionada.

A colaboração exige que todos os participantes tenham permissão de edição na mesma pasta do Drive. O FinanceFlow não compartilha a pasta automaticamente.

> O modelo de eventos reduz conflitos de gravação, mas não substitui backups. Faça cópias periódicas dos dados importantes.

### Instalação e atualizações

- Instalação como aplicativo web (PWA), quando suportada pelo navegador.
- Cache da interface por Service Worker.
- Instalador Windows x64 baseado em Electron e NSIS.
- Verificação, download e aplicação de atualizações pelo próprio aplicativo Windows.
- Verificação de atualizações da versão web pela interface de configurações.

## Como os dados funcionam

```mermaid
flowchart TD
    UI["Interface FinanceFlow"] --> APP["Lógica da aplicação"]
    APP --> LOCAL["IndexedDB local"]
    APP --> EVENTS["Fila de eventos locais"]
    EVENTS --> DRIVE["Google Drive opcional"]
    DRIVE --> PACKETS["Arquivos JSON de eventos"]
    PACKETS --> MERGE["Validação e merge por ID/campo"]
    MERGE --> LOCAL
    LOCAL --> BALANCE["Saldos, caixa e estoque calculados"]
    BALANCE --> UI
```

### Armazenamento local

O banco IndexedDB é criado no perfil do navegador ou no perfil de dados do aplicativo Windows. Portanto, o armazenamento local de um navegador não é automaticamente compartilhado com outro navegador ou dispositivo.

### Sincronização por eventos

O FinanceFlow não envia um arquivo JSON completo para substituir o banco compartilhado. Cada alteração vira um pacote de eventos com identificadores próprios. Os clientes baixam pacotes novos e aplicam as alterações por entidade.

Nas edições simultâneas de campos da mesma entidade, a aplicação utiliza uma ordenação determinística por horário do evento, identificador do dispositivo/ator e identificador do evento. Movimentações financeiras e de estoque são tratadas como registros separados, em vez de sobrescrever um total compartilhado.

### Autorização Google

O projeto usa Google Identity Services, Google Drive API v3 e Google Picker. O escopo solicitado para arquivos é `drive.file`, limitado aos arquivos criados pelo aplicativo ou selecionados pelo usuário no Picker.

Os tokens de acesso permanecem em memória e não são gravados no armazenamento de dados do FinanceFlow. Depois de recarregar a página ou expirar a autorização, pode ser necessário conectar a conta Google novamente.

## Instalação e uso

### Aplicação web

Acesse:

**[https://kaykyferro.github.io/FinanceFlow/](https://kaykyferro.github.io/FinanceFlow/)**

O FinanceFlow pode ser usado diretamente no navegador. Para instalar como aplicativo, abra **Configurações → Instalação e atualizações** e selecione **Instalar no dispositivo**, quando a opção estiver disponível. Também é possível usar o menu de instalação do navegador.

### Aplicativo Windows

1. Abra a página de [Releases](https://github.com/KaykyFerro/FinanceFlow/releases/latest).
2. Baixe o instalador `FinanceFlow-Setup-X.Y.Z.exe`.
3. Execute o instalador NSIS para Windows x64.
4. Abra o FinanceFlow pelo atalho criado no menu Iniciar ou na área de trabalho.

O aplicativo Windows abre a versão web publicada e mantém os dados no perfil local do Electron. As atualizações do aplicativo desktop são distribuídas pelos GitHub Releases.

## Executar localmente

### Requisitos

- Node.js 22 (recomendado para acompanhar o workflow do instalador).
- npm.
- Navegador moderno com suporte a JavaScript, IndexedDB e Service Worker.

### Iniciar servidor local

Clone o repositório:

```powershell
git clone https://github.com/KaykyFerro/FinanceFlow.git
cd FinanceFlow
```

Inicie o servidor estático:

```powershell
npm run serve
```

Acesse [http://localhost:8000](http://localhost:8000).

O modo local funciona sem credenciais Google. Para usar o Drive, configure as credenciais descritas na próxima seção.

### Executar o aplicativo desktop em desenvolvimento

Instale as dependências:

```powershell
npm ci
```

Inicie o Electron:

```powershell
npm run start:desktop
```

O aplicativo desktop de desenvolvimento carrega a URL publicada do FinanceFlow, conforme definido em `desktop/main.cjs`. Para testar alterações de interface localmente, use o servidor web com o navegador ou ajuste temporariamente a URL de desenvolvimento no código do desktop.

### Gerar instalador Windows

Com Node.js e npm instalados:

```powershell
npm ci
npm run dist:windows
```

O Electron Builder gera o instalador NSIS x64 no diretório `release/`.

O workflow oficial de publicação é `.github/workflows/windows-installer.yml` e é acionado por tags `v*` ou manualmente pelo GitHub Actions.

## Configurar Google Drive

A configuração do Drive precisa ser feita pelo responsável pela implantação, pois as credenciais OAuth pertencem a um projeto Google Cloud.

1. Crie ou selecione um projeto no [Google Cloud Console](https://console.cloud.google.com/).
2. Habilite **Google Drive API** e **Google Picker API**.
3. Configure a tela de consentimento OAuth e os usuários de teste/publicação.
4. Crie um OAuth Client ID do tipo **Web application**.
5. Cadastre as origens autorizadas, incluindo:
   - `https://kaykyferro.github.io`
   - `http://localhost:8000`
6. Crie uma chave de API para o Picker e restrinja-a aos domínios e APIs necessários.
7. No FinanceFlow, abra **Configurações → Google Drive** e informe:
   - ID do cliente OAuth;
   - chave da API;
   - número do projeto Google.

Consulte o guia completo: [Configuração do Google Drive](docs/google-drive-setup.md).

### Compartilhar uma loja entre dispositivos

1. No primeiro dispositivo, conecte a conta Google.
2. Crie ou selecione a pasta compartilhada do FinanceFlow.
3. No próprio Google Drive, compartilhe essa pasta com as outras contas como **Editor**.
4. Nos demais dispositivos, use as mesmas credenciais do aplicativo, conecte a conta convidada e selecione a mesma pasta no Picker.
5. Utilize **Importar todas as lojas do Drive** para carregar os dados compartilhados.

Não compartilhe essa pasta com pessoas que não devem ter acesso às informações financeiras e de estoque da loja.

### Configuração centralizada da implantação

As credenciais públicas do cliente Google também podem ser definidas em `config.js`. Esse arquivo aceita somente identificadores públicos do lado do cliente. **Nunca coloque um client secret nele.**

Os valores inseridos pelo usuário nas configurações são mantidos no armazenamento local daquele navegador.

## Dados, privacidade e backups

- Cadastros, lançamentos e imagens de produtos são armazenados no IndexedDB local.
- Sem Drive, os registros ficam restritos ao perfil do navegador/aplicativo em que foram criados.
- Quando conectado, o aplicativo acessa a pasta escolhida pelo usuário.
- O token OAuth fica em memória e precisa ser renovado após expiração ou recarga.
- Fotos de produtos são redimensionadas para até 640 pixels antes de serem salvas.
- O menu **Configurações → Dados neste dispositivo** oferece backup JSON e restauração/mesclagem.
- A pasta compartilhada do Drive deve ser protegida pelas permissões do próprio Google Drive.

**Recomendação:** mantenha backups JSON periódicos fora do dispositivo principal. Sincronização não é a mesma coisa que backup.

## Estrutura do projeto

```text
FinanceFlow/
├── .github/workflows/
│   ├── static.yml             # Deploy no GitHub Pages
│   └── windows-installer.yml  # Build e publicação do Windows
├── desktop/
│   ├── main.cjs               # Processo principal Electron e atualizador
│   └── preload.cjs            # Ponte segura para recursos do desktop
├── docs/
│   ├── architecture.md        # Modelo de dados e arquitetura
│   ├── google-drive-setup.md  # Configuração OAuth e Drive
│   └── windows-installer.md   # Build e releases do Windows
├── frontend/assets/           # Ícones e identidade visual
├── js/
│   ├── app.js                 # Telas, formulários e operações
│   ├── data.js                # IndexedDB, eventos, merge e backup
│   ├── drive.js               # OAuth, Picker e sincronização
│   └── installer.js           # Instalação PWA e atualizações
├── scripts/
│   ├── generate-icons.ps1     # Geração de ícones Windows
│   └── serve.mjs              # Servidor HTTP local
├── config.js                  # Configuração pública opcional do Google
├── index.html                 # Shell da aplicação
├── manifest.webmanifest       # Manifest PWA
├── service-worker.js          # Cache e ciclo de atualização web
├── styles.css                 # Layout e estilos
└── package.json               # Scripts e dependências desktop
```

## Tecnologias

| Tecnologia | Uso |
|---|---|
| HTML5, CSS e JavaScript | Aplicação web e interface |
| IndexedDB | Persistência local dos dados |
| Service Worker / Web App Manifest | Instalação PWA e cache da interface |
| Google Identity Services | Autorização OAuth |
| Google Drive API v3 | Armazenamento e sincronização de eventos |
| Google Picker | Seleção explícita da pasta compartilhada |
| Electron 45 | Aplicativo desktop Windows |
| electron-builder / NSIS | Geração do instalador Windows |
| electron-updater | Atualizações do aplicativo desktop |
| GitHub Pages / Actions | Hospedagem estática e automação de publicação |

## Documentação adicional

- [Arquitetura e modelo de sincronização](docs/architecture.md)
- [Configuração do Google Drive](docs/google-drive-setup.md)
- [Build e publicação do instalador Windows](docs/windows-installer.md)
- [Notas da versão](RELEASE_NOTES.md)

## Limitações conhecidas

- O FinanceFlow não possui backend próprio, autenticação própria, API REST ou banco de dados centralizado.
- Os dados locais pertencem ao perfil do navegador ou do aplicativo desktop.
- A sincronização com Drive exige configuração OAuth válida, conexão com a internet e permissão de edição na pasta compartilhada.
- Tokens Google expiram e podem exigir reconexão.
- O aplicativo desktop Windows carrega a versão web hospedada no GitHub Pages; a interface não é empacotada como uma cópia local independente.
- O instalador Windows publicado é direcionado a x64.
- A aplicação está identificada como **BETA**; mantenha backups antes de operações importantes.

## Licença

Não foi encontrado um arquivo `LICENSE` na raiz do repositório durante esta revisão. Portanto, **a licença do FinanceFlow não está declarada neste repositório**. Não presuma que o código esteja sob MIT, GPL ou outra licença apenas por estar público no GitHub.

---

<p align="center">
  Desenvolvido para simplificar o controle financeiro e operacional de pequenos negócios.
</p>
