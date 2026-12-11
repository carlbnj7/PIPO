import type { Metadata } from "next";
import { HatianView } from "@/features/hatian/hatian-view";

export const metadata: Metadata = { title: "Hatian" };

export default function HatianPage() {
  return <HatianView />;
}
