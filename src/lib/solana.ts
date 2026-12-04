import type { TokenChainSafety } from '../types';
import { USDC_MINT, WSOL_MINT } from './checkoutMath';

const DEFAULT_SOLANA_RPC =
  (import.meta.env.VITE_SOLANA_RPC_URL as string | undefined)?.trim() ||
  'https://solana-rpc.publicnode.com';

const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

interface RpcResp<T> {
  result?: T;
  error?: { message?: string };
}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(DEFAULT_SOLANA_RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`Solana RPC HTTP ${res.status}`);
  const json = (await res.json()) as RpcResp<T>;
  if (json.error) throw new Error(json.error.message || 'Solana RPC error');
  return json.result as T;
}

export function isValidSolanaAddress(addr: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr.trim());
}

/**
 * Verifies a payment token mint directly on Solana Mainnet via JSON-RPC
 * and returns a plain-English safety summary for non-crypto consumers.
 */
export async function checkTokenOnSolana(
  mintAddress: string,
  symbol: string,
): Promise<TokenChainSafety> {
  try {
    const [slot, acc] = await Promise.all([
      rpc<number>('getSlot', []).catch(() => null),
      rpc<{
        value: {
          owner?: string;
          data?: {
            parsed?: {
              info?: {
                decimals?: number;
                mintAuthority?: string | null;
                freezeAuthority?: string | null;
              };
            };
          };
        } | null;
      }>('getAccountInfo', [mintAddress, { encoding: 'jsonParsed' }]),
    ]);

    const val = acc?.value;
    if (!val) {
      return {
        mintAddress,
        symbol,
        verifiedOnSolana: false,
        mintAuthorityRevoked: false,
        freezeAuthorityRevoked: false,
        isToken2022: false,
        decimals: null,
        slot,
        plainSummary: 'Token contract could not be verified on Solana mainnet.',
      };
    }

    const info = val.data?.parsed?.info;
    const mintRevoked = (info?.mintAuthority ?? null) === null;
    const freezeRevoked = (info?.freezeAuthority ?? null) === null;
    const isToken2022 = val.owner === TOKEN_2022_PROGRAM;

    let plainSummary = 'Verified on Solana: fixed supply (mint & freeze authorities revoked).';
    if (mintAddress === USDC_MINT) {
      plainSummary = 'Official Circle USDC on Solana (issuer-managed regulated stablecoin).';
    } else if (mintAddress === WSOL_MINT) {
      plainSummary = 'Native Solana (SOL) — no freeze or inflation risk.';
    } else if (!mintRevoked || !freezeRevoked) {
      plainSummary = `Heads up: issuer still controls ${!mintRevoked ? 'minting' : ''}${!mintRevoked && !freezeRevoked ? ' & ' : ''}${!freezeRevoked ? 'freezing' : ''} on this token.`;
    }

    return {
      mintAddress,
      symbol,
      verifiedOnSolana: true,
      mintAuthorityRevoked: mintRevoked,
      freezeAuthorityRevoked: freezeRevoked,
      isToken2022,
      decimals: info?.decimals ?? null,
      slot,
      plainSummary,
    };
  } catch {
    return {
      mintAddress,
      symbol,
      verifiedOnSolana: false,
      mintAuthorityRevoked: false,
      freezeAuthorityRevoked: false,
      isToken2022: false,
      decimals: null,
      slot: null,
      plainSummary: 'Live Solana RPC verification temporarily unavailable.',
    };
  }
}

export async function fetchSolBalance(address: string): Promise<number | null> {
  if (!isValidSolanaAddress(address)) return null;
  try {
    const res = await rpc<{ value: number }>('getBalance', [address.trim()]);
    return (res?.value ?? 0) / 1e9;
  } catch {
    return null;
  }
}

interface InjectedProvider {
  publicKey?: { toString(): string };
  connect: () => Promise<{ publicKey?: { toString(): string } }>;
}

export function getInjectedWallet(): InjectedProvider | null {
  const w = window as unknown as {
    phantom?: { solana?: InjectedProvider };
    solflare?: InjectedProvider;
    solana?: InjectedProvider;
  };
  return w.phantom?.solana ?? w.solana ?? w.solflare ?? null;
}

export async function connectSolanaWallet(): Promise<string> {
  const provider = getInjectedWallet();
  if (!provider) {
    throw new Error('No browser wallet found (Phantom / Solflare). You can still scan the Solana Pay QR code with your phone or run a Test Receipt.');
  }
  const resp = await provider.connect();
  const pk = resp?.publicKey?.toString() ?? provider.publicKey?.toString();
  if (!pk) throw new Error('Wallet connection did not return an address.');
  return pk;
}
