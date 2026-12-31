# VIGORA — modo de visualização da interface

Esta branch existe exclusivamente para inspecionar as telas do aplicativo sem configurar uma sessão ou iniciar o back-end.

## Como iniciar

1. Atualize as referências e entre na branch:

   ```bash
   git fetch origin
   git switch feat/ui-preview-without-auth
   ```

2. Instale as dependências (caso ainda não estejam instaladas) e inicie o Expo:

   ```bash
   npm install
   npm run start
   ```

   Para abrir diretamente no navegador, use `npm run web`. Para Android, use `npm run android` ou leia o QR Code no Expo Go, conforme a configuração local.

## O que está habilitado

- A splash intro continua sendo exibida e, ao terminar, o aplicativo abre diretamente a Home.
- Home, Treinos, Nutrição, Evolução e Perfil recebem dados fictícios locais.
- As telas de detalhes de fichas, exercícios e sessões também têm dados de demonstração.
- A análise de refeição por IA usa uma resposta fictícia local para permitir inspecionar o modal e o fluxo visual.

## Limitações intencionais

- Nenhuma requisição é enviada ao back-end nesta branch.
- A visualização é somente leitura: criar, editar, excluir, salvar metas, refeições ou sincronizar treinos não altera dados reais.
- Os dados apresentados são exemplos fictícios e não representam uma conta ou histórico reais.
- O modo é ativado explicitamente nesta branch por `UI_PREVIEW_MODE`. Não copie essa configuração para `main` ou para builds de produção.

Para voltar ao fluxo normal, troque para a branch `main`.
