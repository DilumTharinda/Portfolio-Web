// Usage: node scripts/hash-password.mjs '<password>'
// Prints a value for ADMIN_PASSWORD_HASH (format: scrypt$<salt hex>$<hash hex>).
import { randomBytes, scryptSync } from "node:crypto";

const password = process.argv[2];
if (!password) {
  console.error("Usage: node scripts/hash-password.mjs '<password>'");
  process.exit(1);
}
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 64);
console.log(`scrypt$${salt.toString("hex")}$${hash.toString("hex")}`);
