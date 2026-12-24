import type { Metadata, Viewport } from "next";
import { platformName } from "./components/brand";
import "./globals.css";
import { WorkspaceRouter } from "./components/workspace-frame";

export const metadata: Metadata = {
  title: `${platformName} | Learning workspace`,
  description:
    "Courses, attendance, assignments, certificates and career opportunities for students, families, instructors and institutes in one place.",
};

export const viewport: Viewport = { themeColor: "#f4f5f9" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="inavap-home"><WorkspaceRouter cloudChat={Boolean(process.env.AI_GATEWAY_MODEL?.trim())}>{children}</WorkspaceRouter></body>
    </html>
  );
}
