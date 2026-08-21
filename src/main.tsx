import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import "./index.css";
import App from "./App.tsx";
import { Web3Provider } from "./providers/web3.tsx";
import { LanguageProvider } from "./lib/i18n.tsx";

// Router basename: "/" for the primary preview (vite base "./"), and
// "/<repo>/" when built for GitHub Pages (workflow passes --base=/<repo>/).
const base = import.meta.env.BASE_URL;
const basename = base.startsWith("/") ? base : "/";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LanguageProvider>
      <Web3Provider>
        <BrowserRouter basename={basename}>
          <App />
        </BrowserRouter>
      </Web3Provider>
    </LanguageProvider>
  </StrictMode>
);
