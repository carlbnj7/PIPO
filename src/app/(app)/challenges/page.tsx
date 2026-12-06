import type { Metadata } from "next";
import { ChallengesView } from "@/features/challenges/challenges-view";

export const metadata: Metadata = { title: "Savings Challenges" };

export default function ChallengesPage() {
  return <ChallengesView />;
}
