# FinanceFlow

Aplicação de controle financeiro pessoal composta por uma **interface web**, uma **API REST em ASP.NET Core** e um banco de dados **PostgreSQL**. O projeto concentra contas, transações, categorias, orçamentos e resumo mensal; também possui uma API de cartões de crédito com faturas e compras parceladas.

> **Estado do projeto:** a aplicação principal usa frontend HTML/CSS/JavaScript e backend .NET 10. A tela de cartões de crédito existe como página auxiliar separada e ainda não está integrada à navegação principal.

## Componentes

| Componente | Local | Tecnologia |
|---|---|---|
| Interface principal | `index.html` | HTML, CSS e JavaScript |
| Autenticação | `frontend/auth.html` | HTML, CSS e JavaScript |
| Recuperação de senha | `frontend/reset-password.html` | HTML e JavaScript |
| Cartões de crédito | `frontend/credit-cards.html` | Página auxiliar HTML/JS |
| API | `src/FinanceFlow.Api` | ASP.NET Core / .NET 10 |
| Domínio | `src/FinanceFlow.Domain` | Entidades e regras de domínio C# |
| Infraestrutura | `src/FinanceFlow.Infrastructure` | Entity Framework Core, Npgsql e persistência |
| Banco local | `docker-compose.yml`, `database/` | PostgreSQL |
| Container da API | `Dockerfile` | Build e runtime .NET |

O frontend atual não é Flutter. Os documentos de arquitetura legados que ainda mencionam Flutter não representam a implementação web presente no repositório.

## Funcionalidades implementadas

### Painel financeiro

A API disponibiliza um resumo por ano e mês com:

- Entradas e despesas confirmadas do período.
- Contas e saldos operacionais.
- Patrimônio operacional calculado a partir das contas que não são de investimento.
- Investimentos apresentados separadamente, evitando somá-los duas vezes ao fluxo de caixa.
- Categorias e orçamentos do mês.
- Histórico de transações e agregação de entradas/despesas por dia.

A interface principal apresenta navegação mensal, indicadores, transações, contas, categorias e orçamentos.

### Transações

- Registrar entradas e despesas.
- Associar conta e, opcionalmente, categoria.
- Informar descrição, valor, data e observações.
- Editar e excluir lançamentos.
- Consultar histórico e filtrar registros na interface.

### Contas e categorias

- Criar contas dos tipos corrente, poupança, carteira/dinheiro e investimento.
- Informar instituição, nome e saldo inicial.
- Criar categorias de entrada ou despesa, com cor.
- Impedir a exclusão de contas ou categorias vinculadas a transações.

O domínio também possui tipos de rendimento para contas de investimento. A existência desses tipos no modelo não significa que toda a gestão avançada de rendimentos esteja exposta na interface.

### Orçamentos

- Criar limite mensal por categoria.
- Consultar o gasto da categoria no resumo do mês.
- Excluir orçamentos.

### Cartões de crédito

A API `/api/credit-cards` implementa:

- Cadastro, consulta, atualização e desativação de cartões.
- Instituição, nome, limite, últimos quatro dígitos, dia de fechamento e vencimento.
- Compras com até 120 parcelas e mês inicial de fatura opcional.
- Geração das parcelas nas faturas mensais.
- Consulta de faturas, totais, valores pagos e status.
- Pagamento parcial de fatura, com lançamento de despesa na conta operacional escolhida (ou na primeira conta operacional disponível).

A página `frontend/credit-cards.html` permite operar esses recursos de forma independente. Ela ainda não está conectada como uma seção da interface principal.

## Arquitetura

A solução separa responsabilidades em três projetos .NET:

```text
FinanceFlow/
├── src/
│   ├── FinanceFlow.Api/             # Controllers, autenticação e configuração HTTP
│   ├── FinanceFlow.Domain/          # Entidades e regras de negócio
│   └── FinanceFlow.Infrastructure/  # DbContext, EF Core e persistência
├── frontend/
│   ├── auth.html                    # Entrar, criar conta e solicitar recuperação
│   ├── reset-password.html          # Formulário para nova senha
│   └── credit-cards.html            # Interface auxiliar de cartões
├── database/                        # Scripts e estrutura SQL
├── docs/                            # Documentação técnica e Android WebView
├── .github/workflows/               # CI, backend, frontend e build Android
├── index.html                       # Interface principal
├── Dockerfile                       # Imagem da API
├── docker-compose.yml               # PostgreSQL para desenvolvimento local
```

### Tecnologias

- C# e .NET 10 / ASP.NET Core Web API.
- Entity Framework Core 10 e Npgsql.
- PostgreSQL.
- JWT de acesso e refresh tokens rotativos.
- Hash de senha com ASP.NET Core Identity PasswordHasher.
- Resend para envio de mensagens de recuperação de senha.
- HTML5, CSS3 e JavaScript sem framework no frontend.
- Docker para empacotamento da API.
- GitHub Actions para validação e geração de artefatos Android.

## API

As rotas abaixo refletem os controllers presentes no código.

### Saúde

| Método | Rota | Uso |
|---|---|---|
| GET | `/api/health` | Verifica se a API está respondendo |

### Autenticação — `/api/auth`

