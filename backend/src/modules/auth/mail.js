// Gửi email qua HTTPS để dùng được trên Render Free.
export async function sendRecoveryEmail(config, { to, url, language = 'vi' }) {
  const english = language === 'en'
  const subject = english ? 'Reset your vCraft password' : 'Đặt lại mật khẩu vCraft'
  const text = english
    ? `Open this link within 30 minutes to reset your vCraft password:\n${url}\n\nIf you did not request this, ignore this email.`
    : `Mở liên kết trong 30 phút để đặt lại mật khẩu vCraft:\n${url}\n\nNếu bạn không gửi yêu cầu, hãy bỏ qua email này.`
  const brevo = config.provider === 'brevo'
  const response = await fetch(
    brevo ? 'https://api.brevo.com/v3/smtp/email' : 'https://api.resend.com/emails',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(brevo ? { 'api-key': config.apiKey } : { Authorization: 'Bearer ' + config.apiKey }),
      },
      body: JSON.stringify(
        brevo
          ? {
              sender: { name: 'vCraft', email: config.from },
              to: [{ email: to }],
              subject,
              textContent: text,
            }
          : { from: config.from, to: [to], subject, text },
      ),
      signal: AbortSignal.timeout(10000),
    },
  )
  if (!response.ok) {
    const error = new Error('Email provider rejected the request')
    error.status = response.status
    throw error
  }
}
