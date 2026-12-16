import type { StorybookConfig } from "@storybook/react-vite";
import tailwindcss from "@tailwindcss/vite";
import { mergeConfig } from "vite";

// Component catalogue for @flaner/ui-components (#61). Run: npm run storybook
const config: StorybookConfig = {
  // Plus the few app components whose look must match a ui-components one (e.g. planning's static category chip)
  stories: ["../src/**/*.mdx", "../src/**/*.stories.@(ts|tsx)", "../../planning/src/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  framework: { name: "@storybook/react-vite", options: {} },
  core: { disableTelemetry: true },
  viteFinal: (viteConfig) =>
    mergeConfig(viteConfig, {
      plugins: [tailwindcss()],
      // A planning story reaches `@flaner/shared/hooks`, which sets Firebase up on import: placeholders let it start
      // (nothing in the catalogue talks to Firebase)
      define: {
        "import.meta.env.VITE_API_KEY": JSON.stringify("storybook"),
        "import.meta.env.VITE_PROJECT_ID": JSON.stringify("storybook"),
        "import.meta.env.VITE_APP_ID": JSON.stringify("storybook"),
      },
    }),
};

export default config;
