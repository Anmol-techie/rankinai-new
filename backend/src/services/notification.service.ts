import prisma from '../lib/db'

class NotificationService {
  async createNotification(
    userId: string,
    companyId: string,
    type: string,
    title: string,
    message: string,
    link?: string
  ) {
    return prisma.notification.create({
      data: { userId, companyId, type, title, message, link },
    })
  }

  async getUnread(userId: string) {
    return prisma.notification.findMany({
      where: { userId, read: false },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
  }

  async getAll(userId: string, limit: number = 30, offset: number = 0) {
    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.notification.count({ where: { userId } }),
      prisma.notification.count({ where: { userId, read: false } }),
    ])
    return { notifications, total, unreadCount }
  }

  async markRead(notificationId: string) {
    return prisma.notification.update({
      where: { id: notificationId },
      data: { read: true },
    })
  }

  async markAllRead(userId: string) {
    const result = await prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    })
    return result.count
  }

  // --- Auto-create helpers (called from other services) ---

  async notifyVisibilityDrop(userId: string, companyId: string, dropPercent: number) {
    await this.createNotification(
      userId,
      companyId,
      'alert',
      'Visibility dropped significantly',
      `Your AI visibility dropped by ${dropPercent.toFixed(1)}%. Review your presence across models.`,
      `/companies/${companyId}/discovery`
    )
  }

  async notifyNewCompetitor(userId: string, companyId: string, competitorName: string) {
    await this.createNotification(
      userId,
      companyId,
      'warning',
      `New competitor detected: ${competitorName}`,
      `${competitorName} is appearing frequently in AI responses for your market.`,
      `/companies/${companyId}/comparison`
    )
  }

  async notifyRunComplete(userId: string, companyId: string, promptCount: number) {
    await this.createNotification(
      userId,
      companyId,
      'success',
      'Scheduled run completed',
      `${promptCount} prompts were simulated across all models. Check your latest results.`,
      `/companies/${companyId}/overview`
    )
  }

  async notifyHighPriorityAction(userId: string, companyId: string, actionTitle: string) {
    await this.createNotification(
      userId,
      companyId,
      'info',
      'New high-priority action',
      `"${actionTitle}" has been flagged as high priority. Review it on the Actions tab.`,
      `/companies/${companyId}/actions`
    )
  }
}

export default new NotificationService()
