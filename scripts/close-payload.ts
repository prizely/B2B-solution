import type {Payload} from 'payload'
// The adapter resets schema state in destroy(), but leaves its pg pool open.
export async function closePayload(payload:Payload){
  const pool=(payload.db as unknown as {pool?:{end:()=>Promise<void>;ending?:boolean}}).pool
  await payload.destroy()
  // Payload 3.93 keeps a checked-out monitoring client. Do not wait indefinitely.
  // Callers exit only after their awaited application work has completed.
  if(pool&&!pool.ending)void pool.end().catch(()=>{})
}
