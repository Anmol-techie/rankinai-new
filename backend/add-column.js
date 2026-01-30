const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

async function main() {
  try {
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "marketAnalysis" JSONB'
    )
    console.log('✅ Successfully added marketAnalysis column')
  } catch (error) {
    console.error('❌ Error adding column:', error.message)
  } finally {
    await prisma.$disconnect()
  }
}

main()
