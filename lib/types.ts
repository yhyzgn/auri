export type Algorithm = 'SHA-1' | 'SHA-256' | 'SHA-512';

export interface Account {
  id: string;
  issuer: string;
  label: string;
  secret: string;
  algorithm: Algorithm;
  digits: 6 | 8;
  period: number;
  domains?: string[];
}

export type AccountInput = Omit<Account, 'id'>;

export interface StoredVault {
  format: 'auri-local';
  version: 2;
  revision: string;
  accounts: Account[];
}

export interface LegacyVault {
  revision: string;
  envelope: unknown;
}

export type VaultRecord = StoredVault | LegacyVault;
