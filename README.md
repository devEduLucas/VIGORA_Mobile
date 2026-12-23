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
- Tela provisória após autenticação, a ser substituída pelo dashboard.
- Layout responsivo, imagem de treino local, animação de entrada e transição entre rotas.

A autenticação utiliza somente operações que existem no back-end atual. Login com Google e recuperação de senha não são apresentados porque ainda não fazem parte do contrato implementado.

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
5. Após autenticação, a rota /home apresenta um estado provisório. O dashboard real será desenvolvido após a definição dos contratos de resumo e perfil.
6. A foto de academia é um asset local, então as telas de autenticação não dependem de uma requisição externa de imagem.
7. Nenhuma tela assume que Google Sign-In, redefinição de senha, nutrição ou treino já possuem endpoints integrados.
8. O aplicativo não contém dados de saúde ou progresso fictícios persistidos. Dados demonstrativos serão usados apenas em protótipos identificados como tal.

## Próximas etapas prioritárias

1. Validar login e cadastro contra o back-end em Android Emulator e aparelho físico.
2. Revisar o contrato de perfil e decidir como carregar os dados iniciais do usuário.
3. Projetar e implementar o dashboard com estados de primeiro acesso e usuário ativo.
4. Implementar navegação principal com barra flutuante e indicador deslizante.
5. Construir catálogo, fichas e execução de treino conforme a API de treinamento for integrada.
6. Desenvolver nutrição e persistência offline conforme os contratos forem aprovados.
7. Adicionar testes automatizados, acessibilidade e revisão visual em diferentes tamanhos de tela.
8. Evoluir a identidade de marca, ícone e splash screen com os assets oficiais do VIGORA.

## Referências

- Back-end: https://github.com/devEduLucas/VIGORA_Backend
- Referência de navegação mobile: https://github.com/devEduLucas/CifraWealth_Mobile
- Expo Router: https://docs.expo.dev/router/introduction/
- Expo SecureStore: https://docs.expo.dev/versions/v58.0.0/sdk/securestore/
