import {mediaUrl} from '../content/model'

type MediaRow = {id?: unknown; url?: unknown}

/** List views may return only the columns currently displayed in the drawer. */
export async function selectedMediaURL(row: MediaRow, read: (id: string) => Promise<MediaRow>) {
  let url = row.url
  if (!url && (typeof row.id === 'number' || typeof row.id === 'string')) {
    url = (await read(String(row.id))).url
  }
  if (typeof url !== 'string' || !mediaUrl(url) || /[\u0000-\u001f\u007f\\]/u.test(url)) {
    throw new Error('This image does not have a usable file URL.')
  }
  return url
}
