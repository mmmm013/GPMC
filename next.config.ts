import type { NextConfig } from "next";
import { withBotId } from "botid/next/config";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  /* GD, 2026-10-14: "Downloads ONLY from Gputnammusic.com." A full-song download is bought and handed
     over at gputnammusic.com/api/song-download; the payment and the file are kept by the same system
     that sells every song (k-kut.com), passed through here so the address is gputnammusic.com's own. */
  /* GD, 2026-11-29 ("yes to all"): /mip and /supe are retired; supervisors go to /sync, the music
     supervisor tool. Permanent. /mip's download button and passcode went with it. */
  async redirects() {
    return [
      { source: "/mip", destination: "/sync", permanent: true },
      { source: "/mip/:path*", destination: "/sync", permanent: true },
      { source: "/supe", destination: "/sync", permanent: true },
      { source: "/supe/:path*", destination: "/sync", permanent: true },
      /* GD, 2026-11-30: "Take it down." kUpId is retired and its payment links are off; old links land home. */
      { source: "/kupid", destination: "/", permanent: true },
      { source: "/kupid/:path*", destination: "/", permanent: true },
      /* GD, 2026-12-17: the duo page is retired ("we stopped that about a month ago. Erase that part of it."). The name
         now belongs only to the party game; old links land home. */
      { source: "/song-and-chance", destination: "/", permanent: true },
      { source: "/song-and-chance/:path*", destination: "/", permanent: true },
      /* GD, 2026-12-12: "Can we fix this? Gosh, it's got to be perfect." The Christmas page lives on k-kut.com; a
         gputnammusic.com/christmas link (Facebook) landed on a 404. Temporary, so it can end with the season. */
      { source: "/christmas", destination: "https://www.k-kut.com/christmas", permanent: false },
      { source: "/christmas/:path*", destination: "https://www.k-kut.com/christmas/:path*", permanent: false },
    ];
  },
  async rewrites() {
    return [
      { source: "/api/song-download", destination: "https://www.k-kut.com/api/song-download" },
      { source: "/api/song-download/:path*", destination: "https://www.k-kut.com/api/song-download/:path*" },
    ];
  },

};
/* Vercel BotID: an invisible people-only check on votes and prize entries (GD, 2026-10-22: "ensure humans"). */
export default withBotId(nextConfig);
