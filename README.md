# Joule PWA — Calorias (Foto IA + Código de Barras) & Amazfit Helio Strap

PWA pessoal construída em **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase + Gemini API**, otimizada para **iPhone (Safari PWA)** e sincronização com a **Amazfit Helio Strap** via **Zepp → Apple Health → Atalhos iOS**.

## Funcionalidades
- **Deteção de calorias por foto (`/api/analyze-meal`):** Compressão automática no cliente e análise estruturada com **OpenRouter** (cascata de modelos de visão configurável via `OPENROUTER_MODEL` / `OPENROUTER_FALLBACK_MODELS`) + **fallback automático para Gemini `gemini-3.5-flash-lite`** caso ocorra limite `429` ou falha temporária.
- **Scanner de código de barras (`/api/barcode/[code]`):** Leitura pela câmara traseira (`html5-qrcode`) ou introdução manual EAN-13/EAN-8/UPC com consulta à **Open Food Facts API v2**.
- **Integração Amazfit Helio Strap + Zepp (`/api/health/webhook`):**
  - Endpoint `POST /api/health/webhook` compatível com **Atalhos da Apple (iOS Shortcuts)** e **Health Auto Export**.
  - Importação direta de ficheiros CSV exportados pela app Zepp (`ACTIVITY_*.csv` / `SLEEP_*.csv`).
  - As calorias ativas da pulseira ajustam automaticamente o orçamento calórico diário no **Balanço Energético**.
- **Modo Local + Supabase:** Funciona de imediato em modo local no browser; ao configurar `.env.local` + `supabase/schema.sql`, ativa sincronização na nuvem, autenticação e webhooks reais.

## Arrancar localmente

```bash
cp .env.example .env.local
# Preenche GEMINI_API_KEY (e opcionalmente as chaves do Supabase)
npm run dev
```

Abre `http://localhost:3000`.

## Configurar Supabase + Deploy no iPhone
1. Cria um projeto gratuito em [supabase.com](https://supabase.com).
2. No **SQL Editor**, executa todo o conteúdo de `supabase/schema.sql`.
3. Copia `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` para `.env.local` (e para as variáveis de ambiente do Vercel).
4. Faz deploy no Vercel (`vercel --prod`) para ter HTTPS (obrigatório para câmara e PWA no iPhone).
5. No Safari do iPhone: **Partilhar → Adicionar ao ecrã principal**.
6. Na aba **Helio / Zepp** da app, copia o teu URL de webhook + `X-Webhook-Token` e segue os 3 passos para ligar a app **Zepp → Apple Saúde → Atalhos iOS**.
