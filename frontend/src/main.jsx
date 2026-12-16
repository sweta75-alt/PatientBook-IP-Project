import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, useNavigate } from "react-router-dom";
import { ClerkProvider } from "@clerk/react";
import App from "./App.jsx";
import "./index.css";

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

// Lets Clerk move between pages without a full reload
function Root() {
  const navigate = useNavigate();

  return (
    <ClerkProvider
      publishableKey={publishableKey}
      afterSignOutUrl="/login"
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
    >
      <App />
    </ClerkProvider>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {publishableKey ? (
      <BrowserRouter>
        <Root />
      </BrowserRouter>
    ) : (
      <p style={{ padding: 24, fontFamily: "sans-serif" }}>
        Missing <code>VITE_CLERK_PUBLISHABLE_KEY</code>. Add it to{" "}
        <code>frontend/.env</code> and restart <code>npm run dev</code>.
      </p>
    )}
  </StrictMode>
);
