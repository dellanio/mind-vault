<div align="center">

<img src="assets/icon-preview.png" alt="Ícone do MindVault" width="128" />

# MindVault

**Biblioteca visual pessoal auto-hospedada inspirada no *mymind* — Extensão Microsoft Edge MV3, Backend Cloudflare Worker + R2 + D1 e Galeria Masonry**

[![Navegador](https://img.shields.io/badge/Navegador-Microsoft%20Edge%20(MV3)-0078D7.svg?style=flat&logo=microsoftedge)](extension/)
[![Backend](https://img.shields.io/badge/Backend-Cloudflare%20Workers%20%2B%20R2%20%2B%20D1-F38020.svg?style=flat&logo=cloudflare)](worker/)
[![Frontend](https://img.shields.io/badge/Galeria-Cloudflare%20Pages%20(Masonry)-38BDF8.svg?style=flat)](web/)
[![Linguagem](https://img.shields.io/badge/Linguagem-TypeScript-3178C6.svg?style=flat&logo=typescript)](package.json)
[![Custo](https://img.shields.io/badge/Hospedagem-Cloudflare%20Free%20Tier-success.svg?style=flat)](worker/wrangler.toml)
[![Licença](https://img.shields.io/badge/Licen%C3%A7a-MIT-green.svg?style=flat)](LICENSE)

*Salve imagens em resolução máxima do X.com e da web em um clique, deduplicadas automaticamente no R2, com busca na Omnibox e galeria Masonry.*

[English (README.md)](README.md)

</div>

---

## 🧩 Visão Geral dos Módulos

| Módulo | Diretório | Papel |
|---|---|---|
| **Extensão Edge (MV3)** | [`extension/`](extension/) | Menu de contexto, `Ctrl+Shift+S`, Omnibox (`mv <termo>`), Side Panel de captura, miniaturas WebP (~400 px) via `OffscreenCanvas` e captura dedicada no X.com |
| **Backend Cloudflare Worker** | [`worker/`](worker/) | Autenticação Bearer, deduplicação SHA-256 (16 chars hex) no R2, índice no D1, espelho `.md` autossuficiente no R2, fallback `/media/*`, Visão com IA e sync Second Brain opcionais |
| **Galeria Visual Masonry** | [`web/`](web/) | Grade masonry responsiva com lazy loading WebP, busca instantânea, filtros (`@autor`, topic, domínio, tipo, fonte, cor predominante) e modal de detalhe com edição inline |

---

## ⚡ O Problema

Referências visuais, inspirações de UI e posts do X.com acabam espalhados entre favoritos, pasta de downloads e links quebrados:
- Salvar imagens do **X.com** diretamente costuma baixar miniaturas (`name=small` ou `name=900x900`), perder o `@autor` e o texto do post ou esbarrar em bloqueios de CSP/CORS.
- Serviços pagos prendem seus arquivos em formatos proprietários sem espelho em Markdown.

---

## 💡 A Solução: MindVault

O **MindVault** transforma sua própria conta gratuita na **Cloudflare** em uma memória visual privada e rápida:

1. **Captura do X.com em resolução máxima sem bloqueio de CSP:** o Content Script extrai link do tweet, `@handle` e texto original de `article[data-testid="tweet"]` (botão direito ou botão discreto `🧠 MindVault`), enquanto o Service Worker (`background.ts`) converte `pbs.twimg.com/media/` para `name=orig` (com fallback `4096x4096` → `large`), baixa os bytes, gera miniatura WebP (~400 px) com `OffscreenCanvas` e envia ao Worker.
2. **Armazenamento deduplicado no R2 + espelho `.md`:** o Worker calcula SHA-256 (primeiros 16 hex), evita duplicatas sobrescrevendo o mesmo hash e grava imagem (`x/YYYY-MM/` ou `web/YYYY-MM/`), miniatura (`thumbs/YYYY-MM/`) e espelho `.md` no próprio bucket R2.
3. **Busca visual instantânea:** pesquise pela barra de endereço do Edge (`mv <termo>`), pelo Side Panel ou pela galeria Masonry por texto livre, `#topic`, `@autor`, domínio ou cor predominante.

---

## 🚀 Funcionalidades Principais

- **Extensão Microsoft Edge (`extension/` — Manifest V3):**
  - Menu de contexto **"Salvar no MindVault"** em imagens, texto selecionado, links e páginas.
  - Ícone na barra e atalho `Ctrl+Shift+S` abrindo o Side Panel (`chrome.sidePanel`) já preenchido com o contexto.
  - Omnibox: digite `mv` + espaço + termo de busca na barra de endereço.
- **Cloudflare Worker + R2 + D1 (`worker/`):**
  - Autenticação Bearer em tempo constante (`API_TOKEN`), CORS restrito em produção, limite de **10 MB** por imagem (HTTP 413) e paginação padrão de **60 itens**.
  - Cache imutável (`public, max-age=31536000, immutable`) em mídias versionadas por hash e fallback `GET /media/*`.
  - Sincronização plugável com o Second Brain (`SB_MODE = off | github | gateway`) validada contra `PyYAML` e regras do `sb_lint.py` (topics em kebab-case ASCII máx. 5, `author` entre aspas, `origin: mindvault` e bloco final `## Relações`).
  - Visão com IA opcional (`VISION_API_URL`, `VISION_API_KEY`, `VISION_MODEL` — OpenAI-compatível ou Gemini; **desligada por padrão**).
- **Galeria Masonry (`web/`):**
  - Grade responsiva (1 a 5 colunas), tema escuro/claro, modal em tela dividida com imagem em alta resolução, Markdown renderizado/bruto, edição rápida de nota e tags (`PATCH`), copiar `.md`, abrir fonte e excluir (`DELETE`).

---

## 🏗️ Arquitetura e Endpoints

| Método | Rota | Auth | Descrição |
|---|---|---|---|
| `GET` | `/api/health` | Pública | Healthcheck do Worker |
| `GET` | `/media/*` | Pública | Fallback R2 com `ETag` e `Cache-Control` forte |
| `POST` | `/api/items` | Bearer | Salva imagem (<= 10 MB) + thumb WebP + `.md` no R2 e indexa no D1 (dedup SHA-256) |
| `GET` | `/api/items` | Bearer | Busca livre (`q`) e filtros (`tag`, `color`, `author`, `domain`, `type`, `source`, `page`, `limit`) |
| `GET` | `/api/facets` | Bearer | Contadores de topics, autores, domínios e cores |
| `GET` | `/api/items/:id` | Bearer | Detalhes de um item |
| `PATCH` | `/api/items/:id` | Bearer | Edita título/nota/tags no D1, espelho `.md` no R2 e Second Brain |
| `DELETE` | `/api/items/:id` | Bearer | Remove do D1 e apaga objetos do R2 |

---

## 📦 Instalação e Deploy

### 1. Backend Cloudflare (`worker/`)

```bash
cd worker
npm install

# 1. Ative o R2 uma única vez no Cloudflare Dashboard -> R2 Object Storage -> Enable R2
# 2. Crie o bucket R2
npx wrangler r2 bucket create mindvault-media

# 3. Crie o banco D1 e coloque o database_id em worker/wrangler.toml
npx wrangler d1 create mindvault-db
npx wrangler d1 migrations apply mindvault-db --remote

# 4. Defina o segredo API_TOKEN (nunca grave tokens no repositório)
npx wrangler secret put API_TOKEN

# 5. Publique o Worker
npx wrangler deploy
```

> **URL pública de mídia e CORS:** por padrão (`PUBLIC_MEDIA_BASE_URL = ""`), as mídias são servidas em `https://<seu-worker>.workers.dev/media/...`. Se habilitar `r2.dev` ou Custom Domain, atualize `PUBLIC_MEDIA_BASE_URL` e restrinja `ALLOWED_ORIGINS` em `worker/wrangler.toml` para a URL do seu Pages + `chrome-extension://*`.

### 2. Galeria Web (`web/` — Cloudflare Pages)

```bash
cd web
npm install
npm run build
npx wrangler pages deploy dist --project-name mindvault
```

No primeiro acesso, abra **Configurações** (engrenagem), informe a **URL do Worker** e o **API Token** (salvos apenas no `localStorage`) e clique em **Testar conexão**.

### 3. Extensão no Microsoft Edge (`extension/`)

1. Baixe o `mindvault-extension-v*.zip` em [GitHub Releases](https://github.com/dellanio/mind-vault/releases) e extraia (ou use diretamente a pasta `extension/`, já pré-compilada em `extension/dist/`).
2. Abra `edge://extensions` e ative o **Modo de desenvolvedor**.
3. Clique em **Carregar sem pacote** e selecione a pasta da extensão.
4. Nas **Opções** da extensão, configure **URL do Worker**, **API Token** e **URL da Galeria**, clique em **Testar conexão** e salve.

---

## ⚠️ Limitações Honestas

- **Extensão desempacotada:** pensada para uso pessoal em modo desenvolvedor (`edge://extensions`), sem publicação na Microsoft Edge Add-ons Store.
- **Ativação inicial do R2:** exige habilitar o R2 manualmente uma única vez no painel da Cloudflare antes de criar o bucket via CLI.
- **Seletores do X.com:** a leitura de tweet depende de atributos `data-testid` (`tweet`, `User-Name`, `tweetText`), sujeitos a mudanças caso o X altere seu HTML.
- **Limite de 10 MB e extras desligados por padrão:** uploads acima de 10 MB retornam HTTP 413; Visão por IA e sync com Second Brain (`SB_MODE`) vêm desligados por padrão.

---

## 🔒 Segurança e Privacidade

- **Sem telemetria e 100% auto-hospedado:** todos os dados ficam apenas na sua conta Cloudflare.
- **Zero segredos no código:** tokens ficam apenas em `wrangler secret` e armazenamento local do navegador.
- **Política completa:** leia [docs/PRIVACY.md](docs/PRIVACY.md).

---

## 🛠️ Build e Testes Automatizados

```bash
# Instalar dependências dos 3 módulos
npm run install:all

# Rodar typecheck, ESLint, testes Vitest (19 testes), builds e wrangler --dry-run
npm run verify
```

---

## 📄 Licença

Licenciado sob a **MIT License**. Consulte [LICENSE](LICENSE) para detalhes.
