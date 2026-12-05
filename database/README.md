# Banco de dados

O SolScope não usa banco relacional, então esta pasta não tem scripts SQL.

- **Dados de conta, transações e rede:** vêm da própria blockchain, consultados via RPC pela API.
- **Cache em memória na API** (`backend/src/solana.ts`, com a classe `TtlCache` em `backend/src/cache.ts`). Ele some quando a API reinicia e não é compartilhado entre instâncias:
  - Rede (TPS, época, slot): 8 segundos, compartilhado por todos os visitantes.
  - Contas: 15 segundos; 3 segundos quando a consulta de tokens falha.
  - Assinaturas do histórico: 5 segundos.
  - Transações finalizadas: 10 minutos. São imutáveis, e cada assinatura é buscada uma única vez nesse período.
  - Transações inexistentes: 10 segundos.
  - Limite de entradas: 500 em cada cache de conta, assinatura e transação, 2 na rede e 1000 nas transações inexistentes. Ao estourar, sai a entrada mais antiga.
- **Preferências do usuário no navegador (`localStorage`):** tema (`solscope.theme`) e buscas recentes (`solscope.recent`). A rede selecionada não é guardada: ela fica no parâmetro `?cluster=` da URL.
