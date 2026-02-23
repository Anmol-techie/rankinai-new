import nodemailer from 'nodemailer'

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
})

const FROM = process.env.SMTP_FROM || 'Beacon <noreply@beacon.app>'

class EmailService {
  async sendEmail(to: string, subject: string, html: string) {
    if (!process.env.SMTP_USER) {
      console.log('[Email] SMTP not configured — skipping email:', subject)
      return
    }
    try {
      await transporter.sendMail({ from: FROM, to, subject, html })
      console.log(`[Email] Sent "${subject}" to ${to}`)
    } catch (err) {
      console.error('[Email] Failed to send:', err)
    }
  }

  // --- Templates ---

  alertEmail(companyName: string, alertTitle: string, alertMessage: string, link?: string) {
    return `
      <div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;padding:32px">
        <h2 style="color:#0f172a;font-size:18px;margin:0 0 8px">${companyName} — Alert</h2>
        <h3 style="color:#1e293b;font-size:15px;margin:0 0 12px">${alertTitle}</h3>
        <p style="color:#475569;font-size:14px;line-height:1.6;margin:0 0 20px">${alertMessage}</p>
        ${link ? `<a href="${link}" style="display:inline-block;padding:10px 20px;background:#0f172a;color:#fff;border-radius:8px;text-decoration:none;font-size:13px;font-weight:600">View in Beacon</a>` : ''}
      </div>
    `
  }

  digestEmail(
    companyName: string,
    kpis: { visibilityRate: number; firstChoiceRate: number; sentimentScore: number },
    topChanges: string[],
    actionCount: number,
  ) {
    const changesList = topChanges.map(c => `<li style="color:#475569;font-size:13px;line-height:1.7">${c}</li>`).join('')
    return `
      <div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;padding:32px">
        <h2 style="color:#0f172a;font-size:18px;margin:0 0 20px">${companyName} — Weekly Digest</h2>
        <table style="width:100%;border-collapse:collapse;margin-bottom:24px">
          <tr>
            <td style="padding:12px;background:#f8fafc;border-radius:8px;text-align:center">
              <div style="font-size:22px;font-weight:700;color:#0f172a">${kpis.visibilityRate}%</div>
              <div style="font-size:11px;color:#64748b;margin-top:2px">Visibility</div>
            </td>
            <td style="width:8px"></td>
            <td style="padding:12px;background:#f8fafc;border-radius:8px;text-align:center">
              <div style="font-size:22px;font-weight:700;color:#0f172a">${kpis.firstChoiceRate}%</div>
              <div style="font-size:11px;color:#64748b;margin-top:2px">First Choice</div>
            </td>
            <td style="width:8px"></td>
            <td style="padding:12px;background:#f8fafc;border-radius:8px;text-align:center">
              <div style="font-size:22px;font-weight:700;color:#0f172a">${kpis.sentimentScore}</div>
              <div style="font-size:11px;color:#64748b;margin-top:2px">Sentiment</div>
            </td>
          </tr>
        </table>
        ${topChanges.length > 0 ? `<h3 style="color:#1e293b;font-size:14px;margin:0 0 8px">Key Changes</h3><ul style="padding-left:18px;margin:0 0 20px">${changesList}</ul>` : ''}
        ${actionCount > 0 ? `<p style="color:#475569;font-size:13px;margin:0 0 20px">You have <strong>${actionCount}</strong> open action${actionCount > 1 ? 's' : ''} to review.</p>` : ''}
      </div>
    `
  }

  runCompleteEmail(companyName: string, promptCount: number, modelCount: number) {
    return `
      <div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;padding:32px">
        <h2 style="color:#0f172a;font-size:18px;margin:0 0 8px">${companyName} — Run Complete</h2>
        <p style="color:#475569;font-size:14px;line-height:1.6;margin:0 0 20px">
          Your scheduled simulation run has finished. <strong>${promptCount}</strong> prompts were tested across
          <strong>${modelCount}</strong> model${modelCount > 1 ? 's' : ''}.
        </p>
        <p style="color:#475569;font-size:13px">Head to Beacon to review your updated metrics.</p>
      </div>
    `
  }
}

export default new EmailService()
