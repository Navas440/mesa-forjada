# Mesa Forjada · versão web com login

Esta é a mesma Mesa Forjada da versão do Claude, com login por **nome e senha**. Seus amigos não precisam de conta do Claude. Tudo usa serviços gratuitos:

- **Supabase**: guarda as contas, o mapa e faz a sala em tempo real.
- **GitHub Pages**: hospeda o site.

Leva uns 15 minutos na primeira vez.

---

## 1. Criar o banco no Supabase

1. Crie uma conta grátis em https://supabase.com e clique em **New project**.
   - Nome: `mesa-forjada`
   - Senha do banco: gere uma e guarde (você quase não vai usar)
   - Região: **South America (São Paulo)**
2. Espere o projeto ficar pronto (1 a 2 minutos).
3. Abra o arquivo `setup.sql` num editor de texto e **troque o código de convite** na linha marcada (`VEXON-2026` é só um exemplo).
4. No Supabase, vá em **SQL Editor > New query**, cole o conteúdo inteiro do `setup.sql` e clique em **Run**. Deve aparecer "Success".
5. Vá em **Project Settings > API** (nos projetos novos: **Project Settings > API Keys** e **Data API**) e copie:
   - **Project URL** (algo como `https://abcd1234.supabase.co`)
   - a chave **anon public** (ou **publishable**, que começa com `sb_publishable_`)

> Nunca use a chave **service_role** / **secret** no site. Ela dá acesso total ao banco.

## 2. Preencher o config.js

Abra `config.js` e cole os dois valores:

```js
window.MF_CONFIG = {
  url: "https://abcd1234.supabase.co",
  anonKey: "sb_publishable_xxxxxxxx"
};
```

## 3. Publicar no GitHub Pages

1. Crie uma conta em https://github.com (se ainda não tiver).
2. Clique em **New repository**, dê o nome `mesa-forjada`, deixe **Public** e crie.
3. Na página do repositório, clique em **uploading an existing file** e arraste **todo o conteúdo desta pasta** (incluindo as pastas `chars` e `mapa`). Clique em **Commit changes**.
4. Vá em **Settings > Pages**, em "Branch" escolha **main** e **/ (root)**, clique em **Save**.
5. Em 1 ou 2 minutos o site fica no ar em: `https://SEU-USUARIO.github.io/mesa-forjada/`

## 4. Primeiro acesso

1. **Você entra primeiro**: abra o site, clique em **Criar conta**, escolha seu nome, uma senha e digite o código de convite. **A primeira conta criada vira o mestre.**
2. No menu do mestre aparecem o link, o código e o botão de convite pelo WhatsApp.
3. Seus amigos abrem o link, clicam em **Criar conta**, usam o código e escolhem um personagem. Você aceita o pedido.

---

## Dia a dia

- O login fica salvo no navegador por 90 dias. O botão **Sair** fica no topo e no menu.
- O mapa fica salvo no Supabase: quem entrar depois vê a cena atual.
- Para trocar o código de convite, rode no SQL Editor:
  `update public.mf_config set valor = 'NOVO-CODIGO' where chave = 'convite';`
- Outros comandos úteis (ver contas, trocar o mestre, apagar conta) estão no final do `setup.sql`.

## Atualizar quando o Claude fizer mudanças

Quando você pedir uma mudança na mesa, o Claude gera um novo pacote. Para atualizar:

1. No GitHub, abra o repositório e envie de novo o `index.html` (e qualquer outro arquivo que mudou) por **Add file > Upload files**.
2. **Não substitua o seu `config.js`**: o pacote novo vem com um config.js vazio.
3. Se o `setup.sql` mudar, rode ele de novo no SQL Editor. Ele não apaga contas nem mapas.

## Se algo der errado

| O que aparece | O que fazer |
|---|---|
| "A mesa ainda não foi configurada" | Preencha o `config.js` (passo 2) e envie de novo. |
| "Não deu para falar com o servidor" | Confira a URL e a chave no `config.js`. Confira se o `setup.sql` rodou sem erro. |
| "Código de convite errado" | Confira o código na tabela `mf_config` do Supabase (Table Editor). |
| Os jogadores não veem os movimentos em tempo real | No Supabase, vá em **Project Settings > Realtime** e deixe ligado o acesso a canais públicos. A mesa também se atualiza sozinha a cada 15 segundos. |
| Projeto do Supabase "pausado" | No plano grátis, projetos parados por 7 dias são pausados. Entre no painel e clique em **Restore**. |

## Segurança, em resumo

- As senhas ficam guardadas só como hash bcrypt. Nem você consegue ver a senha de alguém.
- O site não acessa as tabelas direto: tudo passa por funções que conferem a sessão. Só o mestre grava o mapa e só ele lê os tokens ocultos.
- Os movimentos e dados da sala passam por um canal em tempo real que qualquer pessoa com o link do site e a chave pública poderia escutar. Para uma mesa entre amigos isso é aceitável. Não use a mesa para nada sigiloso.
