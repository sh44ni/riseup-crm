import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Private project estimate",
  description: "Review your project estimate and selected scope.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function EstimatePortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
