# Autenticação do VIGORA

## Recuperação de senha

1. O app envia o endereço para `POST /api/v1/auth/password/forgot`.
2. O backend gera um token aleatório de uso único, guarda somente seu hash e envia o link pela API transacional Brevo via HTTPS.
3. O link padrão abre `vigora://reset-password?token=...`.
4. A tela `reset-password` envia o token e a nova senha para `POST /api/v1/auth/password/reset`.
5. A API atualiza a senha e revoga as sessões de refresh anteriores.

A entrega depende de `BREVO_API_KEY`, do remetente verificado e de `PASSWORD_RESET_URL` no backend. O backend envia pela API HTTPS do Brevo; a chave não é incluída no aplicativo. Se o servidor não conseguir entregar a mensagem, o app deve exibir a falha recebida (HTTP 503), não uma confirmação falsa.

## Confirmação de e-mail

1. Após o cadastro com e-mail/senha, o app abre `verify-email` e solicita o envio de um link.
2. O backend utiliza a API transacional Brevo para enviar `vigora://verify-email?token=...`.
3. Ao abrir o link, a tela envia o token para `POST /api/v1/auth/email/verification/confirm`.
4. Após a confirmação, o app rotaciona o refresh token para receber um JWT com `email_verified=true`.
5. O login por senha e as rotas privadas ficam bloqueados enquanto a conta não tiver e-mail confirmado.

O Google é uma exceção segura para confirmação: o backend aceita somente um ID Token assinado pelo Google, com audiência válida e `email_verified=true`, antes de marcar o endereço como confirmado.

## Google Sign-In — Android

O botão usa o módulo nativo `@react-native-google-signin/google-signin`. Ele não funciona no Expo Go. Gere uma nova development build, APK de preview ou AAB de produção após adicionar/configurar o módulo.

### Google Cloud Console

1. Configure a tela de consentimento OAuth e publique/teste o app conforme a política de acesso das contas.
2. Crie um OAuth Client ID do tipo **Aplicativo da Web**. Esse ID é utilizado como `webClientId` pelo app para receber o ID Token.
3. Crie um OAuth Client ID do tipo **Android**, com o pacote exato `com.vigora.mobile` e o SHA-1 do certificado que assina a build EAS.
4. Registre os SHA-1 dos certificados que serão utilizados em desenvolvimento/preview e produção, caso sejam diferentes.

### Variáveis do mobile

Configure nos ambientes EAS `preview` e `production`:

- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`: Client ID OAuth do tipo Aplicativo da Web.
- `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`: opcional, para habilitar iOS.
- `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME`: opcional, scheme reverso do Client ID iOS para registrar o callback nativo.

Os Client IDs são identificadores públicos; não coloque Client Secret no app.

### Variável do backend

Configure `GOOGLE_OAUTH_CLIENT_IDS` no serviço backend com os Client IDs Web e Android separados por vírgula. Exemplo de formato:

```dotenv
GOOGLE_OAUTH_CLIENT_IDS=WEB_CLIENT_ID.apps.googleusercontent.com,ANDROID_CLIENT_ID.apps.googleusercontent.com
```

Não copie esse exemplo literalmente: utilize os IDs reais gerados no seu Google Cloud Console. O backend valida a assinatura pelo JWKS do Google, validade temporal, issuer, audience, authorized party (`azp`) e `email_verified`. Não existe endpoint que aceite apenas o e-mail informado pelo aparelho.

### Gerar uma nova build

Depois de salvar as variáveis do EAS:

```bash
eas build --platform android --profile preview
```

Para a versão de loja:

```bash
eas build --platform android --profile production
```

A autenticação Google só poderá ser validada de ponta a ponta depois que o Client ID Web/Android e o SHA-1 de assinatura correspondentes estiverem cadastrados. A integração iOS requer também o Client ID iOS e o URL scheme reverso.
