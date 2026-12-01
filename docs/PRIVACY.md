# MindVault — Privacy Policy / Política de Privacidade

Last updated / Última atualização: 2026-12-01

## English

**MindVault is self-hosted on your own Cloudflare account and collects zero telemetry.**

- **No third-party tracking or accounts.** MindVault contains no analytics, crash reporting, advertising, or central MindVault servers. You own your Cloudflare Worker, R2 bucket, D1 database, and Pages deployment.
- **What the Edge extension accesses.** Only the page, selected text, link, or image you explicitly choose to capture (via right-click menu, toolbar button, `Ctrl+Shift+S`, or the `🧠 MindVault` button on X.com), plus Omnibox queries (`mv <term>`) sent directly to your own Worker API.
- **Where credentials are stored.**
  - Extension settings (`apiUrl`, `apiToken`, optional `galleryUrl` and optional webhook) are stored locally in `chrome.storage.local` on your browser profile.
  - Web gallery settings (`apiUrl`, `apiToken`) are stored locally in `localStorage`.
  - Backend secrets (`API_TOKEN`, optional `GITHUB_TOKEN`, `SB_GATEWAY_*`, `VISION_*`) live exclusively as encrypted Cloudflare Worker Secrets.
- **Optional external integrations.**
  - Second Brain synchronization (`SB_MODE`) is **off by default** (`"off"`). When enabled, Markdown notes are sent only to the repository or gateway you configure.
  - AI Vision enrichment (`VISION_*`) is **off by default**. When configured, captured images are sent only to your chosen OpenAI-compatible or Gemini endpoint.
- **X.com media fetching.** Image bytes from `pbs.twimg.com` are fetched strictly by the Extension Service Worker and uploaded only to your own Worker endpoint.

**Contact:** open an issue at https://github.com/dellanio/mind-vault/issues.

---

## Português

**O MindVault é auto-hospedado na sua própria conta Cloudflare e não coleta nenhuma telemetria.**

- **Sem rastreamento de terceiros nem contas centrais.** O MindVault não possui analytics, envio de crash reports, anúncios ou servidor central. Você controla seu próprio Cloudflare Worker, bucket R2, banco D1 e Pages.
- **O que a extensão do Edge acessa.** Apenas a página, texto selecionado, link ou imagem que você escolher capturar explicitamente (menu de contexto, ícone da barra, `Ctrl+Shift+S` ou botão `🧠 MindVault` no X.com), além das buscas da Omnibox (`mv <termo>`) enviadas diretamente para a sua API do Worker.
- **Onde as credenciais ficam salvas.**
  - As configurações da extensão (`apiUrl`, `apiToken`, `galleryUrl` e webhook opcional) ficam apenas em `chrome.storage.local` no seu navegador.
  - As configurações da galeria web ficam apenas em `localStorage`.
  - Os segredos do backend (`API_TOKEN` e opcionais `GITHUB_TOKEN`, `SB_GATEWAY_*`, `VISION_*`) ficam exclusivamente nos **Cloudflare Worker Secrets**.
- **Integrações externas opcionais.**
  - A sincronização com o Second Brain (`SB_MODE`) vem **desligada por padrão** (`"off"`). Quando ativada, envia notas Markdown apenas para o repositório ou gateway que você configurar.
  - O enriquecimento por Visão com IA (`VISION_*`) vem **desligado por padrão**. Quando configurado, envia imagens apenas para o endpoint OpenAI-compatível ou Gemini escolhido por você.
- **Download de mídia no X.com.** Os bytes das imagens em `pbs.twimg.com` são baixados exclusivamente pelo Service Worker da extensão e enviados apenas para o seu Worker.

**Contato:** abra uma issue em https://github.com/dellanio/mind-vault/issues.
