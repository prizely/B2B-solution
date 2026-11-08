import {test} from 'node:test'
import assert from 'node:assert/strict'
import {payloadSecret,serverURL} from '../src/lib/runtime'
test('server URL prefers runtime configuration and re-reads changed values',()=>{
  const env:NodeJS.ProcessEnv={NODE_ENV:'production',NEXT_PUBLIC_SERVER_URL:'https://legacy.example'}
  assert.equal(serverURL(env),'https://legacy.example')
  env.SERVER_URL='https://first.example'
  assert.equal(serverURL(env),'https://first.example')
  env.SERVER_URL='https://second.example'
  assert.equal(serverURL(env),'https://second.example')
  delete env.SERVER_URL
  env.NEXT_PUBLIC_SERVER_URL='https://updated-legacy.example'
  assert.equal(serverURL(env),'https://updated-legacy.example')
  delete env.NEXT_PUBLIC_SERVER_URL
  assert.equal(serverURL(env),'http://localhost:3000')
})
test('production refuses missing, short and example secrets',()=>{
  for(const secret of [undefined,'short','development-only-not-for-production','REPLACE_WITH_A_LONG_RANDOM_SECRET'])assert.throws(()=>payloadSecret({NODE_ENV:'production',PAYLOAD_SECRET:secret}),/Production requires/)
  assert.equal(payloadSecret({NODE_ENV:'production',PAYLOAD_SECRET:'a'.repeat(64)}),'a'.repeat(64))
  assert.ok(payloadSecret({NODE_ENV:'development'}))
})
