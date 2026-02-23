import IORedis from 'ioredis'

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379'

/** Shared Redis connection for BullMQ queues and general use */
const redis = new IORedis(REDIS_URL, {
  maxRetriesPerRequest: null, // required by BullMQ
})

redis.on('error', (err) => {
  console.error('[Redis] Connection error:', err.message)
})

redis.on('connect', () => {
  console.log('[Redis] Connected to', REDIS_URL.replace(/\/\/.*@/, '//***@'))
})

export default redis
