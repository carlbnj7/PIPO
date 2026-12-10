import type { Metadata } from "next";
import { FriendsView } from "@/features/friends/friends-view";

export const metadata: Metadata = { title: "Friends" };

export default function FriendsPage() {
  return <FriendsView />;
}
