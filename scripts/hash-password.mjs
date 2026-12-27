import { randomBytes, scryptSync } from "node:crypto";

const password = process.argv[2];
if (!password) {
  console.error("usage: npm run hash-password -- <password>");
  process.exit(1);
}

const salt = randomBytes(16);
const key = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
// Colons, not "$": Next.js and Docker Compose expand "$..." in .env, which cut the old form to pieces.
console.log(["scrypt", 16384, 8, 1, salt.toString("base64url"), key.toString("base64url")].join(":"));
