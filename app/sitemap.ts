import { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://www.gputnammusic.com';
  const routes = [
    '',
    '/about',
    '/who',
    '/heroes',
    '/heroes/recognition',
    '/gift',
    '/join',
    '/contact',
    '/artists',
    '/jazz',
    '/ships',
    '/singalongs',
    '/terms',
    '/privacy',
    '/kleigh',
    '/uru',
    '/valentines',
    '/scherer',
    '/games',
    '/games/extraordinary',
    '/riff-runs',
  ];

  return routes.map((route) => ({
    url: `${base}${route}`,
    lastModified: new Date(),
    changeFrequency: 'weekly' as const,
    priority: route === '' ? 1 : 0.8,
  }));
}
