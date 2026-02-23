import Redis from 'ioredis'

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379'

let redis: Redis | null = null

function getRedis(): Redis | null {
  if (redis) return redis
  try {
    redis = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      retryStrategy: (times) => {
        if (times > 3) return null // Stop retrying after 3 attempts
        return Math.min(times * 200, 2000)
      },
    })
    redis.connect().catch(() => {
      console.warn('Redis not available — caching disabled')
      redis = null
    })
    redis.on('error', () => {
      // Silently handle — app works without cache
    })
    return redis
  } catch {
    return null
  }
}

// Build a namespaced cache key
export function cacheKey(prefix: string, ...parts: string[]): string {
  return `beacon:${prefix}:${parts.join(':')}`
}

// Get a cached value (returns null on miss or if Redis is unavailable)
export async function cacheGet<T = any>(key: string): Promise<T | null> {
  const client = getRedis()
  if (!client) return null
  try {
    const raw = await client.get(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

// Set a cached value with TTL (seconds)
export async function cacheSet(key: string, value: any, ttlSeconds: number): Promise<void> {
  const client = getRedis()
  if (!client) return
  try {
    await client.set(key, JSON.stringify(value), 'EX', ttlSeconds)
  } catch {
    // Non-critical — continue without caching
  }
}

// Delete a specific cache key
export async function cacheDel(key: string): Promise<void> {
  const client = getRedis()
  if (!client) return
  try {
    await client.del(key)
  } catch {
    // Non-critical
  }
}

// Invalidate all keys matching a pattern (e.g. "beacon:overview-kpis:companyId:*")
export async function cacheInvalidate(pattern: string): Promise<void> {
  const client = getRedis()
  if (!client) return
  try {
    const keys = await client.keys(pattern)
    if (keys.length > 0) {
      await client.del(...keys)
    }
  } catch {
    // Non-critical
  }
}

// Invalidate all beacon caches for a company (call after simulation completes)
export async function invalidateBeaconCaches(companyId: string): Promise<void> {
  await cacheInvalidate(`beacon:*:${companyId}:*`)
}
