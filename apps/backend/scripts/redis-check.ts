import { closeRedisClient, getRedisClient, getUpstashRedis } from '../src/lib/redis.js';

const start = Date.now();
try {
  const rest = getUpstashRedis();
  const restPong = rest ? await rest.ping() : 'NOT_CONFIGURED';

  const tcp = getRedisClient();
  const tcpPong = tcp ? await tcp.ping() : 'NOT_CONFIGURED';

  console.log(`REDIS OK (${Date.now() - start} ms) -> REST=${restPong} TCP=${tcpPong}`);
} catch (err) {
  console.error('REDIS FAIL:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await closeRedisClient();
}
