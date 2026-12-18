import { getViteConfig } from "astro/config";
import { defineConfig } from "vitest/config";

export default defineConfig(
    getViteConfig({
        test: {
            include: ["src/**/*.test.ts", "plugins/**/*.test.ts"],
        },
    })
);
