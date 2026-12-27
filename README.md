# VIGORA Mobile

Aplicativo Android-first de treinamento, nutrição e evolução pessoal. Este repositório inicia a implementação mobile do VIGORA com React Native, Expo e TypeScript.

## Estado atual

A primeira entrega estabelece a base do aplicativo e os fluxos de autenticação:

- Login com e-mail e senha.
- Cadastro com nome completo, e-mail, senha e confirmação local.
- Validação de senha com mínimo de 8 caracteres, alinhada ao contrato do back-end.
- Persistência segura de access token e refresh token.
- Verificação local de sessão na abertura; o access token é renovado pelo endpoint de refresh quando uma chamada autenticada precisa.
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
- React Native Animated para as transições de abertura e interface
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

### Preview web com Docker

O Docker disponibiliza um preview web do aplicativo Expo, servido pelo Nginx. Ele não substitui o emulador Android nem gera um APK/AAB; os builds nativos continuam usando Expo/EAS.

1. Copie docker.env.example para docker.env e ajuste EXPO_PUBLIC_API_URL se necessário.
2. Para abrir o preview no próprio computador, mantenha http://localhost:8080/api/v1. No backend, inclua http://localhost:8081 em CORS_ALLOWED_ORIGINS.
3. Execute:

    docker compose --env-file docker.env up --build -d

4. Abra http://localhost:8081. Para parar:

    docker compose --env-file docker.env down

EXPO_PUBLIC_API_URL é incorporada ao bundle durante o build. Sempre reconstrua o container depois de alterar essa URL. Para acessar o preview a partir de outro dispositivo na rede, use o IPv4 do computador na URL da API e permita a origem do preview no CORS do backend.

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
      "senha": "senha-com-pelo-menos-8"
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
3. A senha é validada localmente com no mínimo 8 caracteres, de acordo com RegisterRequest do back-end.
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
7. Expandir testes automatizados, acessibilidade e revisão visual em diferentes tamanhos de tela.
8. Realizar revisão visual e de acessibilidade das transições de abertura em aparelhos de diferentes dimensões.


## Abertura do aplicativo

- Splash nativo configurado pelo `expo-splash-screen`, com fundo verde profundo e o símbolo VIGORA.
- Intro animada de aproximadamente 7,2 segundos para usuários sem a preferência de reduzir movimento.
- Sequência ilustrada em três atos: halteres e força, prato equilibrado e nutrição, painel de indicadores e evolução.
- Composições desenhadas com componentes nativos do React Native, sem renderer 3D ou dependência de contexto gráfico.- Transições suaves entre os três atos, entrada sequencial da marca e dos textos, brilho ambiental, indicador de progresso e fade de saída.
- A animação respeita a preferência de reduzir movimento do sistema.
- A abertura restaura a presença local das credenciais pelo SecureStore sem depender da rede e sem rotacionar tokens desnecessariamente. O primeiro endpoint protegido valida o access token e aciona uma rotação compartilhada somente após HTTP 401. Refresh token rejeitado limpa access token, refresh token e usuário local e retorna ao login; falhas transitórias de rede/servidor preservam a sessão para nova tentativa.
- Com sessão local, segue para o dashboard; sem sessão, segue para o login.
- Alterações no splash nativo em `app.json` exigem novo build Android/iOS. A intro JavaScript pode ser testada no Expo Go com o SDK compatível.

### Testar no navegador

Instale as dependências (incluindo suporte web já declarado no `package.json`) e execute:

    npm install
    npx expo start --web -c

### Intro animada

As cenas são compostas com Views e animações do React Native. Não há dependência de Three.js, React Three Fiber ou Expo GL para a abertura. O CI exporta os bundles Android e web para detectar problemas de compatibilidade.

## Estado da integração com o backend

