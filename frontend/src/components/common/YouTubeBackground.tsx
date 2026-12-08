import React, { useEffect, useRef } from 'react';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<void> | null = null;

// Loads the YouTube IFrame Player API script once per page, however many
// backgrounds mount — later callers just await the same promise.
function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(script);
  });
  return apiLoadPromise;
}

type YouTubeBackgroundProps = {
  videoId: string;
  /** 0-1, how visible the video is. Kept low so it reads as ambient texture, not content. */
  opacity?: number;
  /** YouTube's own supported rates are roughly 0.25/0.5/0.75/1/1.25/1.5/1.75/2. */
  playbackRate?: number;
};

// The real YouTube video, played through YouTube's own official embed player
// (not a downloaded copy) — full-bleed, muted, looping, slowed down, and
// faded back so it sits behind the dashboard like ambient footage rather
// than something demanding attention.
export const YouTubeBackground: React.FC<YouTubeBackgroundProps> = ({
  videoId,
  opacity = 0.1,
  playbackRate = 0.75,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;

    // Best-effort: ask for the source's native 720p explicitly, and re-assert
    // it on every state change — looping via playlist restart tends to drop
    // back to a lower auto-selected quality, which reads as "buffery."
    // Most viewers' embeds ignore manual quality control since YouTube
    // deprecated the API-side override in 2018, so this is a hint, not a
    // guarantee — the oversized iframe (full-bleed sizing below) is what
    // actually biases YouTube's auto quality upward in practice.
    const applyQuality = (player: any) => {
      try {
        player.setPlaybackQuality('hd720');
      } catch {
        // No-op on viewers where manual quality control isn't honored.
      }
    };

    loadYouTubeApi().then(() => {
      if (cancelled || !mountRef.current) return;
      playerRef.current = new window.YT.Player(mountRef.current, {
        videoId,
        playerVars: {
          autoplay: 1,
          mute: 1,
          loop: 1,
          playlist: videoId, // required alongside loop:1 to loop a single video
          controls: 0,
          showinfo: 0,
          modestbranding: 1,
          rel: 0,
          iv_load_policy: 3,
          playsinline: 1,
          disablekb: 1,
          fs: 0,
          vq: 'hd720',
        },
        events: {
          onReady: (e: any) => {
            try {
              const rates: number[] = e.target.getAvailablePlaybackRates?.() || [1];
              const closest = rates.reduce((best, r) =>
                Math.abs(r - playbackRate) < Math.abs(best - playbackRate) ? r : best, 1);
              e.target.setPlaybackRate(closest);
            } catch {
              // Playback-rate control is a nicety; autoplay/loop/mute still work without it.
            }
            applyQuality(e.target);
            e.target.playVideo();
          },
          onStateChange: (e: any) => {
            if (e.data === window.YT.PlayerState.PLAYING) applyQuality(e.target);
          },
        },
      });
    });

    return () => {
      cancelled = true;
      playerRef.current?.destroy?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden"
      style={{ opacity }}
      aria-hidden
    >
      <div
        ref={mountRef}
        className="absolute top-1/2 left-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2"
      />
    </div>
  );
};
