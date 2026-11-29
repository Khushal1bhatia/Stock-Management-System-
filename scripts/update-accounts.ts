/**
 * Updates the two seeded accounts in place without touching inventory data.
 *
 * Use this instead of `npm run db:seed` when a database already has data:
 * the seed resets every table, while this script only rewrites the accounts
 * named by SEED_ADMIN_* and SEED_OPERATOR_*.
 *
 *   npx tsx scripts/update-accounts.ts
 *
 * Set DATABASE_URL first when running against production.
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";

const prisma = new PrismaClient();

/** "Khushal Bhatia.1" -> "KB", "ASO" -> "AS". */
function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const accounts = [
  {
    username: (process.env.SEED_ADMIN_USERNAME || "aso.admin").trim().toLowerCase(),
    name: process.env.SEED_ADMIN_NAME || "Khushal Bhatia.1",
    password: process.env.SEED_ADMIN_PASSWORD,
    role: "ADMIN" as const
  },
  {
    username: (process.env.SEED_OPERATOR_USERNAME || "aso.user").trim().toLowerCase(),
    name: process.env.SEED_OPERATOR_NAME || "ASO",
    password: process.env.SEED_OPERATOR_PASSWORD,
    role: "OPERATOR" as const
  }
];

async function main() {
  for (const account of accounts) {
    if (!account.password || account.password.length < 8) {
      throw new Error(
        `Set SEED_${account.role === "ADMIN" ? "ADMIN" : "OPERATOR"}_PASSWORD (8+ characters) before running this script.`
      );
    }

    const existing = await prisma.user.findUnique({ where: { username: account.username } });
    if (!existing) {
      console.log(`- ${account.username}: not found, skipped`);
      continue;
    }

    const passwordHash = await hashPassword(account.password);
    await prisma.$transaction([
      prisma.session.deleteMany({ where: { userId: existing.id } }),
      prisma.user.update({
        where: { id: existing.id },
        data: {
          name: account.name,
          initials: initials(account.name),
          passwordHash,
          role: account.role,
          active: true
        }
      })
    ]);

    console.log(`- ${account.username}: updated (${account.role}, ${account.name})`);
  }

  console.log("Sessions for the updated accounts were revoked.");
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
