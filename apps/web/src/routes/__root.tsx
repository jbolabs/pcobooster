import figtreeLatinUrl from "@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2?url";

import "@fontsource-variable/geist-mono/wght.css";
import "@fontsource-variable/figtree/wght.css";
// Chord chart fonts; browsers fetch them only for a chart editor that lacks the system font.
import "@fontsource-variable/noto-sans/wght.css";
import "@fontsource/arimo/400.css";
import "@fontsource/tinos/400.css";
import type { QueryClient } from "@tanstack/react-query";
import {
  HeadContent,
  Outlet,
  ScriptOnce,
  Scripts,
  createRootRouteWithContext,
} from "@tanstack/react-router";
import type { ReactNode } from "react";

import { BackClosesLayer } from "@/components/back-closes-layer";
import { AppCrash } from "@/components/page-crash";
import { ProductNotFound } from "@/components/product-not-found";
import { Providers } from "@/components/providers";
import { productHeadMeta } from "@/lib/document-head";
import { themeInitScript } from "@/lib/theme";
import { getSidebarDefaultOpen } from "@/server/sidebar.functions";

import "@/styles/globals.css";

const DESCRIPTION =
  "Church-agnostic Planning Center scheduling tools for worship admins.";

const RootDocument = ({ children }: { children: ReactNode }) => (
  <html
    lang="en"
    // Browser caches read this before any saved data (`lib/presentation-cache.ts`).
    data-presentation-scope={import.meta.env.VITE_PRESENTATION_SCOPE}
    // The theme script sets the class and color scheme before hydration.
    suppressHydrationWarning
  >
    <head>
      <ScriptOnce>{themeInitScript}</ScriptOnce>
      <HeadContent />
    </head>
    <body className="antialiased">
      {children}
      <Scripts />
    </body>
  </html>
);

const RootComponent = () => (
  <Providers>
    <BackClosesLayer />
    <Outlet />
  </Providers>
);

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    // Read on the server so the sidebar's first paint matches the visitor's last choice.
    loader: async () => ({ sidebarDefaultOpen: await getSidebarDefaultOpen() }),
    head: () => ({
      meta: [
        ...productHeadMeta(),
        { title: "PCOBooster" },
        { name: "description", content: DESCRIPTION },
        { name: "application-name", content: "PCOBooster" },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-title", content: "PCOBooster" },
        { name: "apple-mobile-web-app-status-bar-style", content: "default" },
        { property: "og:title", content: "PCOBooster" },
        { property: "og:description", content: DESCRIPTION },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        { name: "twitter:title", content: "PCOBooster" },
        { name: "twitter:description", content: DESCRIPTION },
      ],
      links: [
        {
          rel: "preload",
          href: figtreeLatinUrl,
          as: "font",
          type: "font/woff2",
          crossOrigin: "anonymous",
        },
        { rel: "manifest", href: "/manifest.webmanifest" },
        {
          rel: "icon",
          href: import.meta.env.VITE_FAVICON,
          type: "image/svg+xml",
          sizes: "any",
        },
        {
          rel: "apple-touch-icon",
          href: "/apple-icon.png",
          type: "image/png",
          sizes: "180x180",
        },
      ],
    }),
    shellComponent: RootDocument,
    component: RootComponent,
    notFoundComponent: ProductNotFound,
    errorComponent: AppCrash,
  }
);
