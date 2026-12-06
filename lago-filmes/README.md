# Lago Filmes · Set & Estoque

App web (PWA) da Lago Filmes para **controle de estoque com NFC e QR Code**, **produção de set**, **mapa de câmeras** e **montagem de kits do assistente de câmera**. Funciona em **Android e iPhone**, pode ser instalado na tela inicial e roda offline.

## Módulos

| Módulo | O que faz |
|---|---|
| **Estoque** | Cadastro de equipamentos (câmera, lente, gimbal, grua, trilho, tripé, follow focus, monitor, baterias, mídia, filtros, luz, áudio, drone…), com montagem (PL, LPL, EF, E, RF…), série, patrimônio e local. Cadastro/busca por **QR Code** (câmera do celular) ou **tag NFC**. Gera e imprime **etiquetas QR**, grava tags NFC, registra saída/devolução/manutenção com histórico. |
| **Produções** | Projetos com cliente, direção, fotografia, equipe e **diárias** (call, locação, cenas). Gera a **ordem do dia** para imprimir. Reserva equipamentos e faz **saída/devolução em lote** lendo QR ou NFC um atrás do outro. |
| **Mapa de câmeras** | Planta baixa com ícones de **câmera, gimbal, grua, trilho, dolly, tripé, steadicam, drone**, atores, luzes, video village, marcas, paredes, portas e objetos. Arraste, gire (alça ●), ajuste campo de visão e alcance da grua/comprimento do trilho, vincule o equipamento do estoque e anote lente/altura. Pode usar foto/planta da locação de fundo. Exporta PNG e gera a lista de câmeras. |
| **Assistente de câmera** | Kits a partir de modelos (câmera principal, gimbal, grua, dolly/trilho, steadicam, drone). Escolhe câmera, lentes, gimbal e acessórios do estoque, confere cada item **S**eparado → **M**ontado → **T**estado, avisa incompatibilidade de montagem lente × câmera, confere por QR/NFC, imprime checklist e dá saída/devolução do kit inteiro. |

## Como usar

O app é estático (HTML/CSS/JS, sem build). Para câmera e NFC funcionarem, ele precisa ser aberto via **HTTPS** (ou `localhost`):

```bash
cd lago-filmes
python3 -m http.server 8080   # abra http://localhost:8080
```

Para usar na equipe, publique a pasta `lago-filmes/` em qualquer hospedagem HTTPS estática (GitHub Pages, Netlify, Vercel, Cloudflare Pages) e no celular use **"Adicionar à tela inicial"**.

Na tela inicial há o botão **"Carregar dados de exemplo"** para ver tudo funcionando.

### Etiquetas: link do item
Cada etiqueta QR e cada tag NFC gravada pelo app guarda um **link** do tipo `https://<endereço-do-app>/?tag=LAGO:<id>`. Ao abrir esse link, o app vai direto ao item. Por isso, publique o app no endereço definitivo **antes** de imprimir etiquetas e gravar tags.

### Android
- QR pela câmera dentro do app; NFC dentro do app no **Chrome** (Web NFC): ler, gravar (`Gravar em tag NFC`) e vincular tags já existentes pelo número de série.

### iPhone (iOS)
- **QR Code:** pelo botão de QR do app (Safari 14.3+) ou com a **Câmera** nativa apontada para a etiqueta.
- **NFC:** o Safari não permite NFC em sites, mas o **próprio iPhone** lê a tag e mostra uma notificação com o link → toque e o item abre (iPhone XS ou mais novo lê em segundo plano; iPhone 7 a X usa o “Leitor de Tags NFC” da Central de Controle).
- **Gravar tags no iPhone:** no item, `Copiar link da tag` → app gratuito **NFC Tools** → Gravar → Adicionar registro → URL → colar → gravar. (Ou grave pelo app num Android.)
- **Importante:** no iPhone os links de tags/QR abrem no **Safari**, e um app adicionado à tela de início guarda dados separados do Safari. Com a **nuvem** ligada isso não importa (entre nos dois); sem ela, use o app pelo Safari.
- Use tags **NTAG213/215/216** (compatíveis com Android e iPhone).

## Nuvem da equipe (Supabase)
Com a nuvem ligada, todos os aparelhos veem o mesmo estoque, produções, mapas e kits **em tempo real**. Cada aparelho também guarda uma cópia local: o app funciona sem internet e envia as alterações quando a conexão volta.

### Configurar (uma vez, ~10 min)
1. Crie uma conta grátis em **supabase.com** → **New project** (região *South America (São Paulo)*).
2. **SQL Editor → New query**: cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique **Run**.
3. Cadastre os e-mails da equipe (mesmo SQL Editor):
   ```sql
   insert into public.membros (email, nome) values
     ('voce@lagofilmes.com.br', 'Seu nome'),
     ('assistente@lagofilmes.com.br', '1º AC');
   ```
4. **Authentication → Users → Add user**: crie o login (e-mail + senha) de cada pessoa. Em **Authentication → Sign In / Providers**, desative *Allow new users to sign up*, para só quem você cadastrou entrar.
5. **Authentication → URL Configuration**: em *Site URL* coloque `https://rodrigosergioeditor-ai.github.io/video-use/` (necessário para o login por link no e-mail).
6. **Project Settings → API**: copie a *Project URL* e a chave *anon public* e coloque em [`js/config.js`](js/config.js) — assim todos os aparelhos já abrem conectados. (Ou cole no app em **Início → Nuvem da equipe → Configurar**.)

A chave *anon* é pública por natureza; quem protege os dados é o login + as regras do banco (só e-mails da tabela `membros` leem ou gravam).

### Como funciona
- Cada equipamento, produção, kit, mapa e linha de histórico é um registro na tabela `registros`. Em edição simultânea do mesmo registro, vale a última gravação.
- Exclusões são marcadas (`excluido = true`) para chegar a todos os aparelhos.
- No primeiro login de um aparelho com dados locais, o app pergunta se envia esses dados para a nuvem ou descarta (útil para dados de exemplo).
- A bolinha no topo mostra o status: verde = sincronizado, azul = enviando, amarelo = offline/sem login, vermelho = erro.
- **iPhone:** com a nuvem, o Safari e o ícone da tela de início mostram os mesmos dados (basta entrar nos dois).

### Backup
Em **Início → Dados e backup** dá para exportar um `.json`. Com a nuvem ligada, importar um backup **soma** os registros (não apaga nada).

## Estrutura
```
index.html, styles.css, manifest.webmanifest, sw.js
js/config.js      endereço e chave do Supabase
js/db.js          armazenamento e utilitários
js/sync.js        sincronização na nuvem
js/scanner.js     QR (câmera), NFC (leitura/gravação), etiquetas
js/icons.js       ícones de categoria e símbolos do mapa
js/views/*.js     estoque, produções, mapa, assistente
vendor/           jsQR (Apache-2.0), qrcode-generator (MIT), supabase-js (MIT)
supabase/schema.sql  tabelas e regras de acesso do banco
```

## Publicação automática
O workflow [`.github/workflows/publicar-lago-filmes.yml`](../.github/workflows/publicar-lago-filmes.yml) publica o app no GitHub Pages sempre que algo em `lago-filmes/` muda na branch `main` (verifica o JavaScript, troca a versão do cache para os celulares baixarem a atualização e envia para a branch `gh-pages`). Também dá para rodar manualmente em **Actions → Publicar app Lago Filmes → Run workflow**.
