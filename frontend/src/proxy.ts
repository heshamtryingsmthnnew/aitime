import { NextResponse, type NextRequest } from 'next/server';

// A page can't answer 410 on its own, and a shared check that was turned off
// has to: it tells crawlers and link previews the page is gone for good.
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export async function proxy(req: NextRequest) {
  const hash = req.nextUrl.pathname.split('/')[2];
  try {
    const res = await fetch(`${API_URL}/c/${hash}`, { method: 'HEAD', cache: 'no-store' });
    if (res.status === 410) return NextResponse.rewrite(new URL('/check-gone', req.url), { status: 410 });
  } catch { /* the page does its own fetch and shows its own error */ }
  return NextResponse.next();
}

export const config = { matcher: '/c/:hash' };
