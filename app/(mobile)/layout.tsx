import "../(classic)/globals.css";
import type { Viewport } from "next";
import { Toaster } from "react-hot-toast";

// The Android admin app's own shell: no site navbar, footer, chatbot or links.
export const metadata = {
  title: "Towfiq Admin",
  robots: { index: false },
};

export const viewport: Viewport = {
  themeColor: "#020817",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="overscroll-none" style={{ fontFamily: "Roboto, system-ui, sans-serif" }}>
        <Toaster
          position="top-center"
          toastOptions={{ style: { background: "#16233d", color: "#fff", borderRadius: 14, fontSize: 14 } }}
        />
        {children}
      </body>
    </html>
  );
}
