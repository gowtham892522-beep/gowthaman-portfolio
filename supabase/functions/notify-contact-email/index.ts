// Optional Supabase Edge Function: Sends contact email notification to gowtham892522@gmail.com
// Requires RESEND_API_KEY secret configured in Supabase Edge Functions (never in frontend code).
import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';

const ADMIN_EMAIL = 'gowtham892522@gmail.com';

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  if (!resendApiKey) {
    return new Response(
      JSON.stringify({
        sent: false,
        reason: 'Email provider not configured (RESEND_API_KEY secret missing). In-app notification remains active.',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const body = await req.json();
    const { sender_name, sender_email, subject, message, submitted_at } = body;

    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: Deno.env.get('RESEND_FROM_EMAIL') || 'Portfolio Notifications <onboarding@resend.dev>',
        to: [ADMIN_EMAIL],
        subject: `New Contact Message Received: ${subject}`,
        text: [
          'New Contact Message Received!',
          `Sender: ${sender_name}`,
          `Email: ${sender_email}`,
          `Subject: ${subject}`,
          `Message: ${message}`,
          `Received: ${submitted_at || new Date().toISOString()}`,
        ].join('\n\n'),
      }),
    });

    if (!emailRes.ok) {
      const details = await emailRes.text();
      return new Response(JSON.stringify({ sent: false, error: details }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ sent: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ sent: false, error: err instanceof Error ? err.message : 'Unknown error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
});
