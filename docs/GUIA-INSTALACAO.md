# Instalando o FlyStock no seu laboratório: guia passo a passo

*[English version](INSTALL-GUIDE.md) · PDF para imprimir: [Português](FlyStock-guia-de-instalacao.pdf) · [English](FlyStock-installation-guide.pdf)*

Este guia é para quem **não tem experiência com programação**. Você não precisa escrever nem editar nenhum código.
Vai clicar em alguns sites, baixar um arquivo e digitar **três comandos curtos**, que você pode copiar desta página.

**Tempo necessário:** cerca de 45 minutos, uma única vez.
**Custo:** gratuito. Cada laboratório usa o FlyStock na sua própria conta gratuita do Google Firebase; nada é
compartilhado com outros laboratórios.

### O que você precisa
- Uma **conta Google** para a pessoa que vai administrar o FlyStock (o/a PI ou gerente do laboratório).
  Se a conta Google da sua instituição der erro na Parte 1, use um Gmail pessoal; veja a dica lá.
- Um computador com **Windows, Mac ou Linux** e acesso à internet.

### O plano
| Parte | O que você faz | Tempo |
|---|---|---|
| [1](#parte-1--criar-um-projeto-no-firebase) | Criar um projeto gratuito no Firebase (onde o FlyStock vai ficar) | 5 min |
| [2](#parte-2--ativar-o-login-com-o-google) | Ativar o "Login com o Google" | 2 min |
| [3](#parte-3--criar-o-banco-de-dados) | Criar o banco de dados | 3 min |
| [4](#parte-4--registrar-o-flystock-e-copiar-as-configurações) | Registrar o FlyStock e copiar as configurações | 3 min |
| [5](#parte-5--baixar-o-flystock-já-configurado) | Baixar o FlyStock já configurado para o seu laboratório | 2 min |
| [6](#parte-6--publicar-o-flystock) | Publicar o FlyStock na internet (3 comandos) | 15 min |
| [7](#parte-7--primeiro-acesso-e-configuração-do-laboratório) | Primeiro acesso e configuração do laboratório | 10 min |
| [8](#parte-8--backup-semanal-e-e-mails-de-pedidos-recomendado) | Backup semanal e e-mails de pedidos de cópia (recomendado) | 5 min |

> **Dica:** o site do Firebase às vezes muda o nome dos menus, ou mostra os nomes em português ou em inglês. Neste guia,
> os nomes em português aparecem primeiro e o nome em inglês entre parênteses. Se algum botão não for exatamente igual,
> procure o mais parecido: o que importa é a ordem dos passos.
>
> O **aplicativo FlyStock** em si está em inglês; os botões do app aparecem em inglês, com a explicação em português.

---

## Parte 1 – Criar um projeto no Firebase
O Firebase é o serviço gratuito do Google que vai guardar seus estoques e hospedar o aplicativo.

1. Acesse **<https://console.firebase.google.com>** e entre com a conta Google do/da PI ou gerente do laboratório.
2. Clique em **"Criar um projeto"** (*Create a project*) ou **"Adicionar projeto"**.
3. **Nome do projeto:** algo como `laboratorio-silva-moscas`. Abaixo do nome, o Firebase mostra o **ID do projeto**;
   o endereço do seu app será `https://<ID-do-projeto>.web.app`. Clique em **Continuar**.
4. Se perguntar sobre o **Gemini** ou o **Google Analytics**, pode **desativar**; o FlyStock não precisa deles.
   Clique em **Continuar / Criar projeto** e aguarde cerca de um minuto.
5. Clique em **Continuar** quando aparecer que o projeto está pronto.

✅ **Você deve ver:** a página de visão geral do seu projeto no console do Firebase.

> **Dica – erros de "permissão" ou "política da organização":** algumas universidades não permitem que as contas Google
> institucionais criem projetos na nuvem. Nesse caso, crie o projeto do Firebase com um **Gmail pessoal**. Os membros do
> laboratório continuam podendo entrar no FlyStock com as contas da universidade; só quem administra o projeto precisa
> da conta pessoal.

---

## Parte 2 – Ativar o login com o Google
1. No menu à esquerda, abra **Authentication** (pode estar em **Criação/Build** ou **Segurança/Security**).
   Clique em **"Vamos começar"** (*Get started*).
2. Abra a aba **"Método de login"** (*Sign-in method*) e clique em **Google**.
3. Ligue a opção **"Ativar"** (*Enable*), escolha o seu e-mail em **"E-mail de suporte do projeto"** e clique em
   **"Salvar"** (*Save*).

✅ **Você deve ver:** "Google" na lista como **Ativado** (*Enabled*).

---

## Parte 3 – Criar o banco de dados
1. No menu à esquerda, abra **Bancos de dados e armazenamento → Firestore** (*Databases & Storage → Firestore*;
   em consoles mais antigos: *Build → Firestore Database*). Clique em **"Criar banco de dados"** (*Create database*).
   - Pode aparecer um aviso sobre **"Pipelines"** ou sobre a edição **Enterprise**: **ignore**.
2. **Edição:** escolha **Standard**. A Enterprise não é gratuita.
3. **ID do banco de dados:** deixe **`(default)`**. Não digite outro nome; o FlyStock procura o banco padrão.
4. **Local:** escolha o mais **próximo do seu laboratório**. No Brasil: `southamerica-east1 (São Paulo)`.
   Não dá para mudar depois, mas qualquer escolha funciona.
5. **Regras de segurança:** escolha **"Iniciar no modo de produção"** (*Start in production mode*). O FlyStock troca
   essas regras pelas dele na Parte 6.
6. Clique em **"Avançar"** quando houver e depois em **"Criar"** (*Create*). Aguarde um minuto.

✅ **Você deve ver:** uma página de banco de dados vazia. Está certo: o FlyStock preenche depois.

> Se o Firebase pedir **cartão de crédito ou mudança de plano** nesta parte, volte: provavelmente foi escolhida a
> edição Enterprise ou foi digitado um ID diferente de `(default)`.

---

## Parte 4 – Registrar o FlyStock e copiar as configurações
1. No topo do menu à esquerda, clique no **ícone de engrenagem ⚙️ → "Configurações do projeto"** (*Project settings*).
2. Desça até **"Seus apps"** (*Your apps*) e clique no ícone redondo **`</>`** (Web).
3. **"Apelido do app"** (*App nickname*): `FlyStock`. Marque **"Também configurar o Firebase Hosting para este app"**
   (mantenha o site sugerido). Clique em **"Registrar app"** (*Register app*).
4. A próxima tela mostra um bloco de código que começa com `const firebaseConfig = {`. **Selecione esse bloco, de
   `const firebaseConfig = {` até `};`, e copie** (Ctrl+C, ou ⌘+C no Mac). Se no topo aparecer `npm install`, escolha
   antes a opção **"Usar uma tag `<script>`"**; qualquer opção mostra o mesmo bloco.
5. Clique em **"Avançar"** (*Next*) nas telas seguintes e depois em **"Continuar no console"**. Não é preciso instalar
   nada do que elas mencionam.

> Perdeu o bloco? Ele fica sempre em **⚙️ Configurações do projeto → Seus apps → FlyStock →
> "Configuração do SDK" → Config**.

Esses valores **não são secretos**: o Firebase foi feito para que eles sejam públicos, já que eles acabam dentro da
própria página. Quem protege os seus dados são as regras de permissão do FlyStock.

---

## Parte 5 – Baixar o FlyStock já configurado
1. Abra a **página de configuração do FlyStock: <https://guiolive-spot.github.io/flystock-app/setup.html>**
   (a página está em inglês; os passos abaixo explicam cada caixa).
2. **Caixa 1** (*Paste your Firebase settings*): cole o bloco `firebaseConfig` copiado na Parte 4. Uma linha verde
   confirma o seu projeto.
3. **Caixa 2** (*Who is the lab admin?*): digite o **e-mail Google do/da administrador(a) do laboratório**, a conta
   com que o/a PI ou gerente vai entrar. Vários e-mails podem ser separados por vírgula.
4. **Caixa 3** (*Your time zone*): confira o fuso horário (vem preenchido pelo seu computador, por exemplo
   `America/Sao_Paulo`).
5. Clique em **Download my FlyStock**. Você recebe um arquivo chamado **`flystock.zip`**.
6. **Descompacte o arquivo:**
   - **Windows:** clique com o botão direito em `flystock.zip` → **"Extrair Tudo…"** → **"Extrair"**.
   - **Mac:** dê dois cliques em `flystock.zip`.
   - **Linux:** clique com o botão direito em `flystock.zip` → **"Extrair aqui"**.

✅ **Você deve ver:** uma pasta chamada **`flystock`** com `firebase.json`, `firestore.rules`, uma pasta `public` e mais
alguns arquivos. Essa pasta é o FlyStock do seu laboratório.

> **Guarde o `flystock.zip` em um lugar seguro**, por exemplo no seu Google Drive. A página de configuração também se
> lembra das suas respostas neste computador, o que torna a atualização futura um único clique.

---

## Parte 6 – Publicar o FlyStock
Agora você coloca o FlyStock na internet usando a ferramenta oficial do Firebase. Você só digita três comandos, e cada
um aparece abaixo, pronto para copiar.

> **O que é um terminal?** Uma janela onde você digita comandos em vez de clicar. Copie um comando desta página, cole na
> janela e aperte **Enter**.
> Para colar: **Windows** botão direito dentro da janela, ou Ctrl+V; **Mac** ⌘+V; **Linux** Ctrl+Shift+V.

### 6.1 Obter a ferramenta do Firebase e abri-la na pasta do FlyStock

<details open>
<summary><b>Windows</b></summary>

1. Baixe a ferramenta do Firebase para Windows: **<https://firebase.tools/bin/win/instant/latest>**
   (um arquivo chamado `firebase-tools-instant-win.exe`). Não é preciso instalar nada.
2. Dê dois cliques no arquivo baixado.
   - Se o Windows disser **"O Windows protegeu o computador"**, clique em **"Mais informações" → "Executar assim mesmo"**.
     É a ferramenta oficial do Google.
   - Abre-se uma janela preta. Se ela pedir para entrar na conta Google ou perguntar sobre envio de dados de uso, siga as
     perguntas (responder **Y** ou **n** à pergunta sobre dados de uso fica a seu critério).
3. Nessa janela preta, vá até a pasta do FlyStock: digite `cd /d ` (com um espaço no final), depois **arraste a pasta
   `flystock` do Explorador de Arquivos para dentro da janela preta** e aperte **Enter**.

</details>

<details>
<summary><b>Mac</b></summary>

1. Abra o **Terminal** (aperte ⌘+Espaço, digite `Terminal`, aperte Enter).
2. Copie este comando, cole no Terminal e aperte **Enter**:

   ```bash
   curl -sL https://firebase.tools | bash
   ```

   Quando pedir a **senha** (*Password*), digite a senha do seu Mac e aperte Enter.
   Nada aparece enquanto você digita a senha; isso é normal.
3. Vá até a pasta do FlyStock: digite `cd ` (com um espaço no final), depois **arraste a pasta `flystock` do Finder para
   dentro da janela do Terminal** e aperte **Enter**.

</details>

<details>
<summary><b>Linux</b></summary>

1. Abra a **pasta `flystock`** no gerenciador de arquivos, clique com o botão direito em uma área vazia dentro dela e
   escolha **"Abrir no Terminal"**.
2. Copie este comando, cole e aperte **Enter**. Digite sua senha se for pedida; nada aparece enquanto você digita, o que
   é normal.

   ```bash
   curl -sL https://firebase.tools | bash
   ```

</details>

**Confira se está tudo certo:** digite isto e aperte Enter:

```bash
firebase --version
```

Deve aparecer um número de versão (por exemplo `14.2.0`). Se aparecer "command not found" ou "não é reconhecido", veja
[Solução de problemas](#solução-de-problemas).

### 6.2 Entrar no Firebase
```bash
firebase login
```
Abre-se uma janela do navegador. Escolha **a mesma conta Google usada na Parte 1** e clique em **Permitir** (*Allow*).
Volte ao terminal; ele mostra **"Success! Logged in as …"**.
(Se nenhum navegador abrir, use `firebase login --no-localhost` e siga as instruções que aparecerem.)

### 6.3 Publicar
```bash
firebase deploy --only hosting,firestore
```
Leva cerca de um minuto. No final você deve ver:

```
✔  Deploy complete!
Hosting URL: https://<ID-do-seu-projeto>.web.app
```

🎉 **Esse endereço é o FlyStock do seu laboratório.** Salve nos favoritos e compartilhe com o laboratório.

---

## Parte 7 – Primeiro acesso e configuração do laboratório
1. Abra o endereço do seu FlyStock (o *Hosting URL*) e clique em **Sign in with Google**, usando o
   **e-mail de administrador(a) da Parte 5**. Você vira administrador(a) automaticamente: o menu mostra **Admin**,
   **Import** e **Requests**.
2. **Admin → Lab settings** (configurações do laboratório): nome do laboratório, **prefixo dos códigos** (*Stock code
   prefix*: por exemplo `DM` gera os códigos `DM-0001`; **defina isso antes de cadastrar estoques**), suas
   estufas/incubadoras (*Locations*) e os intervalos de troca por temperatura. Clique em **Save settings**.
3. **Cadastre seus estoques:**
   - **A partir de uma planilha:** **Import** → *Choose file* → confira as correspondências das colunas e a pré-visualização
     → **Import**. O botão *Template (Excel)* baixa uma planilha modelo, se você estiver começando do zero.
   - **Um por um:** **Stocks → New stock**.
4. **Convide as pessoas:** envie o endereço do seu FlyStock. Elas entram com o Google e ficam aguardando aprovação. Em
   **Admin → Users**, clique em **Approve as user** (membros do laboratório) ou **as viewer** (colaboradores que só devem
   ver os genótipos e pedir cópias).

| Papel | O que pode fazer |
|---|---|
| **Admin** | Tudo: estoques, usuários, configurações, importação, backups, pedidos |
| **User** (usuário) | Ver todos os estoques; adicionar notas e fazer cópias dos estoques do laboratório; gerenciar totalmente as próprias cópias |
| **Viewer** (visitante) | Ver o catálogo de genótipos e pedir cópias |

5. **No celular:** abra o endereço e entre com o Google.
   - **Android (Chrome):** menu **⋮ → "Instalar app"** ou **"Adicionar à tela inicial"**.
   - **iPhone (Safari):** **Compartilhar → "Adicionar à Tela de Início"**.

---

## Parte 8 – Backup semanal e e-mails de pedidos (recomendado)
Um pequeno script gratuito do Google:
- **copia tudo para uma planilha no seu Google Drive toda semana** (sua rede de segurança);
- **envia por e-mail os pedidos de cópia feitos pelos visitantes** e avisa quando você responde.

1. Acesse **<https://script.google.com>** com **a mesma conta Google da Parte 1** e clique em **"Novo projeto"**.
   Renomeie para `FlyStock backup`.
2. Na sua pasta `flystock`, abra o arquivo **`backup/FlyStockBackup.gs`** com um editor de texto (Windows: Bloco de
   Notas; Mac: TextEdit; Linux: Editor de Texto). Selecione tudo, copie e **cole no editor do script**, substituindo o
   que estiver lá. O ID do seu projeto já está preenchido.
3. Clique em **⚙️ "Configurações do projeto"** (à esquerda) e marque **"Mostrar arquivo de manifesto 'appsscript.json'
   no editor"**. Volte ao **Editor** (ícone `< >`), clique em **`appsscript.json`** e substitua o conteúdo pelo do arquivo
   **`backup/appsscript.json`** da sua pasta.
4. **Salve** (Ctrl+S / ⌘+S). Na barra de ferramentas, escolha a função **`installEverything`** e clique em
   **"Executar"**.
5. O Google pede permissão: **"Revisar permissões"** → escolha sua conta. Se aparecer **"O Google não verificou este
   app"**, clique em **"Avançado" → "Acessar FlyStock backup (não seguro)"**: é o seu próprio script. Depois clique em
   **"Permitir"**.

✅ **Você deve ver:**
- **"Backup OK"** no registro, na parte de baixo;
- uma planilha chamada **FlyStock backup** no seu Google Drive;
- no FlyStock, **Admin → Backups** mostra um **OK** verde.

---

## Atualizando o FlyStock depois
Quando uma nova versão for anunciada:
1. Abra a **[página de configuração](https://guiolive-spot.github.io/flystock-app/setup.html)** no mesmo computador.
   Suas respostas estão salvas. Clique em **Download my FlyStock** e descompacte, substituindo a pasta `flystock`
   antiga.
2. Abra o terminal na pasta como na **Parte 6.1** e rode:

   ```bash
   firebase deploy --only hosting,firestore
   ```

**Seus estoques nunca são afetados por uma atualização**; só o aplicativo muda. As pessoas recebem a versão nova na
próxima vez que abrirem o FlyStock. O número da versão aparece abaixo do nome de cada pessoa no menu.
Se as notas da atualização disserem que o **script de backup** mudou, repita a Parte 8, passos 2 a 5.

---

## Solução de problemas
| O que aparece | O que fazer |
|---|---|
| **`firebase: command not found`** (Mac/Linux) ou **"não é reconhecido"** (Windows) | Mac/Linux: feche o terminal, abra de novo e tente outra vez; se continuar, rode de novo o comando de instalação da Parte 6.1. Windows: use a janela preta aberta pelo `firebase-tools-instant-win.exe`, não um Prompt de Comando comum. |
| **`Not in a Firebase app directory`** | O terminal não está na pasta `flystock`. Repita o passo `cd` da Parte 6.1. Se você descompactou dentro de outra pasta `flystock`, arraste a pasta de dentro. |
| **`HTTP Error: 403`** / **"permission"** ao publicar | O terminal está conectado com outra conta Google. Rode `firebase logout` e depois `firebase login` com a conta da Parte 1. |
| **"Firestore database not found"** ou erro sobre **`(default)`** ao publicar | A Parte 3 não foi concluída, ou o banco recebeu outro ID. Crie o banco de novo com o ID `(default)`. |
| O login mostra **"auth/unauthorized-domain"** ou não faz nada | Use exatamente o endereço que apareceu ao publicar (`…web.app`). Se usar outro endereço, adicione-o em **Authentication → Configurações → Domínios autorizados**. |
| O/a administrador(a) vê **"Waiting for approval"** (aguardando aprovação) | O e-mail usado para entrar não é o que foi digitado na Parte 5 (confira erros de digitação ou outra conta). Baixe de novo na página de configuração com o e-mail certo e repita a Parte 6.3. |
| Depois de uma atualização, o app continua com a cara antiga | Feche o FlyStock e abra de novo. Se precisar, limpe uma vez os dados do site: Chrome → ícone à esquerda do endereço → **Configurações do site → Excluir dados**. |
| Um **visitante (viewer) não vê nenhum estoque** | Como admin: **Admin → Rebuild viewer catalog**. Se aparecer "permission denied", rode de novo o comando da Parte 6.3. |
| Script de backup: **"Cloud Firestore API has not been used in project …"** | No editor do script: **⚙️ Configurações do projeto → Projeto do Google Cloud Platform (GCP) → Alterar projeto**, digite o **número do projeto** do Firebase (⚙️ Configurações do projeto no Firebase) e rode `installEverything` de novo. |
| Outra coisa | Copie a mensagem de erro exata e [abra uma *issue* no GitHub](https://github.com/guiolive-spot/flystock-app/issues). |

---

## Palavras usadas neste guia
- **Firebase:** serviço do Google que guarda os seus dados e hospeda o app (gratuito na escala de um laboratório).
- **Projeto:** o espaço do seu laboratório no Firebase. Cada laboratório tem o seu, totalmente separado dos outros.
- **Deploy / publicar:** enviar o app para o Firebase, para que ele fique disponível no seu endereço.
- **Terminal:** uma janela para digitar comandos.
- **ZIP:** um único arquivo que contém uma pasta; "descompactar" ou "extrair" transforma de volta em pasta.
