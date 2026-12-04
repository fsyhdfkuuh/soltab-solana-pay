# SolTab — Pay with Any Solana Token in Any Local Currency

> **Built for the CoinGecko × Superteam Long Tail Hackathon (Consumer Apps Track)**
> **Live Data Attribution:** Multi-currency fiat FX rates, Solana token USD pricing, and real DEX pool liquidity depth are powered by the [CoinGecko API](https://www.coingecko.com/en/api?utm_source=soltab&utm_medium=referral) and [GeckoTerminal](https://www.geckoterminal.com/solana/pools?utm_source=soltab&utm_medium=referral).

**SolTab** is a zero-jargon **Solana Pay multi-currency checkout** designed so someone brand-new to crypto can bill or pay in seconds without help:

- **Merchants** price items in their own local currency (**EUR, GBP, JPY, USD, CAD, AUD, MYR, NGN, PHP, SGD, BRL**) and settle in **USDC on Solana**.
- **Customers** pay with **any Solana token they hold** (`USDC`, `SOL`, `JUP`, `BONK`, `RAY`, `WIF`, `JTO`, `PYTH`, or search any long-tail SPL token by symbol or mint address).
- **Under the hood**, SolTab fetches live CoinGecko fiat FX rates and Solana DEX pool depth, checks whether the chosen token has enough liquidity to settle cleanly without excessive slippage, verifies the token contract live on Solana Mainnet RPC, and generates a **scannable Solana Pay QR code** + **shareable checkout link**.

---

## Screenshots

### 1. Checkout Studio — Merchant Local Currency Register + Live Customer Checkout
![SolTab Checkout Studio](docs/screenshots/01-checkout-studio.png)

### 2. Customer Mobile-Ready Checkout View — Pay with Any Token, Liquidity Guard & Scannable Solana Pay QR
![SolTab Customer View](docs/screenshots/02-customer-view.png)

### 3. Merchant Settlement & Card-Fee Savings Receipt Ledger
![SolTab Receipts Ledger](docs/screenshots/03-receipts-ledger.png)

---

## Key Consumer Features

1. **11 Global Local Currencies, Zero Mental Math**
   - One-click presets for real-world merchants in Tokyo (`JPY`), Paris (`EUR`), London (`GBP`), Lagos (`NGN`), Manila (`PHP`), and Kuala Lumpur (`MYR`), plus `USD`, `CAD`, `AUD`, `SGD`, and `BRL`.
   - Live CoinGecko FX converts the local bill into exact USDC settlement in real time.

2. **Pay with Any Token + Plain-English Liquidity Safety Guard**
   - Pick from 8 popular Solana tokens or search **any long-tail SPL token** via CoinGecko Onchain search.
   - Automatic traffic-light safety verdict (**Safe to Pay** / **Watch Slippage** / **Unsafe Pool**) based on live Solana DEX pool liquidity depth (filtering out anomalous spoofed-TVL pools) and constant-product price impact.
   - Transparently adds a tiny swap/slippage buffer for non-USDC tokens so merchants always receive 100% of their billed USDC, alongside exact savings vs. traditional international card + FX fees (2.9%–4.4% + $0.30).

3. **Real Scannable Solana Pay QR Codes & Shareable Links**
   - Generates spec-compliant `solana:<recipient>?amount=...&spl-token=...&label=...&message=...&memo=...` URIs rendered as scannable SVG QR codes for Phantom and Solflare mobile wallets.
   - Encodes invoices into shareable checkout URLs (`?m=...&to=...&cur=...&amt=...&item=...`) so customers open straight into **Customer View** without logging in.
   - Includes 1-click **Jupiter USDC Settlement** deep links and a **Demo Receipt** flow with CSV-exportable merchant settlement history.

---

## How CoinGecko API is Used

CoinGecko API data powers every pricing and safety decision in `src/lib/coingecko.ts`:

- **Live Multi-Fiat FX Conversion**: `GET /api/v3/simple/price?ids=usd-coin,solana&vs_currencies=usd,eur,gbp,jpy,cad,aud,myr,ngn,php,sgd,brl` — converts any merchant's local currency bill into exact USDC settlement.
- **Solana Token Pricing & Deepest Pool Liquidity**: `GET /networks/solana/tokens/multi/{mints}?include=top_pools` — fetches real-time USD prices and real DEX pool reserves across Orca, Raydium, and Meteora (filtering anomalous spoofed-TVL pools) to compute exact payment amounts and swap price impact.
- **Long-Tail Token Search**: `GET /search/pools?query={q}&network=solana&include=base_token,dex` — lets customers search any long-tail Solana token and immediately checks whether it has enough liquidity to settle safely.
- **Zero-Config + Key Upgrade**: Works immediately with zero API keys via CoinGecko's public API and GeckoTerminal v2, and seamlessly upgrades to **CoinGecko Analyst / Lite / Pro** (`pro-api.coingecko.com`) or **Demo** keys via `.env` or the in-app **API Key** modal (session memory only; never committed).

---

## How Solana is Used

SolTab integrates directly with Solana in `src/lib/solana.ts` and `src/lib/checkoutMath.ts`:

1. **Standard Solana Pay Transfer Request URIs & QR Codes**: Constructs RFC-compliant `solana:` payment URLs supporting both native SOL and any SPL token (`spl-token=<mint>`) with merchant label, item message, and invoice memo—scannable directly by Phantom and Solflare.
2. **Live Solana Mainnet RPC Token Safety Verification**: Calls `getAccountInfo` (`jsonParsed`) and `getSlot` on Solana Mainnet (`https://solana-rpc.publicnode.com` or custom `VITE_SOLANA_RPC_URL`) to verify every payment token contract on-chain and translate Mint Authority / Freeze Authority status into plain English for newcomers.
3. **Browser Wallet Connect & Jupiter Settlement Links**: Supports Phantom/Solflare wallet connection to auto-fill merchant receiving addresses, and links non-USDC payments to pre-filled **Jupiter** swap routes into USDC (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`).

---

## Local Setup & Tests

```bash
git clone <your-repo-url>
cd soltab-solana-pay
cp .env.example .env   # optional: add CoinGecko Analyst/Pro/Demo API key
npm install
npm test               # runs all 5 Vitest checkout, FX, liquidity & Solana Pay URI tests
npm run dev            # opens http://localhost:5174
```

### Build for Production

```bash
npm run build
npm run preview
```

---

## Disclaimer

SolTab is a checkout quote, liquidity safety check, and Solana Pay URI generator using live CoinGecko market data and Solana Mainnet RPC. Rates and DEX liquidity change continuously; always verify final swap amounts in your wallet before signing.
