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
2. O backend utiliza a API transacional Brevo para enviar um e-mail HTML com identidade visual do VIGORA e um botão com URL HTTPS, configurada em `EMAIL_VERIFICATION_URL`.
3. A URL HTTPS abre uma página hospedada pelo próprio backend. O token não é consumido no carregamento: o usuário precisa tocar em **Confirmar meu e-mail**, evitando que scanners automáticos de links consumam o token.
4. A página envia o token por formulário para `POST /api/v1/auth/email/verification/link`. Após a confirmação, mostra uma página de sucesso com o botão **Abrir VIGORA**.
5. O botão utiliza o deep link `vigora://verify-email?verified=true`; o app abre a tela de confirmação e rotaciona o refresh token para receber um JWT com `email_verified=true`.
6. O login por senha e as rotas privadas ficam bloqueados enquanto a conta não tiver e-mail confirmado.

No Render, configure `EMAIL_VERIFICATION_URL=https://vigora-backend.onrender.com/api/v1/auth/email/verification/link`. A URL precisa ser HTTPS; o endereço `vigora://` é usado somente no retorno da página web para o aplicativo.

O Google é uma exceção segura para confirmação: o backend aceita somente um ID Token assinado pelo Google, com audiência válida e `email_verified=true`, antes de marcar o endereço como confirmado.

## Google Sign-In — Android

O botão utiliza o módulo nativo `@react-native-google-signin/google-signin`. Ele não funciona no Expo Go; é necessário instalar uma build EAS que inclua o módulo. Quando o botão é pressionado dentro do Expo Go, o aviso exibido pelo VIGORA é esperado e nenhuma solicitação OAuth é enviada. Esse aviso não indica que o Client ID esteja errado.

### Google Cloud Console

1. Configure a tela de consentimento OAuth e publique/teste o app conforme a política de acesso das contas.
2. Crie um OAuth Client ID do tipo **Aplicativo da Web**. Esse ID é usado como `webClientId` para receber o ID Token.
3. Crie um OAuth Client ID do tipo **Android**, com o pacote exato `com.vigora.mobile` e o SHA-1 do certificado que assina a build EAS.
4. Registre no cliente Android todos os SHA-1 que serão usados (por exemplo, preview e produção), caso os certificados sejam diferentes.

### Vincular o projeto EAS

Na raiz do repositório, entre na conta Expo correta e vincule o projeto uma única vez:

```bash
npx eas-cli@latest login
npx eas-cli@latest init
```

O comando adiciona `extra.eas.projectId` à configuração Expo. Esse ID deve ser mantido no Git.

### Variáveis do mobile

Configure o Client ID Web nos ambientes EAS `preview` e `production`:

```bash
npx eas-cli@latest env:set --name EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID --value "SEU_WEB_CLIENT_ID.apps.googleusercontent.com" --environment preview --visibility plaintext
npx eas-cli@latest env:set --name EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID --value "SEU_WEB_CLIENT_ID.apps.googleusercontent.com" --environment production --visibility plaintext
```

- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`: obrigatório para Google Sign-In Android.
- `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`: opcional, para habilitar iOS.
- `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME`: opcional, scheme reverso do Client ID iOS para registrar o callback nativo.

Os Client IDs são identificadores públicos; não coloque Client Secret no aplicativo. A URL pública da API já está configurada nos perfis `preview` e `production` do `eas.json`.

### Conferir o certificado de assinatura Android

Depois que o EAS criar ou registrar o keystore do aplicativo, consulte as credenciais:

```bash
npx eas-cli@latest credentials --platform android
```

Consulte o SHA-1 do keystore utilizado no perfil Android e adicione-o ao OAuth Client Android no Google Cloud Console. Se preview e produção usarem keystores diferentes, registre ambos. Depois de salvar o SHA-1, gere novamente o APK para incorporar a configuração.

### Variável do backend

Configure `GOOGLE_OAUTH_CLIENT_IDS` no serviço backend com os Client IDs Web e Android separados por vírgula. Exemplo de formato:

```dotenv
GOOGLE_OAUTH_CLIENT_IDS=WEB_CLIENT_ID.apps.googleusercontent.com,ANDROID_CLIENT_ID.apps.googleusercontent.com
```

Não copie esse exemplo literalmente: utilize os IDs reais gerados no seu Google Cloud Console. O backend valida a assinatura pelo JWKS do Google, validade temporal, issuer, audience, authorized party (`azp`) e `email_verified`. Não existe endpoint que aceite apenas o e-mail informado pelo aparelho.

### Gerar uma nova build

Depois de vincular o EAS e configurar as variáveis/certificado para Google:

```bash
npm run build:android:preview
```

O APK também pode ser construído antes da configuração do Google Sign-In; nesse caso, o login por e-mail e senha continua disponível e o botão Google informa que falta o Client ID Web. A autenticação Google só poderá ser validada de ponta a ponta depois que os Client IDs e o SHA-1 de assinatura correspondentes estiverem cadastrados.

**Importante:** o `webClientId` informado ao `GoogleSignin.configure()` precisa ser o OAuth Client ID do tipo **Aplicativo da Web**, nunca o Client ID Android. Cadastre esse mesmo Client ID Web como `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` no ambiente EAS `preview` (e também em `production` quando necessário). O Client ID Android deve usar o pacote `com.vigora.mobile` e o SHA-1 do certificado que assina o APK. No backend, `GOOGLE_OAUTH_CLIENT_IDS` deve aceitar os Client IDs Web e Android, separados por vírgula. Não é necessário colocar Client Secret ou API Key no aplicativo mobile.
