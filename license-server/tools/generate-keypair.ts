import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Công cụ sinh cặp khóa Ed25519 (chỉ chạy trong môi trường tin cậy, không commit private.pem lên Git!).
 * Cách chạy: npm run keygen -- 2026-12
 */
const kid = process.argv[2]?.trim() || new Date().toISOString().slice(0, 7);
const outDir = path.resolve(process.cwd(), 'keys-output');
fs.mkdirSync(outDir, { recursive: true });

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const publicPem = publicKey.export({ format: 'pem', type: 'spki' }).toString();
const privatePem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();

const privPath = path.join(outDir, `${kid}-private.pem`);
const pubJsonPath = path.join(outDir, `${kid}-public-entry.json`);

fs.writeFileSync(privPath, privatePem, { mode: 0o600 });
fs.writeFileSync(
  pubJsonPath,
  JSON.stringify({ keys: [{ kid, publicKeyPem: publicPem }] }, null, 2),
  { mode: 0o644 },
);

console.log(`Đã sinh cặp khóa Ed25519 cho kid="${kid}":`);
console.log(`- Private key (CHỈ ĐẶT TRÊN SERVER/KMS, KHÔNG COMMIT): ${privPath}`);
console.log(`- Public key (copy vào resources/license-public-keys.json của app): ${pubJsonPath}`);
