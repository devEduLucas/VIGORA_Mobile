# VIGORA Mobile

Aplicativo Android-first de treinamento, nutrição e evolução pessoal. Este repositório inicia a implementação mobile do VIGORA com React Native, Expo e TypeScript.

## Estado atual

A primeira entrega estabelece a base do aplicativo e os fluxos de autenticação:

- Login com e-mail e senha.
- Cadastro com nome completo, e-mail, senha e confirmação local.
- Validação de senha com mínimo de 12 caracteres, alinhada ao contrato do back-end.
- Persistência segura de access token e refresh token.
- Renovação de sessão ao abrir o aplicativo.
- Encerramento de sessão pelo endpoint de logout.
- Botão de autenticação Google nas telas de login e cadastro, identificado como "Em breve"; o back-end ainda não possui endpoint OAuth.
- Checkbox obrigatório de aceite dos Termos de Uso e ciência da Política de Privacidade no cadastro.
- Registro do aceite pelo endpoint autenticado `POST /api/v1/users/me/consents`, com versão provisória `DRAFT-0.1`.
- Dashboard com saudação, ficha ativa, resumo nutricional e constância.
- Treinamento: listagem/criação de fichas, dias, exercícios, prescrições e catálogo.
- Nutrição: resumo diário, metas, refeições e busca de alimentos.
- Evolução: sessões recentes, medidas corporais e objetivos.
- Perfil: dados pessoais, atividade, restrições, consentimentos e encerramento de sessão.
- Navbar flutuante com indicador deslizante e cinco seções principais.
- Layout responsivo, imagem de treino local, animações de entrada e transições entre rotas.

A interface Google é apenas visual nesta etapa e informa o usuário ao ser pressionada. Não inicia um fluxo OAuth nem simula autenticação. Os links legais exibem um aviso de que os documentos oficiais ainda precisam ser publicados. A versão de aceite `DRAFT-0.1` deve ser substituída pela versão real após revisão e publicação dos documentos.

## Stack

- React Native 0.88
- Expo SDK 58
- React 19
- TypeScript
- Expo Router para navegação baseada em arquivos
- Expo SecureStore para armazenar credenciais
- React Native Animated para a animação de entrada
- React Native Safe Area Context para áreas seguras

A versão do Expo SDK existente no repositório foi preservada. O SDK 58 corresponde ao React Native 0.88 e requer Node.js 22.13 ou superior.

## Estrutura

    assets/
      images/
        vigora-auth-hero.webp
    src/
      app/
        _layout.tsx
        index.tsx
        register.tsx
        home.tsx
      features/
        identity/
          screens/
            LoginScreen.tsx
            RegisterScreen.tsx
      shared/
        api/
          config.ts
        auth/
          authService.ts
        components/
          auth/
            AuthField.tsx
            AuthScreenLayout.tsx
          PrimaryButton.tsx
          VigoraLogo.tsx
        theme/
          colors.ts
      types/
        env.d.ts

As rotas ficam em src/app. Componentes reutilizáveis, serviços e regras compartilhadas permanecem fora da pasta de rotas.

## Configuração

### Requisitos

- Node.js 22.13 ou superior.
- npm.
- Expo Go compatível com o SDK do projeto ou um development build.
- Back-end VIGORA disponível para testar autenticação real.

### Instalar dependências

Na raiz do projeto:

    npm install

### Configurar a URL do back-end

Copie o arquivo de exemplo:

    cp .env.example .env

O valor inicial usa o emulador Android:

    EXPO_PUBLIC_API_URL=http://10.0.2.2:8080/api/v1

Para um aparelho Android físico, substitua 10.0.2.2 pelo IPv4 do computador na rede Wi-Fi, por exemplo:

    EXPO_PUBLIC_API_URL=http://192.168.1.10:8080/api/v1

No iOS Simulator, utilize:

    EXPO_PUBLIC_API_URL=http://localhost:8080/api/v1

O back-end deve estar acessível pelo dispositivo e aceitar conexões HTTP no ambiente local. Para produção, configure uma URL HTTPS.

### Iniciar o aplicativo

    npx expo start

Para abrir no Android Emulator:

    npx expo start --android

Para abrir no iOS Simulator:

    npx expo start --ios

O iOS Simulator exige macOS com Xcode. Também é possível gerar builds iOS remotamente com EAS Build.

### Verificações

    npx expo install --check
    npx tsc --noEmit

## Contrato de autenticação

Base path: /api/v1

| Método | Endpoint | Utilização |
|---|---|---|
| POST | /auth/login | Entrar com e-mail e senha |
| POST | /auth/register | Criar conta |
| POST | /auth/refresh | Renovar access token |
| POST | /auth/logout | Revogar refresh token |
| POST | /users/me/consents | Registrar aceite dos documentos legais (Bearer token) |

Cadastro envia:

    {
      "nomeCompleto": "Nome da pessoa",
      "email": "pessoa@example.com",
      "senha": "senha-com-pelo-menos-12"
    }

Login envia:

    {
      "email": "pessoa@example.com",
      "senha": "senha"
    }

As respostas de autenticação seguem AuthResponse, com accessToken, tokenType, expiresIn, refreshToken e usuario. O refresh token é enviado no corpo das operações refresh e logout. O app armazena os tokens no SecureStore e renova a sessão utilizando o endpoint oficial.

O serviço interpreta erros RFC 9457 do Spring, priorizando o campo detail e exibindo mensagens compreensíveis na interface.

## Premissas desta primeira etapa