As rotas consumidas pelo aplicativo foram comparadas com os controllers e DTOs do repositório `VIGORA_Backend` (módulos `identity`, `training` e `nutrition`). Os caminhos, métodos HTTP e nomes dos campos enviados/recebidos atualmente utilizados pelo mobile correspondem ao contrato documentado e implementado no backend.

### Fluxos ligados ao aplicativo

| Área | Endpoints utilizados | Estado |
|---|---|---|
| Autenticação | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` | Integrado |
| Aceite legal | `POST /users/me/consents`, `GET /users/me/consents` | Integrado; versão `DRAFT-0.1` ainda provisória |
| Perfil | `GET/PUT /users/me/profile`, `GET /users/me/measures`, `POST /users/me/measures`, `GET /users/me/objectives`, `GET /users/me/restrictions` | Integrado para as operações usadas nas telas |
| Treinamento | `GET/POST /workouts`, `GET /workouts/{id}`, `POST /workouts/{id}/days`, `POST /workout-days/{id}/exercises`, `GET /exercises`, `GET /exercises/{id}`, `GET /training-sessions` | Integrado para consulta e montagem de fichas |
| Nutrição | `GET /nutrition/summary/daily`, `GET /nutrition/meals`, `POST /nutrition/meals`, `GET /nutrition/foods`, `POST /nutrition/goals` | Integrado para as operações usadas nas telas |

### Recursos do backend ainda sem fluxo completo no mobile

- Recuperação de senha: o backend disponibiliza `POST /auth/password/forgot` e `POST /auth/password/reset`, mas ainda não há telas de solicitação e redefinição no app. A ativação também depende de SMTP e `PASSWORD_RESET_URL` configurados no backend.
- Execução e sincronização de treino: `POST /training-sessions/sync`, `POST /training-sessions/{id}/complete` e `POST /training-sessions/{id}/cancel` ainda não estão ligados a uma experiência de execução de treino no mobile.
- Exportação e exclusão da conta: `GET /users/me/export` e `DELETE /users/me` existem no backend, mas ainda não têm ações correspondentes no aplicativo.
- Operações complementares de edição/exclusão de fichas, refeições, alimentos, metas, objetivos e restrições ainda não estão todas expostas pela interface.
- Login Google permanece indisponível: o backend ainda não implementa OAuth Google.

### URL da API e conectividade

O app utiliza `EXPO_PUBLIC_API_URL` como URL base. É possível informar a origem do serviço (`https://SEU-HOST-DO-BACKEND`) ou a URL já versionada (`https://SEU-HOST-DO-BACKEND/api/v1`); o cliente normaliza o sufixo `/api/v1` e evita duplicá-lo. Para produção, utilize HTTPS.

- Android Emulator: `http://10.0.2.2:8080` (o cliente acrescenta `/api/v1` automaticamente).
- Android físico com backend local: `http://IP-DO-COMPUTADOR-NA-REDE:8080` (o endereço `10.0.2.2` não representa o computador em um aparelho físico).
- Backend publicado: origem HTTPS pública do serviço ou URL terminando em `/api/v1`.

Para testar no navegador, configure `CORS_ALLOWED_ORIGINS` no backend com a origem exata do Expo Web. O CORS não é aplicado da mesma forma às chamadas nativas do Android/iOS. Reinicie o Metro após alterar `.env` para que `EXPO_PUBLIC_API_URL` seja carregada novamente.

**Importante:** TypeScript e exportação de bundles verificam a compatibilidade do cliente, mas não substituem uma chamada real contra um backend acessível. O teste ponta a ponta de login/cadastro ainda precisa ser feito com a URL e o ambiente corretos.

## Referências

- Back-end: https://github.com/devEduLucas/VIGORA_Backend
- Referência de navegação mobile: https://github.com/devEduLucas/CifraWealth_Mobile
- Expo Router: https://docs.expo.dev/router/introduction/
- Expo SecureStore: https://docs.expo.dev/versions/v58.0.0/sdk/securestore/