| Método | Rota | Uso |
|---|---|---|
| POST | `/register` | Cria uma conta |
| POST | `/login` | Autentica e emite tokens |
| POST | `/refresh` | Rotaciona o refresh token |
| POST | `/logout` | Revoga o refresh token |
| POST | `/forgot-password` | Solicita recuperação por e-mail |
| POST | `/reset-password` | Redefine a senha com token |
| GET | `/me` | Consulta o usuário autenticado |
| PUT | `/me` | Atualiza nome e e-mail |

### Dados financeiros — `/api/finance`

| Método | Rota | Uso |
|---|---|---|
| GET | `/summary?year={ano}&month={mês}` | Resumo do período |
| POST / PUT / DELETE | `/transactions`, `/transactions/{id}` | Criar, editar e excluir transações |
| POST / PUT / DELETE | `/accounts`, `/accounts/{id}` | Criar, editar e excluir contas |
| POST / DELETE | `/categories`, `/categories/{id}` | Criar e excluir categorias |
| POST / DELETE | `/budgets`, `/budgets/{id}` | Criar e excluir orçamentos |

As rotas de dados financeiros exigem autenticação. Os controllers filtram os registros pelo identificador do usuário autenticado.

### Cartões — `/api/credit-cards`

| Método | Rota | Uso |
|---|---|---|
| GET / POST | `/` | Listar e cadastrar cartões |
| GET / PUT / DELETE | `/{id}` | Consultar, editar e desativar cartão |
| GET | `/{id}/invoices` | Listar faturas |
| POST | `/{id}/purchases` | Registrar compra parcelada |
| POST | `/{id}/invoices/{invoiceId}/pay` | Registrar pagamento (inclusive parcial) |

## Executar localmente

### Requisitos

- .NET 10 SDK.
- PostgreSQL 18 (local ou via Docker).
- Git.

### Banco de dados com Docker Compose

Na raiz do repositório:

```bash
docker compose up -d
```

O Compose sobe o PostgreSQL para desenvolvimento local. Use as credenciais definidas no próprio `docker-compose.yml`; não reutilize valores de desenvolvimento em produção.

### Configurar a API

A API lê a conexão do PostgreSQL por `DATABASE_URL` ou `ConnectionStrings__DefaultConnection`. Também requer uma chave JWT forte com pelo menos 32 bytes.

Exemplo em PowerShell (ajuste os valores para seu ambiente):

```powershell
$env:ConnectionStrings__DefaultConnection = "Host=localhost;Port=5432;Database=financeflow;Username=SEU_USUARIO;Password=SUA_SENHA"
$env:Jwt__SecretKey = "SUBSTITUA_POR_UMA_CHAVE_ALEATORIA_COM_32_BYTES_OU_MAIS"
dotnet restore
dotnet run --project src/FinanceFlow.Api
```

A API publica o endpoint de saúde em `/api/health`. Em produção, configure também `Jwt__Issuer`, `Jwt__Audience`, `Jwt__AccessTokenMinutes` e `Jwt__RefreshTokenDays`, conforme o ambiente.

Para recuperação de senha por e-mail, configure `Resend__ApiKey` e `Resend__From`. Nunca coloque segredos em arquivos versionados.

### Compilar

```bash
dotnet restore src/FinanceFlow.Api/FinanceFlow.Api.csproj
dotnet build src/FinanceFlow.Api/FinanceFlow.Api.csproj --configuration Release
```

### Frontend

A interface principal é estática e pode ser servida por qualquer servidor HTTP. A URL da API está configurada no código do frontend para o ambiente publicado; ao desenvolver com uma API local, ajuste o endereço-base da API nas páginas que fazem chamadas HTTP.

Não há etapa npm obrigatória no frontend atual.

## Deploy e automação

- A API é preparada para execução em container e pode ser hospedada em serviço compatível com Docker/.NET (o ambiente publicado atualmente usa Railway).
- O frontend estático pode ser publicado pelo GitHub Pages.
- Os workflows em `.github/workflows/` automatizam validações do backend, publicação do conteúdo estático e build Android WebView.
- O fluxo Android gera artefatos de teste; um pacote AAB assinado depende de configurar keystore e segredos de assinatura.

O repositório contém documentação adicional em `docs/`, incluindo decisões da arquitetura e o fluxo de empacotamento WebView.

## Segurança e limitações

- Senhas são armazenadas como hashes, não em texto puro.
- Access tokens JWT têm validade; refresh tokens são armazenados como hashes e rotacionados/revogados.
- Os controllers de dados financeiros aplicam isolamento por usuário.
- A API de recuperação usa tokens de uso único com expiração.
- Configure CORS, JWT, PostgreSQL e credenciais Resend por ambiente. Não comite chaves, connection strings de produção ou keystores.
- O cadastro atual marca o e-mail como confirmado no fluxo de registro; não trate isso como validação de posse do endereço.
- Cartões de crédito ainda usam uma página auxiliar separada.
- Transferências entre contas, recorrências, calendário, metas e importação bancária não devem ser considerados recursos implementados só porque aparecem em planos ou documentação futura.

## Licença

Consulte o arquivo `LICENSE` do repositório para os termos de distribuição.
