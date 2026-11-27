import { accessSync, constants, existsSync, readdirSync } from 'fs'
import { join } from 'path'

function isWritable(path: string): boolean {
  try {
    accessSync(path, constants.W_OK)
    return true
  } catch {
    return false
  }
}

/**
 * Returns the storage root and any bucket directories directly under it that the
 * current process cannot write to. A missing root is not reported — it is created
 * on first use.
 */
export function findUnwritableDirs(root: string): string[] {
  if (!existsSync(root)) return []
  if (!isWritable(root)) return [root]
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(root, entry.name))
    .filter((dir) => !isWritable(dir))
}
