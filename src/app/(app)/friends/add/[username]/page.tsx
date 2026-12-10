import type { Metadata } from "next";
import { AddFriendView } from "@/features/friends/add-friend-view";

export const metadata: Metadata = { title: "Add friend" };

export default async function AddFriendPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  return <AddFriendView username={decodeURIComponent(username)} />;
}
