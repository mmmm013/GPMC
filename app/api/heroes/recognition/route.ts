import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isPerson } from '@/lib/people';

export const dynamic = 'force-dynamic';

/* "Recognize a hero": one story, kept for G Putnam Music to read (public.hero_recognitions).
   People only (lib/people.ts). Nothing is published from here. */
const CATEGORIES = new Set(['medical', 'first_responder', 'military', 'educator', 'other']);
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]+/g, ' ').trim().slice(0, max);

export async function POST(req: Request) {
  if (!(await isPerson(req))) return NextResponse.json({ error: 'people_only' }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const row = {
    from_name: clean(b.name, 120),
    hero_name: clean(b.hero, 120),
    category: CATEGORIES.has(String(b.category)) ? String(b.category) : '',
    story: clean(b.story, 4000),
    /* Optional, on trust: no ID, no badge, no check (GD, 2026-11-29). */
    work_place: clean(b.work_place, 300) || null,
  };
  if (!row.from_name || !row.hero_name || !row.category || !row.story) return NextResponse.json({ error: 'missing' }, { status: 400 });
  const { error } = await supabaseAdmin.from('hero_recognitions').insert(row);
  if (error) return NextResponse.json({ error: 'not_saved' }, { status: 503 });
  return NextResponse.json({ ok: true });
}
