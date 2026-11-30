import {labels, type PieceType} from '../pieces'

const files = ['cardinal-red.webp', 'diagonal-red.webp', 'cloth.png']

export function portraitUrls(role: PieceType | undefined) {
  return files.map(file => import.meta.env.BASE_URL + 'portraits/' + role + '/' + file)
}

// Warm the browser image cache without creating WebGL textures on the world map.
const imageRequests = new Map<string, Promise<void>>()

function warmImage(url: string) {
  const pending = imageRequests.get(url)
  if (pending) return pending

  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.decoding = 'async'
  image.fetchPriority = 'low'
  image.src = url
  const request = image.decode().catch(() => {
    imageRequests.delete(url)
  })
  imageRequests.set(url, request)
  return request
}

export async function warmBoardPortraits(signal: AbortSignal) {
  const {connection} = navigator as Navigator & {
    connection?: {saveData?: boolean; effectiveType?: string}
  }
  if (connection?.saveData || connection?.effectiveType?.endsWith('2g')) return

  for (const role of Object.keys(labels) as PieceType[]) {
    if (signal.aborted || document.hidden) return
    await Promise.all(portraitUrls(role).map(warmImage))
  }
}
