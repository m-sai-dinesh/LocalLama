// Import this first, so settings are in place before other modules read them.
// Node's --env-file-if-exists flag is avoided on purpose: together with --watch
// and no .env file, it restarts the server on every database write.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = fileURLToPath(new URL('../.env', import.meta.url))
if (existsSync(file)) process.loadEnvFile(file)
