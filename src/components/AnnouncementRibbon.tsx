"use client";

import Link from "next/link";
import { useStorefront } from "@/context/StorefrontContext";
import { applyStoreName } from "@/lib/utils";

export function AnnouncementRibbon() {
  const { banners, settings } = useStorefront();

  if (!settings.ribbonEnabled || banners.length === 0) return null;

  return (
    <aside
      aria-label="Store announcements"
      style={{
        backgroundColor: settings.ribbonBackground,
        color: settings.ribbonTextColor,
      }}
      className="relative z-50 h-9 w-full overflow-hidden border-b border-brand-accent/20 text-[11px] font-medium tracking-[0.14em]"
    >
      {/* Marquee for standard motion */}
      <div className="flex h-full items-center motion-reduce:hidden">
        <div className="animate-atelier-marquee items-center">
          {[0, 1].map((loopIndex) => (
            <div
              key={loopIndex}
              aria-hidden={loopIndex === 1}
              className="flex shrink-0 items-center"
            >
              {banners.map((msg) => (
                <span
                  key={`${loopIndex}-${msg.id}`}
                  className="inline-flex items-center whitespace-nowrap px-7"
                >
                  {msg.link ? (
                    <Link
                      href={msg.link}
                      tabIndex={loopIndex === 1 ? -1 : 0}
                      className="transition-opacity hover:opacity-80"
                    >
                      {applyStoreName(msg.text, settings.storeName)}
                    </Link>
                  ) : (
                    <span>{applyStoreName(msg.text, settings.storeName)}</span>
                  )}
                  <span
                    aria-hidden="true"
                    className="ml-7 inline-block h-1 w-1 rounded-full bg-current opacity-55"
                  />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Static display when reduced motion is enabled (PRD §3.1) */}
      <div className="hidden h-full items-center justify-center px-4 text-center motion-reduce:flex">
        {banners[0].link ? (
          <Link href={banners[0].link} className="truncate">
            {applyStoreName(banners[0].text, settings.storeName)}
          </Link>
        ) : (
          <span className="truncate">
            {applyStoreName(banners[0].text, settings.storeName)}
          </span>
        )}
      </div>
    </aside>
  );
}
