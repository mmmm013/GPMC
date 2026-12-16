"use client";

/**
 * A WAY BACK, ALWAYS. GD, 2026-12-15, on the k-kut.com help page: "When you go into the help page, there's no way to
 * get back." Same component as k-kut.com's components/WayBack.tsx. Opened from a home-screen icon there is no browser
 * Back button, so the page carries its own: back to the page the visitor came from on this site, or home.
 */
export default function WayBack({ label, className }: { label: string; className?: string }) {
  return (
    <a
      href="/"
      className={className}
      onClick={(e) => {
        try {
          const ref = document.referrer ? new URL(document.referrer) : null;
          if (ref && ref.origin === window.location.origin && window.history.length > 1) {
            e.preventDefault();
            window.history.back();
          }
        } catch {
          /* plain link home */
        }
      }}
    >
      {label}
    </a>
  );
}
