import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
 
// In development the browser talks to Vite, and Vite passes every /api request
// on to the backend. The browser therefore never makes a cross-site request,
// so port numbers and CORS stop being a problem.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
});
