// Supabase Edge Function : Réinitialisation de mot de passe par code de secours
// Déploiement : supabase functions deploy reset-password --no-verify-jwt
// La clé SUPABASE_SERVICE_ROLE_KEY est fournie automatiquement côté serveur Supabase (JAMAIS dans GitHub).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
  'https://enzo-lamanna.github.io',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'http://localhost:8080',
];

function corsHeaders(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : 'https://enzo-lamanna.github.io';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
}

function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let raw = '';
  for (let i = 0; i < bytes.length; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `ARC-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

Deno.serve(async (req: Request) => {
  const headers = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Méthode non autorisée' }), { status: 405, headers });
  }

  try {
    const { username, recoveryCode, newPassword } = await req.json();
    const cleanUser = String(username || '').trim();
    const cleanCode = String(recoveryCode || '').trim().toUpperCase();
    const cleanPass = String(newPassword || '');

    if (!/^[a-zA-Z0-9_-]{3,20}$/.test(cleanUser) || cleanCode.length < 16 || cleanPass.length < 8) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Pseudo, code de secours ou nouveau mot de passe invalide (min. 8 caractères).' }),
        { status: 400, headers }
      );
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const newRecoveryCode = generateRecoveryCode();

    const { data, error } = await supabaseAdmin.rpc('verify_and_rotate_recovery_code', {
      p_username: cleanUser,
      p_code: cleanCode,
      p_new_code: newRecoveryCode,
    });

    if (error || !data || !data.ok) {
      const locked = data?.reason === 'locked';
      return new Response(
        JSON.stringify({
          ok: false,
          error: locked
            ? 'Trop de tentatives. Réessaie dans 15 minutes.'
            : 'Pseudo ou code de secours incorrect.',
        }),
        { status: locked ? 429 : 401, headers }
      );
    }

    const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(data.user_id, {
      password: cleanPass,
    });

    if (updErr) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Impossible de mettre à jour le mot de passe.' }),
        { status: 500, headers }
      );
    }

    return new Response(
      JSON.stringify({ ok: true, newRecoveryCode }),
      { status: 200, headers }
    );
  } catch {
    return new Response(
      JSON.stringify({ ok: false, error: 'Requête invalide.' }),
      { status: 400, headers }
    );
  }
});
