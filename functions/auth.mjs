// moriori.org admin sign-in
// Lets editors sign in with their GitHub account. Netlify runs this at
// /.netlify/functions/auth. It needs three settings in Netlify
// (Project configuration > Environment variables):
//   GITHUB_CLIENT_ID      from the moriori.org GitHub App
//   GITHUB_CLIENT_SECRET  from the moriori.org GitHub App (keep private)
//   GITHUB_REPO           the repository, written as owner/name

import crypto from 'node:crypto';

const COOKIE = 'moriori_oauth_state';

const headers = extra => Object.assign({ 'Cache-Control': 'no-store' }, extra);

function message(text, status = 400) {
  const safe = String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Sign-in</title><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;color:#2a2035">' +
    '<h1 style="font-size:1.3rem">Sign-in problem</h1><p>' + safe + '</p><p><a href="/admin.html">Back to the admin page</a></p></body>',
    { status, headers: headers({ 'Content-Type': 'text/html; charset=utf-8' }) });
}

export default async (req) => {
  const url = new URL(req.url);
  const clientId = process.env.GITHUB_CLIENT_ID;
  const secret = process.env.GITHUB_CLIENT_SECRET;
  const repo = process.env.GITHUB_REPO;
  if (!clientId || !secret || !repo) {
    return message('Sign-in is not set up yet. One or more settings are missing in Netlify.', 500);
  }

  // The admin page asks which repository to use.
  if (url.searchParams.has('config')) {
    return new Response(JSON.stringify({ repo }), { headers: headers({ 'Content-Type': 'application/json' }) });
  }

  const code = url.searchParams.get('code');

  // Step 1: send the editor to GitHub to sign in.
  if (!code) {
    const state = crypto.randomBytes(16).toString('hex');
    const target = new URL('https://github.com/login/oauth/authorize');
    target.searchParams.set('client_id', clientId);
    target.searchParams.set('state', state);
    return new Response(null, {
      status: 302,
      headers: headers({
        Location: target.toString(),
        'Set-Cookie': COOKIE + '=' + state + '; Path=/.netlify/functions/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600'
      })
    });
  }

  // Step 2: GitHub sends the editor back here. Check it is the same
  // sign-in that started above, then swap the code for an access key.
  const match = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]+)'));
  if (!match || match[1] !== url.searchParams.get('state')) {
    return message('The sign-in could not be verified. Please try again.');
  }

  let data;
  try {
    const res = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, client_secret: secret, code })
    });
    data = await res.json();
  } catch (e) {
    return message('GitHub could not be reached. Please try again in a moment.', 502);
  }
  if (!data.access_token) {
    return message('GitHub did not approve the sign-in (' + (data.error_description || data.error || 'unknown reason') + ').');
  }

  // Hand the access key to the admin page. It is kept only in this browser
  // tab and disappears when the tab is closed.
  const key = JSON.stringify(data.access_token).replace(/</g, '\\u003c');
  return new Response(
    '<!doctype html><meta charset="utf-8"><title>Signing in…</title><script>' +
    'sessionStorage.setItem("moriori_admin_token",' + key + ');location.replace("/admin.html");</script>',
    {
      status: 200,
      headers: headers({
        'Content-Type': 'text/html; charset=utf-8',
        'Set-Cookie': COOKIE + '=; Path=/.netlify/functions/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0'
      })
    });
};