1. O aplicativo é Android-first, mas a estrutura Expo permanece compatível com iOS.
2. Login e cadastro são as primeiras telas funcionais.
3. A senha é validada localmente com no mínimo 12 caracteres, de acordo com RegisterRequest do back-end.
4. A confirmação da senha é uma validação exclusivamente mobile; ela não é enviada ao servidor.
5. Após autenticação, /home redireciona para o grupo protegido /(app)/(tabs), que contém Início, Treinos, Nutrição, Evolução e Perfil.
6. Os dados do dashboard e das seções são consultados somente nos endpoints autenticados disponíveis; falhas em um módulo não devem ser apresentadas como dados zerados reais.
7. A foto de academia é um asset local, então as telas de autenticação e dashboard não dependem de uma requisição externa de imagem.
8. O botão Google é um placeholder até o back-end implementar validação de credenciais Google e emissão da sessão VIGORA.
9. O cadastro exige aceite dos Termos de Uso e ciência da Política de Privacidade. A versão registrada é provisória (`DRAFT-0.1`) e precisa ser atualizada após publicação dos documentos oficiais.
10. O aceite dos documentos legais não é tratado como consentimento genérico para todo tratamento de dados de saúde. Finalidades que dependam de consentimento para dados pessoais sensíveis deverão ter manifestação específica, destacada e versionada.
11. Os links legais ainda exibem aviso de documento em preparação; não liberar o app ao público antes de publicar e revisar os textos legais e configurar suas versões.
12. O aplicativo não contém dados de saúde ou progresso fictícios persistidos. Dados demonstrativos serão usados apenas em protótipos identificados como tal.
13. A criação de fichas, dias, exercícios, metas, refeições, perfil e medidas utiliza as rotas REST disponíveis; a execução de sessão offline e a entrega de mídia ainda não estão implementadas.

## Integrações mobile desta etapa

| Área | Endpoints consumidos |
|---|---|
| Dashboard | `GET /users/me/profile`, `GET /workouts`, `GET /training-sessions`, `GET /nutrition/summary/daily` |
| Treinamento | `GET/POST /workouts`, `GET /workouts/{id}`, `POST /workouts/{id}/days`, `POST /workout-days/{id}/exercises`, `GET /exercises`, `GET /exercises/{id}` |
| Nutrição | `GET /nutrition/summary/daily`, `GET/POST /nutrition/meals`, `GET /nutrition/foods`, `GET/POST /nutrition/goals` |
| Evolução | `GET /training-sessions`, `GET /users/me/measures`, `POST /users/me/measures`, `GET /users/me/objectives` |
| Perfil | `GET/PUT /users/me/profile`, `GET /users/me/objectives`, `GET /users/me/restrictions`, `GET /users/me/consents` |

## Próximas etapas prioritárias

1. Rodar smoke test visual em Android físico/emulador e ajustar telas em resoluções diferentes.
2. Implementar execução de treino local/offline e sincronização idempotente em `POST /api/v1/training-sessions/sync`.
3. Definir entrega segura das mídias (URLs acessíveis/temporárias) para animações e demonstrações dos exercícios.
4. Implementar atualização/exclusão de refeições e CRUD completo de objetivos conforme os endpoints forem disponibilizados.
5. Publicar e revisar juridicamente os Termos de Uso e a Política de Privacidade; atualizar a versão `DRAFT-0.1`.
6. Implementar OAuth Google no back-end e só então ativar o botão nas duas telas.
7. Adicionar testes automatizados, acessibilidade e revisão visual em diferentes tamanhos de tela.
8. Avaliar uma camada 3D anatômica depois de existir um catálogo de modelos e uma estratégia de mídia compatível com o mobile.


## Abertura do aplicativo

- Splash nativo configurado pelo `expo-splash-screen`, com fundo verde profundo e o símbolo VIGORA.
- Intro cinematográfica de pelo menos 8,2 segundos para usuários sem a preferência de reduzir movimento.
- Cena 3D em tempo real com personagem articulado, roupa fitness, barra e anilhas, executando agachamentos em ciclos, com tronco e barra acompanhando a descida e os pés permanecendo apoiados.
- Botão acessível para repetir o movimento durante a intro.
- Renderização multiplataforma por React Three Fiber: renderer nativo para Android/iOS e renderer web para navegador.
- Brilho ambiental, anéis de luz, entrada sequencial da marca e headline, indicador de progresso e fade de saída.
- A animação respeita a preferência de reduzir movimento do sistema.
- A abertura restaura a sessão somente pelo SecureStore e não depende do back-end.
- Com sessão local, segue para o dashboard; sem sessão, segue para o login.
- Alterações no splash nativo em `app.json` exigem novo build Android/iOS. A cena 3D e a intro JavaScript podem ser testadas no Expo Go com o SDK compatível.

### Testar no navegador

Instale as dependências (incluindo suporte web já declarado no `package.json`) e execute:

    npm install
    npx expo start --web -c

### Renderização 3D

A cena usa `@react-three/fiber`, `three`, `expo-gl` e `expo-asset`. O `expo-gl` é disponibilizado no Expo Go para o SDK 58. O CI exporta os bundles Android e web para detectar problemas de compatibilidade.

## Referências

- Back-end: https://github.com/devEduLucas/VIGORA_Backend
- Referência de navegação mobile: https://github.com/devEduLucas/CifraWealth_Mobile
- Expo Router: https://docs.expo.dev/router/introduction/
- Expo SecureStore: https://docs.expo.dev/versions/v58.0.0/sdk/securestore/
