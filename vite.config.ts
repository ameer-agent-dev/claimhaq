import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

function localApiDemoFallbackPlugin(): Plugin {
  const handler = (
    req: { url?: string; method?: string },
    res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b: string) => void },
    next: () => void
  ) => {
    if (req.url?.startsWith("/api/") && req.method === "POST") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ mode: "DEMO_FALLBACK", reason: "LOCAL_PREVIEW" }));
      return;
    }
    next();
  };
  return {
    name: "local-api-demo-fallback",
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

export default defineConfig({
  plugins: [
    localApiDemoFallbackPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "ClaimHaq — Motor Insurance & Takaful Claim Auditor",
        short_name: "ClaimHaq",
        description:
          "Independent policyholder-side Pakistani motor insurance & Takaful claim-audit agent.",
        theme_color: "#0F172A",
        background_color: "#F8FAFC",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        runtimeCaching: [
          {
            urlPattern: /\/api\/.*/i,
            handler: "NetworkOnly",
          },
        ],
      },
    }),
  ],
});
