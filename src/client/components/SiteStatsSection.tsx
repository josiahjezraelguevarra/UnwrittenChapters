import { useEffect, useRef, useState } from 'react';
import { BarChart3, Eye, Heart, Images, Users } from 'lucide-react';
import type { SiteStatsResponse } from '../../shared/types';
import { ensureSiteVisitRecorded, fetchSiteStats } from '../lib/api';

interface SiteStatsSectionProps {
  dark: boolean;
  refreshKey?: number;
}

const NUMBER_FORMATTER = new Intl.NumberFormat('en-US');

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
  const sectionRef = useRef<HTMLElement>(null);
  const [stats, setStats] = useState<SiteStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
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

  const borderRule = dark ? 'border-[#f4f1ea]/12' : 'border-[#141311]/12';
  const mutedText = dark ? 'text-[#f4f1ea]/55' : 'text-[#141311]/55';
  const bodyText = dark ? 'text-[#f4f1ea]/75' : 'text-[#141311]/72';
  const cardSurface = dark
    ? 'border-[#f4f1ea]/12 bg-[#181714]'
    : 'border-[#141311]/12 bg-white';
  const iconBox = dark
    ? 'border-[#f4f1ea]/15 bg-[#22201c] text-[#f4f1ea]'
    : 'border-[#141311]/12 bg-[#f8f6f2] text-[#141311]';
  const skeletonBar = dark ? 'bg-[#f4f1ea]/12' : 'bg-[#141311]/10';
  const badgeStyle = dark
    ? 'border-[#f4f1ea]/16 bg-[#1b1a17] text-[#f4f1ea]/75'
    : 'border-[#141311]/14 bg-white text-[#141311]/72';

  const metrics: Array<{
    key: string;
    label: string;
    detail: string;
    value: number | null;
    icon: typeof Images;
  }> = [
    {
      key: 'galleries',
      label: 'Active galleries',
      detail: 'Live client albums',
      value: activeGalleries,
      icon: Images
    },
    {
      key: 'views',
      label: 'Gallery views',
      detail: 'Total album opens',
      value: totalViews,
      icon: Eye
    },
    {
      key: 'favorites',
      label: 'Hearted photos',
      detail: 'Client picks saved',
      value: totalFavorites,
      icon: Heart
    },
    {
      key: 'visitors',
      label: 'Website visitors',
      detail: 'Unique browsers',
      value: totalVisitors,
      icon: Users
    }
  ];

  const sinceLabel = stats?.since || 'December 2026';

  return (
    <section
      ref={sectionRef}
      id="stats"
      aria-label="Platform statistics"
      className={`border-t py-10 sm:py-12 ${borderRule}`}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className={`inline-flex items-center gap-1.5 text-sm font-medium ${mutedText}`}>
          <BarChart3 className="h-3.5 w-3.5" />
          <span>Platform activity</span>
        </p>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${badgeStyle}`}
        >
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-emerald-500"
          />
          <span>All metrics started {sinceLabel}</span>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <div
              key={metric.key}
              className={`rounded-2xl border p-4 transition-colors sm:p-5 ${cardSurface}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-medium sm:text-sm ${bodyText}`}>
                  {metric.label}
                </span>
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${iconBox}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>

              <div className="mt-3 min-h-[2.25rem] sm:min-h-[2.5rem]">
                {loading ? (
                  <div
                    aria-hidden="true"
                    className={`h-8 w-20 animate-pulse rounded-lg sm:h-9 ${skeletonBar}`}
                  />
                ) : (
                  <p className="uc-font-serif text-2xl leading-none font-semibold tracking-tight tabular-nums sm:text-3xl">
                    {failed || metric.value === null
                      ? '—'
                      : NUMBER_FORMATTER.format(metric.value)}
                  </p>
                )}
              </div>

              <p className={`mt-2 text-xs ${mutedText}`}>{metric.detail}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
