import type { Metadata } from 'next';

/*
 * Each page its own link-preview card (k-kut LLBP-049: "A link is judged by its preview, by the sender
 * first. Two pages that sell different things must not render the same card").
 *
 * Next does not merge openGraph or twitter from app/layout.tsx into a page that sets its own, so a page
 * that sets only a title still shows the layout's "G Putnam Music" card. This hands a page the whole
 * card: its own title and words, and the shared picture until the page has one of its own.
 * Held by scripts/audit-two-links-never-show-the-same-card.mjs.
 */
const SHARED_IMAGE = { url: '/share/og.png', width: 1200, height: 630, alt: 'G Putnam Music' };

export function shareCard(title: string, description: string, path: string): Pick<Metadata, 'openGraph' | 'twitter'> {
  return {
    openGraph: {
      title,
      description,
      url: path,
      siteName: 'G Putnam Music',
      type: 'website',
      images: [SHARED_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [SHARED_IMAGE.url],
    },
  };
}
