// Indirection keeps the legacy public key from being frozen by Next at build time.
export function serverURL(env:NodeJS.ProcessEnv):string {
  return env.SERVER_URL||env.NEXT_PUBLIC_SERVER_URL||'http://localhost:3000'
}

export function payloadSecret(env:NodeJS.ProcessEnv):string {
  const secret=env.PAYLOAD_SECRET
  if(env.NODE_ENV==='production'&&(!secret||secret.length<32||/development-only|REPLACE_WITH|CHANGE_ME|placeholder/i.test(secret))) {
    throw new Error('Production requires a unique PAYLOAD_SECRET of at least 32 characters.')
  }
  return secret||'development-only-not-for-production'
}
