import path from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

function parseAllowedHosts(
  rawHosts: string | undefined,
  rawOrigins: string | undefined,
): true | string[] | undefined {
  if (rawHosts) {
    const trimmed = rawHosts.trim().toLowerCase();
    if (trimmed === "true" || trimmed === "all") {
      return true;
    }
    const hosts = rawHosts
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean);
    if (hosts.length > 0) {
      return hosts;
    }
  }

  if (rawOrigins) {
    const hosts = rawOrigins
      .split(",")
      .map((origin) => {
        try {
          return new URL(origin.trim()).hostname;
        } catch {
          return "";
        }
      })
      .filter(Boolean);
    if (hosts.length > 0) {
      return Array.from(new Set(hosts));
    }
  }

  return undefined;
}

export default defineConfig(({ mode }) => {
  const rootDir = path.resolve(__dirname, "..");
  const env = {
    ...loadEnv(mode, rootDir, ""),
    ...loadEnv(mode, process.cwd(), ""),
  };

  const commerceApiTarget =
    env.VITE_API_URL || env.COMMERCE_API_URL || "http://127.0.0.1:8000";
  const genieApiTarget =
    env.VITE_GENIE_API_URL || env.GENIE_API_URL || "http://127.0.0.1:8002";
  const allowedHosts = parseAllowedHosts(
    env.VITE_ALLOWED_HOSTS,
    env.ALLOWED_ORIGINS,
  );

  return {
    envDir: "..",
    plugins: [react()],
    server: {
      port: 5173,
      ...(allowedHosts !== undefined ? { allowedHosts } : {}),
      proxy: {
        "/api/genie": {
          target: genieApiTarget,
          changeOrigin: true,
        },
        "/api": {
          target: commerceApiTarget,
          changeOrigin: true,
        },
      },
    },
    preview: {
      ...(allowedHosts !== undefined ? { allowedHosts } : {}),
    },
  };
});
