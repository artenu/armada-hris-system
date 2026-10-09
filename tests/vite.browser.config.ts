import { mergeConfig } from "vite";
import cpanelConfig from "../vite.cpanel.config.ts";

// The local smoke test keeps API requests on the frontend origin. This does
// not change production routing or the backend CORS configuration.
export default mergeConfig(cpanelConfig, {
  server: { proxy: { "/api": process.env.ASS_TEST_API_ORIGIN || "http://127.0.0.1:3001" } },
});
