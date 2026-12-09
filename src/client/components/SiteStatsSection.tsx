import { useEffect, useRef, useState } from 'react';
import { Eye, Heart, Images, Users } from 'lucide-react';
import type { SiteStatsResponse } from '../../shared/types';
import { ensureSiteVisitRecorded, fetchSiteStats } from '../lib/api';

interface SiteStatsSectionProps {
  dark: boolean;
  refreshKey?: number;
}

const EXACT_NUMBER_FORMATTER = new Intl.NumberFormat('en-US');
const COMPACT_NUMBER_FORMATTER = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1
});

function formatStatNumber(value: number): string {
  if (value < 1000) return EXACT_NUMBER_FORMATTER.format(value);
  return COMPACT_NUMBER_FORMATTER.format(value).replace(/K$/, 'k');
}

function useCountUp(target: number | null, active: boolean): number | null {
  const [displayValue, setDisplayValue] = useState<number | null>(target);
  const previousValueRef = useRef<number>(0);

  useEffect(() => {
    if (target === null) {
      setDisplayValue(null);
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    if (!active || reducedMotion || target === 0) {
      previousValueRef.current = target;
      setDisplayValue(target);
      return;
    }

    const from = previousValueRef.current;
    if (from === target) {
      setDisplayValue(target);
      return;
    }

    let rafId = 0;
    const durationMs = 700;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (target - from) * eased);
      setDisplayValue(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        previousValueRef.current = target;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, active]);

  return displayValue;
}

export function SiteStatsSection({ dark, refreshKey = 0 }: SiteStatsSectionProps) {
  const containerRef = useRef<HTMLDListElement>(null);
  const [stats, setStats] = useState<SiteStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    Promise.all([
      fetchSiteStats(controller.signal).catch(() => null),
      ensureSiteVisitRecorded()
    ]).then(([fetched, visitRes]) => {
      if (cancelled) return;
      if (!fetched) {
        setFailed(true);
        setLoading(false);
        return;
      }
      const nextVisitors =
        visitRes && visitRes.totalVisitors > fetched.totalVisitors
          ? visitRes.totalVisitors
          : fetched.totalVisitors;

      setStats({
        ...fetched,
        totalVisitors: nextVisitors
      });
      setFailed(false);
      setLoading(false);
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [refreshKey]);

  const activeGalleries = useCountUp(stats ? stats.activeGalleries : null, visible);
  const totalViews = useCountUp(stats ? stats.totalViews : null, visible);
  const totalFavorites = useCountUp(stats ? stats.totalFavorites : null, visible);
  const totalVisitors = useCountUp(stats ? stats.totalVisitors : null, visible);

  const mutedText = dark ? 'text-[#f4f1ea]/55' : 'text-[#141311]/55';
  const skeletonBar = dark ? 'bg-[#f4f1ea]/12' : 'bg-[#141311]/10';

  const metrics: Array<{
    key: string;
    label: string;
    value: number | null;
    rawValue: number | null;
    icon: typeof Images;
  }> = [
    {
      key: 'galleries',
      label: 'Active galleries',
      value: activeGalleries,
      rawValue: stats?.activeGalleries ?? null,
      icon: Images
    },
    {
      key: 'views',
      label: 'Gallery views',
      value: totalViews,
      rawValue: stats?.totalViews ?? null,
      icon: Eye
    },
    {
      key: 'favorites',
      label: 'Favorites',
      value: totalFavorites,
      rawValue: stats?.totalFavorites ?? null,
      icon: Heart
    },
    {
      key: 'visitors',
      label: 'Visitors',
      value: totalVisitors,
      rawValue: stats?.totalVisitors ?? null,
      icon: Users
    }
  ];

  return (
    <dl
      ref={containerRef}
      id="stats"
      aria-label="Platform statistics"
      className="mt-10 grid grid-cols-2 gap-x-6 gap-y-4 pt-2 sm:mt-12 sm:grid-cols-4"
    >
      {metrics.map((metric) => {
        const Icon = metric.icon;
        const exactLabel =
          !loading && !failed && metric.rawValue !== null && metric.rawValue >= 1000
            ? EXACT_NUMBER_FORMATTER.format(metric.rawValue)
            : undefined;
        return (
          <div key={metric.key} className="group flex flex-col-reverse">
            <dt
              className={`mt-1.5 flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap ${mutedText}`}
            >
              <Icon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 opacity-60 transition-opacity duration-200 group-hover:opacity-95"
              />
              <span>{metric.label}</span>
            </dt>
            <dd
              title={exactLabel}
              aria-label={exactLabel}
              className="uc-font-serif min-h-[1.625rem] text-2xl leading-none font-semibold tracking-tight lining-nums tabular-nums sm:text-[1.625rem]"
            >
              {loading ? (
                <span
                  aria-hidden="true"
                  className={`inline-block h-6 w-12 animate-pulse rounded-md ${skeletonBar}`}
                />
              ) : failed || metric.value === null ? (
                '—'
              ) : (
                formatStatNumber(metric.value)
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
