export const peakDrawRoute = /^#peak-draws(?:\/([a-zA-Z0-9_-]{1,100}))?$/

export function peakDrawHref(mountain: string) {
  return '#peak-draws/' + mountain
}
