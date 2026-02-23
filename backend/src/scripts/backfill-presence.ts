import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const BATCH_SIZE = 100

function classifyPresence(sim: {
  mentionsCompany: boolean
  recommendationPosition: number | null
}): { quality: 'PRIMARY' | 'SECONDARY' | 'MENTION' | 'ABSENT'; weight: number } {
  if (!sim.mentionsCompany) {
    return { quality: 'ABSENT', weight: 0 }
  }

  if (sim.recommendationPosition === 1) {
    return { quality: 'PRIMARY', weight: 100 }
  }

  if (sim.recommendationPosition !== null && sim.recommendationPosition >= 2 && sim.recommendationPosition <= 3) {
    return { quality: 'SECONDARY', weight: 70 }
  }

  // Mentioned but not in top positions (or no position data)
  return { quality: 'MENTION', weight: 40 }
}

async function backfillPresence() {
  console.log('=== Backfill Presence Quality on Historical Simulations ===\n')

  const totalMissing = await prisma.simulation.count({
    where: { presenceQuality: null },
  })

  if (totalMissing === 0) {
    console.log('All simulations already have presenceQuality set. Nothing to backfill.')
    return
  }

  console.log(`Found ${totalMissing} simulations missing presenceQuality.`)
  console.log(`Processing in batches of ${BATCH_SIZE}...\n`)

  let processed = 0

  while (processed < totalMissing) {
    const batch = await prisma.simulation.findMany({
      where: { presenceQuality: null },
      select: {
        id: true,
        mentionsCompany: true,
        recommendationPosition: true,
      },
      take: BATCH_SIZE,
    })

    if (batch.length === 0) break

    // Update each simulation in the batch
    const updates = batch.map((sim) => {
      const { quality, weight } = classifyPresence(sim)
      return prisma.simulation.update({
        where: { id: sim.id },
        data: {
          presenceQuality: quality,
          presenceWeight: weight,
        },
      })
    })

    await prisma.$transaction(updates)

    processed += batch.length

    // Log progress
    const counts = { PRIMARY: 0, SECONDARY: 0, MENTION: 0, ABSENT: 0 }
    for (const sim of batch) {
      const { quality } = classifyPresence(sim)
      counts[quality]++
    }
    console.log(
      `  Batch ${Math.ceil(processed / BATCH_SIZE)}: ${batch.length} updated ` +
        `(P:${counts.PRIMARY} S:${counts.SECONDARY} M:${counts.MENTION} A:${counts.ABSENT}) ` +
        `— ${processed}/${totalMissing} total`
    )
  }

  console.log(`\nBackfill complete. ${processed} simulations updated.`)
}

backfillPresence()
  .catch((error) => {
    console.error('Backfill failed:', error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
