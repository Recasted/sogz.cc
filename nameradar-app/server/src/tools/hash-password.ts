// Usage: npm run hash-password   (prompts for the passphrase, prints ADMIN_PASSWORD_HASH)
import { createInterface } from "node:readline/promises";
import { hashPassword } from "../crypto";

const rl = createInterface({ input: process.stdin, output: process.stdout });
const pw = (await rl.question("Admin passphrase (12+ characters): ")).trim();
rl.close();
if (pw.length < 12) { console.error("Use at least 12 characters."); process.exit(1); }
console.log(`\nADMIN_PASSWORD_HASH=${hashPassword(pw)}\n`);
