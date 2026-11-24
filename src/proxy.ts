import {NextResponse, type NextRequest} from 'next/server'

export function proxy(request: NextRequest) {
  const {pathname, searchParams} = request.nextUrl
  if (pathname === '/en/contact' || pathname === '/zh-Hant/contact') {
    const destination = request.nextUrl.clone()
    destination.pathname = pathname.replace(/\/contact$/, '/about')
    destination.hash = 'contact'
    return NextResponse.redirect(destination, 308)
  }
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    const language = searchParams.get('workspaceLanguage')
    if (request.method !== 'GET' || (language !== 'en' && language !== 'zh-Hant')) return NextResponse.next()

    // On the next request Payload reads the interface cookie and loads the
    // matching content translation. Keep the same document, filters and view.
    const destination = request.nextUrl.clone()
    destination.searchParams.delete('workspaceLanguage')
    destination.searchParams.set('locale', language)
    const response = NextResponse.redirect(destination, {
      status: 303,
      headers: {'Cache-Control': 'private, no-store'},
    })
    response.cookies.set('payload-lng', language === 'en' ? 'en' : 'zh-TW', {
      path: '/', maxAge: 365 * 24 * 60 * 60, sameSite: 'lax',
    })
    return response
  }

  const headers = new Headers(request.headers)
  headers.set('x-site-locale', pathname.split('/')[1] === 'en' ? 'en' : 'zh-Hant')
  return NextResponse.next({request: {headers}})
}

export const config = {matcher: [
  '/en/:path*', '/zh-Hant/:path*', '/customize',
  {source: '/admin/:path*', has: [{type: 'query', key: 'workspaceLanguage'}],
    missing: [{type: 'header', key: 'next-router-prefetch'}, {type: 'header', key: 'purpose', value: 'prefetch'}]},
]}
