// sites/k-kut/app/layout.tsx

import "./globals.css";
import "./seasonal.css";
import type { Metadata } from "next";
import SiteVisit from "@/components/SiteVisit";
import HelpLine988 from "@/components/HelpLine988";
import SeasonalTouch from "@/components/SeasonalTouch";
import AskMcBot from "@/components/AskMcBot";

// Share card: without og:image a shared link showed bare. Card made by
// scripts/share-images/render_og_card.py.
export const metadata: Metadata = {
  metadataBase: new URL("https://www.gputnammusic.com"),
  title: "G Putnam Music",
  description: "G Putnam Music: songs to hear, and HUGs to send.",
  openGraph: {
    title: "G Putnam Music",
    description: "G Putnam Music: songs to hear, and HUGs to send.",
    siteName: "G Putnam Music",
    type: "website",
    images: [{ url: "/share/og.png", width: 1200, height: 630, alt: "G Putnam Music: songs to hear, and HUGs to send." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "G Putnam Music",
    description: "G Putnam Music: songs to hear, and HUGs to send.",
    images: ["/share/og.png"],
  },
};

// The holiday calendar is asked for once an hour, so a changed date reaches every page.
export const revalidate = 3600;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // suppressHydrationWarning: SeasonalTouch sets data-season on <html> before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <body>
        <SeasonalTouch />
        {children}
        <HelpLine988 />
        {/* MC-BOT and the mic, on every page, the same corner as k-kut.com. GD, 2026-11-27: "I want voice
            control on all the pages. I want it ever present." It hides itself only where something is
            received, on admin, and on the supervisors' tool (components/AskMcBot.tsx). */}
        <AskMcBot site="gputnammusic.com" />
        <SiteVisit />

        {/* === GLOBAL TELEMETRY: PAGE VIEW === */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
(function(){
  try {
    fetch('/api/public/audio-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'page_view',
        source: 'k-kut',
        url: window.location.pathname,
        ts: Date.now()
      })
    }).catch(function(){});
  } catch(e){}
})();
`,
          }}
        />

        {/* === GLOBAL TELEMETRY: CLICK + CHECKOUT TRACKING === */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
(function(){
  try {

    function sendEvent(type){
      fetch('/api/public/audio-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: type,
          source: 'k-kut',
          url: window.location.pathname,
          ts: Date.now()
        })
      }).catch(function(){});
    }

    document.addEventListener('click', function(e){
      try {
        var el = e.target;

        if (!el) return;

        var text = (el.innerText || '').toLowerCase();
        var href = (el.href || '').toLowerCase();

        // BUY / DONATE BUTTON DETECTION
        if (
          text.includes('buy') ||
          text.includes('donate') ||
          text.includes('support') ||
          href.includes('checkout') ||
          href.includes('stripe')
        ) {
          sendEvent('checkout_click');
        }

      } catch(err){}
    }, true);

  } catch(e){}
})();
`,
          }}
        />
      </body>
    </html>
  );
}