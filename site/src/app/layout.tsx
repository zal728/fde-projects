import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "WorkBot — internal requests, minus the chase",
  description:
    "WorkBot turns internal asks into tracked requests: one place to raise them, one place to see where they stand.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
