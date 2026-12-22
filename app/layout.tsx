import type { Metadata, Viewport } from "next";
import { platformName } from "./components/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: `${platformName} | Learning workspace`,
  description:
    "Courses, attendance, assignments, certificates and career opportunities for students, families, instructors and institutes in one place.",
};

export const viewport: Viewport = { themeColor: "#080e1c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="inavap-home">{children}</body>
    </html>
  );
}
