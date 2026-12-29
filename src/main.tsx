import { Component, lazy, Suspense, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Route, Routes, useLocation } from "react-router-dom";
import "bootstrap/dist/css/bootstrap.min.css";
import "@fontsource/noto-sans-tamil/tamil-400.css";
import "@fontsource/noto-sans-tamil/tamil-600.css";
import "./styles.css";
import { Frame, MarketProvider, useMarket } from "./ui";
import { Market, Guide } from "./Market";
import { CropPage, Checkout, Missing, Receipt } from "./Crop";
import {
  ActivityPage,
  CartPage,
  FarmerDashboard,
  ReportPage,
  SellPage,
} from "./Account";

const AuthPage = lazy(() => import("./Auth"));
class BrowserFallback extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="compact-panel">
        <h1>Uzhavar Link</h1>
        <p>The market could not open. Enable browser storage and reload.</p>
        <p lang="ta">
          சந்தையைத் திறக்க முடியவில்லை. உலாவிச் சேமிப்பை அனுமதித்து மீண்டும்
          ஏற்றவும்.
        </p>
        <button
          className="btn btn-green"
          onClick={() => window.location.reload()}
        >
          Reload / மீண்டும் ஏற்றுக
        </button>
      </main>
    );
  }
}
function Application() {
  const { t } = useMarket(),
    { pathname } = useLocation();
  return (
    <Frame>
      <Suspense
        fallback={
          <div className="page-width inner-page" role="status">
            {t("Opening account…", "கணக்கு திறக்கப்படுகிறது…")}
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<Market home />} />
          <Route path="/market" element={<Market />} />
          <Route path="/guide" element={<Guide />} />
          <Route path="/crop/:id" element={<CropPage key={pathname} />} />
          <Route
            path="/login"
            element={<AuthPage key="login" signup={false} />}
          />
          <Route path="/signup" element={<AuthPage key="signup" signup />} />
          <Route path="/checkout/:id" element={<Checkout key={pathname} />} />
          <Route path="/order/:id" element={<Receipt />} />
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/farmer" element={<FarmerDashboard />} />
          <Route path="/sell" element={<SellPage key={pathname} />} />
          <Route path="/sell/:id" element={<SellPage key={pathname} />} />
          <Route path="/report/:id" element={<ReportPage key={pathname} />} />
          <Route path="*" element={<Missing />} />
        </Routes>
      </Suspense>
    </Frame>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserFallback>
    <HashRouter>
      <MarketProvider>
        <Application />
      </MarketProvider>
    </HashRouter>
  </BrowserFallback>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js").catch((error) => {
    console.warn("Could not register the Uzhavar Link service worker.", error);
  });
}
