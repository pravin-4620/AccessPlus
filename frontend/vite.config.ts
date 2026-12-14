import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  plugins: [react(), tailwind()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "motion",
              test: /node_modules\/(framer-motion|motion-dom|motion-utils)\//,
            },
            { name: "contracts", test: /node_modules\/zod\// },
          ],
        },
      },
    },
  },
  server: { port: 5174, strictPort: true },
});
