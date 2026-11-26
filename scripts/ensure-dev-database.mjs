import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'

// Only a Windows checkout already initialized by db:local owns this cluster.
const project = fileURLToPath(new URL('../', import.meta.url))
if (process.platform === 'win32' && existsSync(new URL('../.local/postgres/PG_VERSION', import.meta.url))) {
  // Resolve Next's own environment loader so overrides match the dev server.
  const nextRequire = createRequire(import.meta.resolve('next/package.json'))
  nextRequire('@next/env').loadEnvConfig(project, true)
  const uri = URL.parse(process.env.DATABASE_URL || '')
  if (process.env.TEMPLATE_MODE !== 'true' && uri && ['postgres:', 'postgresql:'].includes(uri.protocol)
      && ['127.0.0.1', 'localhost'].includes(uri.hostname) && uri.port === '55432') {
    try {
      execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
        fileURLToPath(new URL('./local-db.ps1', import.meta.url)), '-StartExisting'],
      {cwd: project, stdio: 'inherit', windowsHide: true})
    } catch (error) {
      console.error('The project database could not start. See the database message above or run pnpm db:local.')
      process.exitCode = error.status || 1
    }
  }
}
