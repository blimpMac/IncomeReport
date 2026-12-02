const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  try {
    const payload = await request.json()
    const username = String(payload?.username || '').trim()
    const password = String(payload?.password || '')
    if (!/^[A-Za-z0-9._-]{3,32}$/.test(username) || !password) {
      return json({ error: 'Username or password is incorrect.' }, 401)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!supabaseUrl || !serviceKey || !anonKey) {
      console.error('Username login is missing its Supabase runtime configuration.')
      return json({ error: 'Username sign-in is temporarily unavailable.' }, 500)
    }

    const query = new URLSearchParams({
      select: 'email',
      username: `ilike.${username}`,
      is_active: 'eq.true',
      limit: '1',
    })
    const accountResponse = await fetch(`${supabaseUrl}/rest/v1/income_app_access?${query}`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    })
    if (!accountResponse.ok) {
      console.error('Username access lookup failed:', accountResponse.status)
      return json({ error: 'Username sign-in is temporarily unavailable.' }, 500)
    }
    const accounts = await accountResponse.json()
    const email = String(accounts?.[0]?.email || '').trim()
    if (!email) return json({ error: 'Username or password is incorrect, or this account is not approved for E-WORKS access.' }, 401)

    const signInResponse = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    if (!signInResponse.ok) {
      return json({ error: 'Username or password is incorrect, or this account is not approved for E-WORKS access.' }, 401)
    }

    return json(await signInResponse.json())
  } catch (error) {
    console.error('Username sign-in failed:', error)
    return json({ error: 'Unable to sign in. Check your username and password.' }, 400)
  }
})
