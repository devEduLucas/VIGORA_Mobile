# VIGORA Mobile

<div align="center">
  <img src="https://raw.githubusercontent.com/devEduLucas/VIGORA_Mobile/main/assets/vigora-logo.svg" alt="VIGORA — Fitness, nutrição, evolução e treino" width="420" />
  <h3>Treine com propósito. Evolua com consistência.</h3>
  <p>Aplicativo Android-first para organizar treinos, acompanhar a nutrição e visualizar a própria evolução.</p>
  <p>
    <a href="https://github.com/devEduLucas/VIGORA_Mobile/actions/workflows/mobile-ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/devEduLucas/VIGORA_Mobile/mobile-ci.yml?branch=main&label=Mobile%20CI&logo=githubactions" alt="Mobile CI"></a>
    <img src="https://img.shields.io/badge/React%20Native-0.88.2-20232A?logo=react" alt="React Native">
    <img src="https://img.shields.io/badge/Expo-SDK%2058-000020" alt="Expo SDK 58">
    <img src="https://img.shields.io/badge/TypeScript-6.0.3-3178C6?logo=typescript" alt="TypeScript">
    <img src="https://img.shields.io/badge/Platform-Android%20first-3DDC84?logo=android" alt="Android first">
  </p>
</div>

<p align="center">
  <img src="assets/images/vigora-auth-hero.webp" alt="Arte de apresentação da experiência VIGORA" width="760" />
</p>

---

## Sobre o projeto

O **VIGORA** reúne treinamento físico, nutrição e acompanhamento de evolução em um único aplicativo. A proposta é permitir que cada pessoa organize suas fichas, consulte demonstrações de exercícios, registre sessões e acompanhe a alimentação sem espalhar essas informações por várias ferramentas.

Este repositório contém o aplicativo mobile, desenvolvido com **React Native, Expo e TypeScript**. A API e as regras centrais de negócio ficam em um repositório separado.

## O que você encontra no app

| Área | Recursos |
|---|---|
| **Início** | Resumo da rotina, ficha ativa, informações nutricionais e indicadores de constância. |
| **Treinamento** | Fichas, dias, exercícios, prescrições, catálogo e detalhes dos movimentos. |
| **Execução** | Fluxo de sessão, acompanhamento de séries e intervalos de descanso. |
| **Nutrição** | Refeições, alimentos, porções, metas e resumo nutricional diário. |
| **Nutrição com IA** | Descrição de uma refeição em linguagem natural, revisão das opções encontradas e confirmação de quantidades antes de salvar. |
| **Evolução** | Histórico de sessões, medidas corporais e objetivos pessoais. |
| **Perfil** | Dados da conta, preferências, restrições e consentimentos. |

### Demonstrações de exercícios

O catálogo possui 20 movimentos com vídeos próprios de execução, renderizados com um personagem anatômico compartilhado. Alguns exemplos disponíveis no repositório:

- [Leg Press](assets/exercises/leg-press.mp4)
- [Puxada alta](assets/exercises/puxada-alta.mp4)
- [Stiff](assets/exercises/stiff.mp4)
- [Supino inclinado](assets/exercises/supino-inclinado.mp4)
- [Cadeira extensora](assets/exercises/cadeira-extensora.mp4)
- [Desenvolvimento de ombros](assets/exercises/desenvolvimento-ombros.mp4)

Consulte o [catálogo completo e as regras das demonstrações](docs/exercise-demo/CATALOG.md). A referência visual de grupos musculares na tela de detalhes ainda é provisória; não deve ser interpretada como um mapeamento anatômico definitivo para todos os exercícios.

## Tecnologias

