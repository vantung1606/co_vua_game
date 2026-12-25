const RESEND_ENDPOINT = 'https://api.resend.com/emails';

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Password-reset mail over the Resend HTTP API (no SMTP: Railway blocks it on small plans).
 * Without RESEND_API_KEY, development prints the link to the server console and
 * production logs that mail is not configured, never the token itself.
 */
export function createMailer({ env = process.env, logger, fetchImpl = fetch }) {
  const baseUrl = (env.PUBLIC_BASE_URL || (env.NODE_ENV === 'production' ? 'https://chessorax.online' : 'http://localhost:5175')).replace(/\/+$/, '');
  const configured = Boolean(env.RESEND_API_KEY && env.MAIL_FROM);

  async function sendPasswordReset({ to, displayName, token }) {
    // The token travels in the fragment, so it never reaches access logs or Referer headers.
    const link = `${baseUrl}/reset-password#token=${encodeURIComponent(token)}`;
    if (!configured) {
      if (env.NODE_ENV === 'production') logger.warn('mail_not_configured', { kind: 'password_reset' });
      else process.stdout.write(`[DEV MAIL] Password reset link: ${link}\n`);
      return;
    }
    const res = await fetchImpl(RESEND_ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [to],
        subject: 'Đặt lại mật khẩu Chessorax',
        text: `Chào ${displayName},\n\nMở liên kết sau trong 30 phút để đặt mật khẩu mới:\n${link}\n\nNếu bạn không yêu cầu, hãy bỏ qua thư này.`,
        html: `<p>Chào ${escape(displayName)},</p><p><a href="${escape(link)}">Đặt mật khẩu mới</a> (liên kết có hiệu lực 30 phút).</p><p>Nếu bạn không yêu cầu, hãy bỏ qua thư này.</p>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Mail provider responded ${res.status}`);
  }

  return { configured, sendPasswordReset };
}
