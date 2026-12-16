import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Work",
  description: "Private employee tasks.",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

export default function WorkLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