| Tecnologia | Utilização |
|---|---|
| **React Native 0.88.2** | Interface mobile multiplataforma. |
| **Expo SDK 58** | Runtime, ferramentas e integração com recursos nativos. |
| **React 19.3** | Componentização e estado da interface. |
| **TypeScript 6** | Tipagem estática. |
| **Expo Router** | Navegação baseada em arquivos. |
| **React Native Reanimated 4** | Animações e interações. |
| **Expo Video** | Reprodução dos vídeos de exercícios. |
| **Expo SecureStore** | Armazenamento seguro dos tokens de sessão. |
| **AsyncStorage** | Persistência local de preferências e dados não secretos. |
| **Expo Haptics / Keep Awake** | Feedback tátil e controle da tela durante interações de treino. |
| **Docker + Nginx** | Preview web do aplicativo. |
| **GitHub Actions** | Typecheck, testes, exportações e validação do build web. |

## Organização do código

A aplicação separa rotas, funcionalidades e recursos compartilhados:

```text
src/
├── app/                    # Rotas e layouts do Expo Router
│   └── (app)/(tabs)/       # Navegação principal
├── features/
│   ├── home/               # Dashboard
│   ├── identity/           # Login e cadastro
│   ├── nutrition/          # Refeições e fluxo de IA
│   ├── profile/            # Perfil e preferências
│   ├── progress/           # Histórico e evolução
│   └── training/           # Fichas, exercícios e execução
└── shared/
    ├── api/                # Cliente HTTP e modelos
    ├── auth/               # Sessão, tokens e autenticação
    ├── components/         # Componentes reutilizáveis
    ├── theme/              # Identidade visual
    └── utils/              # Funções compartilhadas

assets/
└── exercises/              # Vídeos das demonstrações
```

## Começando

### Requisitos

- Node.js **22.13 ou superior**.
- npm.
- Um celular Android ou iOS com o Expo Go compatível com o SDK 58.
- Expo Go é o fluxo recomendado para desenvolvimento; Android Studio, emulador e development build não são necessários para abrir o app no celular.
- API VIGORA disponível para testar os fluxos integrados.

### Instalação

```bash
npm install
```

### Configuração da API

Crie seu arquivo de ambiente a partir do exemplo:

```bash
cp .env.example .env
```

Configure `EXPO_PUBLIC_API_URL` conforme o ambiente:

| Ambiente | URL base sugerida |
|---|---|
| Android Emulator | `http://10.0.2.2:8082/api/v1` |
| Android físico na mesma rede | `http://IP-DO-COMPUTADOR:8080/api/v1` |
| iOS Simulator | `http://localhost:8082/api/v1` |
| Backend publicado | URL HTTPS do serviço, com ou sem `/api/v1` |

O cliente normaliza o sufixo `/api/v1`. Em dispositivo físico, use o IPv4 do computador na rede local; `10.0.2.2` é específico do emulador Android. Para ambientes publicados, utilize HTTPS.

### Builds Android com EAS

O repositório possui dois perfis EAS:

| Perfil | Artefato | Uso |
|---|---|---|
| `preview` | APK | Instalação direta em dispositivos Android para testes. |
| `production` | AAB | Publicação pela Google Play Store. |

Antes do primeiro build, entre na conta Expo que será proprietária do VIGORA e vincule o repositório a um projeto EAS:

```bash
npx eas-cli@latest login
npx eas-cli@latest init
```

O comando `init` vincula o projeto e registra `extra.eas.projectId` na configuração do Expo. Não reutilize o ID de outro aplicativo Expo.

Cadastre a URL pública do backend nas variáveis do projeto EAS. Use a URL HTTPS real do serviço Render, terminando em `/api/v1`:

```bash
npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value "https://SEU-SERVICO.onrender.com/api/v1" --environment preview --visibility plaintext
npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value "https://SEU-SERVICO.onrender.com/api/v1" --environment production --visibility plaintext
```

Substitua `https://SEU-SERVICO.onrender.com/api/v1` pelo endereço real do backend antes de executar os comandos. A URL é uma configuração pública do aplicativo, não uma senha.

Para gerar o APK instalável:

```bash
npx eas-cli@latest build --platform android --profile preview
```

Para gerar o AAB de publicação:

```bash
npx eas-cli@latest build --platform android --profile production
```

