import { Resend } from 'resend';

const DEFAULT_FROM = 'Komis Kenkey <noreply@komiskenkey.com>';

let resendClient = null;

function getClient() {
  if (!resendClient) {
    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
      throw new Error('RESEND_API_KEY is not configured');
    }

    resendClient = new Resend(apiKey);
  }

  return resendClient;
}

function getFromAddress() {
  return process.env.RESEND_FROM_EMAIL || DEFAULT_FROM;
}

export async function sendOtpEmail(toEmail, otpCode) {
  const client = getClient();

  await client.emails.send({
    from: getFromAddress(),
    to: toEmail,
    subject: 'Your Komis Kenkey verification code',
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 24px;">
        <div style="text-align: center; margin-bottom: 32px;">
          <h1 style="font-size: 22px; font-weight: 700; color: #111827; margin: 0;">Komis Kenkey</h1>
        </div>
        <p style="font-size: 16px; color: #374151; line-height: 1.6; margin: 0 0 24px;">
          Use this code to verify your email and complete your signup:
        </p>
        <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 24px;">
          <span style="font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #111827; font-family: monospace;">
            ${otpCode}
          </span>
        </div>
        <p style="font-size: 14px; color: #6b7280; line-height: 1.6; margin: 0 0 8px;">
          This code expires in <strong>10 minutes</strong>.
        </p>
        <p style="font-size: 14px; color: #6b7280; line-height: 1.6; margin: 0;">
          If you did not request this code, you can safely ignore this email.
        </p>
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 32px 0 16px;" />
        <p style="font-size: 12px; color: #9ca3af; text-align: center; margin: 0;">
          Komis Kenkey &middot; East Legon, Accra
        </p>
      </div>
    `,
  });
}
