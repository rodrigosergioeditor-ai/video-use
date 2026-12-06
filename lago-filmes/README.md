# Lago Filmes · Set & Estoque

App web (PWA) da Lago Filmes para **controle de estoque com NFC e QR Code**, **produção de set**, **mapa de câmeras** e **montagem de kits do assistente de câmera**. Funciona no celular, pode ser instalado na tela inicial e roda offline.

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

### NFC
- Funciona no **Chrome para Android** (Web NFC). O iPhone não permite NFC em páginas web — use QR Code.
- Use tags NTAG213/215/216. No item, **"Gravar em tag NFC"** grava `LAGO:<id>`; **"Vincular tag NFC"** usa o número de série de uma tag já existente.

### QR Code
- As etiquetas impressas contêm `LAGO:<id>`. Também é possível vincular QR/códigos de barras já existentes (lidos pela câmera ou digitados).

## Dados
Os dados ficam salvos no aparelho (localStorage). Use **Exportar/Importar backup** na tela inicial para levar os dados a outro aparelho. Para vários usuários sincronizados em tempo real, o próximo passo é ligar o app a um backend (ex.: Supabase/Firebase).

## Estrutura
```
index.html, styles.css, manifest.webmanifest, sw.js
js/db.js          armazenamento e utilitários
js/scanner.js     QR (câmera), NFC (leitura/gravação), etiquetas
js/icons.js       ícones de categoria e símbolos do mapa
js/views/*.js     estoque, produções, mapa, assistente
vendor/           jsQR (Apache-2.0) e qrcode-generator (MIT)
```
