# SolScope

Explorador da rede Solana em tempo real: TPS, épocas e slots ao vivo, com análise de qualquer conta ou transação em devnet e mainnet.

**Demo:** [solscope-solana-explorer.vercel.app](https://solscope-solana-explorer.vercel.app) · **API:** [solscope-api-qd5j.onrender.com](https://solscope-api-qd5j.onrender.com)

[![CI](https://github.com/FernandoMachadoo/solscope-solana-explorer/actions/workflows/ci.yml/badge.svg)](https://github.com/FernandoMachadoo/solscope-solana-explorer/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)

![Página inicial com o globo animado e os dados ao vivo da rede](docs/home.png)

![Página inicial no tema claro](docs/home-light.png)

![Conta com saldo, fluxo, tokens SPL e histórico](docs/conta.png)

![Transação com diagrama de pagamento, instruções e logs](docs/transacao.png)

![Layout de celular](docs/mobile.png)

> As capturas usam dados simulados, gerados pela suíte E2E (`e2e/server/fixtures.ts`). Não são dados de uma carteira real.

## Funcionalidades

**Rede ao vivo**
- Transações por segundo em gráfico interativo, com dados reais da rede
- Contador de slot que avança no ritmo medido da rede
- Progresso da época, com tempo restante estimado
- Globo em Canvas cujos arcos acompanham o TPS, a 60 quadros por segundo

**Contas**
- Conexão com a carteira Phantom, com reconexão silenciosa e troca de conta
- Saldo, valores recebidos e enviados, e tokens SPL
- Fluxo de saldo por transação e programas mais usados
- Histórico paginado com filtros de entradas, saídas e falhas

**Transações**
- Diagrama de quem pagou e quem recebeu
- Instruções em sequência, taxa, status e logs coloridos

**Experiência**
- Busca global com `Ctrl K` (ou `⌘K`) e buscas recentes
- Tema claro e escuro, com preferência salva no navegador
- Transições nativas entre páginas com a View Transitions API
- Ícones gerados a partir de cada endereço
- Tela útil mesmo com falha parcial da rede: saldo e histórico carregam de forma independente

O SolScope é somente leitura. Ele não pede assinatura de transações e não tem acesso a chaves privadas. A conexão com a Phantom só lê a chave pública da conta.

## Stack

- **Frontend:** Angular 22 (signals, sem zone.js), TypeScript, SCSS, Canvas 2D, Vitest
- **API:** Node.js 22+, Express 5, `@solana/web3.js` 1.x, helmet, express-rate-limit, cors
- **Testes E2E:** Playwright e axe-core
- **Hospedagem sugerida:** Render (API) e Vercel (frontend)

## Estrutura

```
backend/    API Express que intermedeia a RPC da Solana
frontend/   Aplicação Angular
e2e/        Testes Playwright, API falsa para eles e geração das capturas
database/   Explica por que não há banco relacional
docs/       Capturas de tela
render.yaml Blueprint de deploy da API no Render
```

## Como rodar do zero

**Pré-requisitos:** Node.js `^22.22.3` ou `>=24.15` (o frontend exige uma dessas versões; a API roda em Node 22 ou superior) e acesso à internet, porque os dados vêm da rede Solana real.

```bash
git clone https://github.com/FernandoMachadoo/solscope-solana-explorer.git
cd solscope-solana-explorer
```

**1. API** (http://localhost:3101, rota de verificação em `/health`)

```bash
cd backend
npm install
npm run dev
```

**2. Frontend** (http://localhost:4201, em outro terminal)

```bash
cd frontend
npm install
npm start
```

Em desenvolvimento, o frontend chama `http://localhost:3101` (`frontend/src/environments/environment.ts`). Por isso a API precisa estar rodando na porta 3101 e o frontend na 4201, que é a origem liberada em `CORS_ORIGINS` por padrão.

## Testes

| Parte | Comando | O que roda |
|---|---|---|
| API | `cd backend && npm test` | 44 testes (`node:test`) |
| Frontend | `cd frontend && npm test` | 158 testes Vitest e 7 testes de script de build (`node:test`) |
| Cobertura do frontend | `cd frontend && npm run test:coverage` | Relatório de cobertura de `src/app` (97,89% das linhas, medido) |
| E2E | `cd e2e && npm test` | 52 testes Playwright |

Os testes E2E precisam de uma preparação extra, feita uma vez:

```bash
cd backend && npm install
cd ../frontend && npm install
cd ../e2e && npm install
npx playwright install chromium
npm test
```

O E2E sobe sozinho uma API falsa na porta 3101 e o `ng serve` na 4201, então essas portas precisam estar livres. A API falsa roda a API real com uma RPC simulada, e nenhuma requisição sai para a internet. Os testes rodam apenas no Chromium.

`npm run capturas` dentro de `e2e/` regenera as imagens de `docs/` com os mesmos dados simulados. Esse comando fica fora de `npm test` e precisa de internet para carregar as fontes do Google.

## Variáveis de ambiente

**API** (`backend/.env.example`). A API lê essas variáveis do ambiente do processo e não carrega um arquivo `.env` sozinha, então exporte-as no shell ou configure-as no painel de hospedagem.

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `3101` | Porta da API |
| `CORS_ORIGINS` | `http://localhost:4201` | Origens liberadas, separadas por vírgula. Em produção, a URL do frontend |
| `RPC_URL_DEVNET` | endpoint público | RPC dedicada para devnet (opcional) |
| `RPC_URL_MAINNET` | endpoint público | RPC dedicada para mainnet (opcional) |
| `RPC_TIMEOUT_MS` | `8000` | Prazo de cada chamada à RPC, em milissegundos |
| `RPC_MAX_CALLS_PER_10S` | `60` | Teto de chamadas à RPC por cluster a cada 10 s, somando todos os visitantes |

**Frontend**

| Variável | Quando | Descrição |
|---|---|---|
| `API_URL` | Build de produção (obrigatória na Vercel) | Endereço da API, em `http://` ou `https://`, sem credenciais nem parâmetros. O script `frontend/scripts/build.mjs` grava esse valor no build |
| `SITE_URL` | Build de produção (opcional) | Endereço público do site, usado para montar a URL absoluta da imagem `og.png` nas redes sociais. Sem ela, o build usa `VERCEL_PROJECT_PRODUCTION_URL` quando disponível |

Nenhuma variável é necessária para rodar em desenvolvimento.

## Deploy gratuito

**API no Render.** O arquivo `render.yaml` descreve o serviço: raiz em `backend`, plano gratuito, verificação em `/health` e Node 22.22.0.

1. No Render, escolha **New → Blueprint** e aponte para este repositório.
2. Preencha `CORS_ORIGINS` com a URL do frontend na Vercel, por exemplo `https://<seu-projeto>.vercel.app`, sem barra no final.
3. `RPC_URL_DEVNET` e `RPC_URL_MAINNET` são opcionais. Sem elas a API usa as RPCs públicas.

**Frontend na Vercel.** O `frontend/vercel.json` já define o comando de build, a pasta de saída, os cabeçalhos de segurança e o redirecionamento das rotas para o `index.html`.

1. Crie um projeto apontando para este repositório e defina **Root Directory** como `frontend`.
2. Adicione a variável de ambiente `API_URL` com a URL da API no Render, por exemplo `https://<sua-api>.onrender.com`.

A Content Security Policy do `vercel.json` permite conexões com `https://*.onrender.com`. Se a API ficar em outro domínio, atualize `connect-src` nesse arquivo antes do deploy.

No plano gratuito, o Render hiberna a API depois de um tempo sem visitas. Enquanto a API acorda, a página mostra o aviso de que o servidor gratuito está acordando, e a primeira resposta pode levar cerca de um minuto.

## Decisões técnicas

- **API intermediária em vez de chamar a RPC pelo navegador:** permite cache compartilhado, limites de uso, ocultar RPCs privadas com chave e entregar as transações já normalizadas. O frontend não depende do `@solana/web3.js`.
- **Cache compartilhado da rede, de 8 segundos:** todos os visitantes leem o mesmo dado, então a carga na RPC não cresce com o número de abas abertas. O frontend consulta a rede no mesmo intervalo de 8 segundos.
- **Cache por assinatura de 10 minutos:** transações finalizadas não mudam, então cada uma é buscada uma única vez nesse período, mesmo aparecendo no histórico de contas diferentes. Contas ficam 15 segundos em cache. Detalhes em [`database/README.md`](database/README.md).
- **Limites de abuso:** a API aceita 120 requisições por minuto por IP em `/api`, 40 por minuto para a rota de conta e 30 por minuto para o histórico, que é a mais cara. IPv6 é limitado pelo prefixo `/64`, para que um cliente não escape rotacionando endereços. Além disso, cada cluster tem um teto de 60 chamadas à RPC a cada 10 segundos, e o histórico deixa 10 chamadas livres para as outras rotas. Quando o teto é atingido, a API responde 503 com `Retry-After`.
- **Tolerância ao limite da RPC pública:** o histórico faz uma chamada por transação, o que gera erro 429 com facilidade. Por isso as chamadas têm concorrência 2, prazo de 8 segundos e até duas novas tentativas, com espera de 400 ms e 1 s, apenas em caso de 429. Se o limite persistir, a página sai parcial, com assinatura, data e status, em vez de falhar por inteiro.
- **Saldo e histórico carregam de forma independente:** uma falha em um deles não esconde o outro, e a tela oferece tentar novamente.
- **Content Security Policy e cabeçalhos:** o `vercel.json` restringe scripts a `'self'` e ao hash do script inline, bloqueia `object-src`, impede o site de ser embutido (`frame-ancestors 'none'`) e envia HSTS, `nosniff`, `Referrer-Policy` e `Permissions-Policy`. Um teste em `.github/scripts/vercel-headers.test.mjs` confere se o hash do script corresponde ao `index.html` gerado.
- **Cluster na URL:** a rede escolhida fica no parâmetro `?cluster=devnet` ou `?cluster=mainnet-beta`, com `devnet` como padrão. Os links internos mantêm o parâmetro, e a página compartilhada abre na mesma rede.
- **Globo otimizado:** os pontos são agrupados em 8 faixas de profundidade, o que reduz as trocas de estilo do Canvas, e a animação pausa com a aba oculta.
- **Testes E2E offline:** a suíte roda a API real com uma RPC simulada, então não depende da rede Solana nem da disponibilidade das RPCs públicas.
- **Sem login e sem banco:** a aplicação é somente leitura. Não há contas de usuário, sessões nem banco de dados. A única persistência fica no navegador: tema, rede escolhida, buscas recentes e a preferência de pausar animações.

## Limitações conhecidas

- **RPC pública com limite de requisições:** com muitos visitantes, a API responde 503 com uma mensagem de limite. Para uso contínuo, use uma RPC dedicada, como Helius ou QuickNode.
- **Cache em memória:** ele se perde quando a API reinicia e não é compartilhado entre instâncias. Com mais de uma instância, cada uma tem o seu.
- **Histórico limitado:** cada página tem no máximo 15 transações, e a lista de tokens SPL mostra até 100 itens, com a contagem total informada.
- **Clusters:** só devnet e mainnet-beta. Testnet não é suportada.
- **Vulnerabilidades de dependências:** o `npm audit` do backend aponta 4 avisos de severidade moderada, todos na cadeia do `@solana/web3.js` 1.x: o próprio pacote e as dependências transitivas `jayson`, `stream-json` e `uuid`. O pipeline de CI falha apenas com severidade alta.
- **Hospedagem gratuita:** a primeira resposta após um período sem visitas pode levar cerca de um minuto.

## Licença

Distribuído sob a licença MIT. Veja [LICENSE](LICENSE).
