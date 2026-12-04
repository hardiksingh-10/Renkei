import type { Metadata } from "next";

import { INVITED_DESCRIPTION } from "@/lib/constants";

export const metadata: Metadata = {
  description: INVITED_DESCRIPTION,
};

export default function RootLayout({
  children,
}: LayoutProps<"/room/[roomId]">) {
  return <div className="h-screen">{children}</div>;
}
