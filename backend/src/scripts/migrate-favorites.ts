import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function migrateFavorites() {
  console.log('=== Migrate Favorites → Starred ===\n')

  // Check if isFavorite column still exists by attempting a raw query
  try {
    const result = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) as count FROM "Prompt"
      WHERE "isFavorite" = true
    `
    const count = Number(result[0].count)

    if (count === 0) {
      console.log('No prompts with isFavorite=true found. Nothing to migrate.')
      return
    }

    console.log(`Found ${count} prompts with isFavorite=true. Migrating to starred=true...`)

    const updated = await prisma.$executeRaw`
      UPDATE "Prompt" SET "starred" = true
      WHERE "isFavorite" = true AND "starred" = false
    `

    console.log(`Migrated ${updated} prompts from isFavorite to starred.`)
  } catch (error: any) {
    if (error.message?.includes('isFavorite') || error.code === '42703') {
      console.log('Column "isFavorite" no longer exists — migration already complete or column was removed.')
      console.log('Skipping gracefully.')
    } else {
      throw error
    }
  }
}

migrateFavorites()
  .catch((error) => {
    console.error('Migration failed:', error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
