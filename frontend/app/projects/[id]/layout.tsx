'use client'

import { ProjectLayout } from '@/components/project-layout'
import { useParams } from 'next/navigation'

export default function ProjectPageLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const params = useParams()
  const projectId = params.id as string

  return (
    <ProjectLayout projectId={projectId}>
      {children}
    </ProjectLayout>
  )
}
