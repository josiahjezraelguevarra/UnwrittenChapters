import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Film, Volume2, VolumeX } from 'lucide-react';

interface DemoVideoSectionProps {
  dark: boolean;
  onNavigate: (path: string) => void;
}

export function DemoVideoSection({ dark, onNavigate }: DemoVideoSectionProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLElement>(null);
  const userPausedRef = useRef(false);
  const programmaticPauseRef = useRef(false);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    const video = videoRef.current;
    if (!el || !video) return;

    const reducedMotion = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );
    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible && !userPausedRef.current) {
          void video.play().catch(() => {
            // Autoplay blocked by browser policy; user can start via native controls
          });
        } else if (!visible && !video.paused) {
          programmaticPauseRef.current = true;
          video.pause();
        }
      },
      { threshold: 0.35 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    if (!nextMuted && video.paused) {
      userPausedRef.current = false;
      void video.play().catch(() => {
        // Ignore play errors
      });
    }
  };

  const borderRule = dark ? 'border-[#f4f1ea]/12' : 'border-[#141311]/12';
  const mutedText = dark ? 'text-[#f4f1ea]/55' : 'text-[#141311]/55';
  const bodyText = dark ? 'text-[#f4f1ea]/75' : 'text-[#141311]/72';

  return (
    <section
      ref={containerRef}
      id="demo"
      aria-label="Product walkthrough video"
      className={`border-t py-12 sm:py-16 ${borderRule}`}
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={`inline-flex items-center gap-1.5 text-sm font-medium ${mutedText}`}>
            <Film className="h-3.5 w-3.5" />
            <span>30-second walkthrough</span>
          </p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
            Paste. Customize. View.
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <p className={`text-sm ${bodyText}`}>
            See how a public Google Drive folder becomes a client-ready gallery.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/g/h5z7z6ap')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition ${
              dark
                ? 'border-[#f4f1ea]/22 text-[#f4f1ea] hover:bg-[#f4f1ea]/10'
                : 'border-[#141311]/18 text-[#141311] hover:bg-[#141311]/5'
            }`}
          >
            <span>Live sample</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        className={`relative aspect-video overflow-hidden rounded-2xl border bg-[#12110f] shadow-xl ${
          dark ? 'border-[#f4f1ea]/15' : 'border-[#141311]/14'
        }`}
      >
        <video
          ref={videoRef}
          src="/demo/unwrittenchapters-demo.mp4"
          poster="/demo/unwrittenchapters-demo-poster.jpg"
          controls
          playsInline
          loop
          muted={muted}
          preload="metadata"
          aria-label="UnwrittenChapters 30-second product walkthrough"
          onPause={() => {
            if (programmaticPauseRef.current) {
              programmaticPauseRef.current = false;
              return;
            }
            userPausedRef.current = true;
          }}
          onPlay={() => {
            userPausedRef.current = false;
          }}
          onVolumeChange={(e) => {
            setMuted(e.currentTarget.muted);
          }}
          className="h-full w-full object-cover"
        />

        <button
          type="button"
          onClick={toggleSound}
          aria-label={muted ? 'Unmute music' : 'Mute music'}
          className="absolute top-3.5 right-3.5 z-10 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/25 bg-black/60 px-3.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/80"
        >
          {muted ? (
            <>
              <VolumeX className="h-3.5 w-3.5" />
              <span>Unmute music</span>
            </>
          ) : (
            <>
              <Volume2 className="h-3.5 w-3.5" />
              <span>Mute</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
