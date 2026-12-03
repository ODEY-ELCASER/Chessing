import { prisma } from '../src/lib/prisma.js';

const start = Date.now();
try {
  const [users, ratings, games] = await Promise.all([
    prisma.user.count(),
    prisma.userRating.count(),
    prisma.game.count(),
  ]);
  console.log(`DB OK (${Date.now() - start} ms) -> users=${users} ratings=${ratings} games=${games}`);
} catch (err) {
  console.error('DB FAIL:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
