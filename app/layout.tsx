import type { Metadata, Viewport } from "next";
import { platformName } from "./components/brand";
import "./globals.css";
import { WorkspaceRouter } from "./components/workspace-frame";
import { ThemePreview } from "./components/theme-preview";

export const metadata: Metadata = {
  title: `${platformName} | Learning workspace`,
  description:
    "Courses, attendance, assignments, certificates and career opportunities for students, families, instructors and institutes in one place.",
};

export const viewport: Viewport = { themeColor: "#F7F6F3" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="inavap-home"><WorkspaceRouter>{children}</WorkspaceRouter>{process.env.VERCEL_ENV !== "production" && <ThemePreview/>}</body>
    </html>
  );
}