O arquivo local `.env` é utilizado no desenvolvimento. Os builds na nuvem usam as variáveis do ambiente EAS definido em cada perfil. O `.env` real permanece fora do Git.

### Executar no Expo Go

Inicie o Metro em modo Expo Go:

```bash
npx expo start --go
```

Leia o QR Code com o aplicativo Expo Go no celular. Para testar a interface web no navegador:

```bash
npx expo start --web
```

No Android físico, mantenha o celular e o computador na mesma rede Wi-Fi e configure a URL da API com o IPv4 do computador quando estiver usando um backend local.

### Preview web com Docker

O projeto também disponibiliza um preview web servido pelo Nginx. Ele não substitui o aplicativo nativo nem gera APK/AAB.

1. Copie `docker.env.example` para `docker.env`.
2. Ajuste `EXPO_PUBLIC_API_URL` e, se necessário, `MOBILE_WEB_PORT`.
3. Execute:

```bash
docker compose --env-file docker.env up --build -d
```

Acesse [http://localhost:8081](http://localhost:8081). Para encerrar:

```bash
docker compose --env-file docker.env down
```

A URL pública da API é incorporada ao bundle durante o build. Reconstrua o container depois de alterá-la. Para testar no navegador, configure também a origem do preview em `CORS_ALLOWED_ORIGINS` no Backend.

## Integração com o Backend

A comunicação utiliza a API versionada em `/api/v1`. Entre os fluxos consumidos estão:

| Funcionalidade | Rotas principais |
|---|---|
| Autenticação | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` |\n| Recuperação e confirmação | `POST /auth/password/forgot`, `POST /auth/password/reset`, `POST /auth/email/verification/request`, `POST /auth/email/verification/confirm` |
| Conta e perfil | `/users/me/profile`, `/users/me/measures`, `/users/me/objectives`, `/users/me/consents` |
| Treinamento | `/workouts`, `/workout-days`, `/exercises`, `/training-sessions` |
| Nutrição | `/nutrition/foods`, `/nutrition/meals`, `/nutrition/goals`, `/nutrition/summary/daily` |
| Nutrição com IA | `POST /nutrition/ai/analyze`, `POST /nutrition/ai/meals` |

O cliente mantém access token e refresh token no SecureStore e trata a renovação da sessão com a API. Para conhecer regras, contratos e variáveis do servidor, consulte o [VIGORA Backend](https://github.com/devEduLucas/VIGORA_Backend).

## Verificações e qualidade

Execute localmente:

```bash
npx expo install --check
npm audit --audit-level=moderate
npm run typecheck
npm test
npx expo export --platform android
npx expo export --platform web
```

O workflow [Mobile CI](.github/workflows/mobile-ci.yml) executa a compatibilidade das dependências, TypeScript, testes de regressão, exportação Android/Web e build da imagem Docker do preview.

## Pontos em evolução

- A autenticação Google utiliza um módulo nativo e não é executável dentro do Expo Go. Nesse ambiente, o botão informa a limitação e o login/cadastro por e-mail e senha permanece disponível. O Google Sign-In funciona em uma build instalada que inclua o módulo nativo.
- Os Termos de Uso e a Política de Privacidade precisam ser publicados e revisados. A versão de aceite atualmente registrada no app é provisória (`DRAFT-0.1`).
- A referência visual dos grupos musculares é provisória e precisa ser individualizada e validada para cada movimento.
- A execução e sincronização de sessões devem continuar sendo validadas em conjunto com o Backend, especialmente em cenários de conectividade instável.

## Repositórios relacionados

- **Mobile:** [devEduLucas/VIGORA_Mobile](https://github.com/devEduLucas/VIGORA_Mobile)
- **Backend:** [devEduLucas/VIGORA_Backend](https://github.com/devEduLucas/VIGORA_Backend)

---

<div align="center">
  <sub>VIGORA — Fitness, nutrição, evolução e treino.</sub>
</div>
