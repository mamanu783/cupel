import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ReportPage } from "../features/report/ReportPage.js";
import { VerifyEntry } from "../features/verify/VerifyEntry.js";
import { VerifyPage } from "../features/verify/VerifyPage.js";
import { Layout } from "./Layout.js";
import { NotFound } from "./NotFound.js";

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<ReportPage />} />
          <Route path="/verify" element={<VerifyEntry />} />
          <Route path="/verify/:owner/:repo" element={<VerifyPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
