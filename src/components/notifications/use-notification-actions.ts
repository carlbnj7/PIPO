"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/utils";

export function useMarkNotifications() {
  const qc = useQueryClient();
  const supabase = createClient();
  const done = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const onError = (e: unknown) => toast.error(friendlyError(e));

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: done,
    onError,
  });
  const markUnread = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("notifications").update({ read_at: null }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: done,
    onError,
  });
  const markAllRead = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
      if (error) throw error;
    },
    onSuccess: done,
    onError,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("notifications").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: done,
    onError,
  });
  const clearAll = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("notifications").delete().not("id", "is", null);
      if (error) throw error;
    },
    onSuccess: () => {
      done();
      toast.success("Notifications cleared");
    },
    onError,
  });
  return { markRead, markUnread, markAllRead, remove, clearAll };
}
