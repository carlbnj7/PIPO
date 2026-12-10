"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase, unwrap } from "./core";
import type { FriendRow, GoalInvite, GoalPerson, Money, PersonSearchResult, SavingsGoal } from "@/lib/types";

/** Name / @username search for the "add friend" dropdown. Needs 2+ characters. */
export function usePeopleSearch(query: string) {
  const q = query.trim().replace(/^@/, "");
  return useQuery({
    queryKey: ["people-search", q.toLowerCase()],
    enabled: q.length >= 2,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
    queryFn: async () => unwrap(await supabase().rpc("search_people", { p_query: q })) as PersonSearchResult[],
  });
}

export function useFriends() {
  return useQuery({
    queryKey: ["friends"],
    queryFn: async () => unwrap(await supabase().rpc("list_friends")) as FriendRow[],
  });
}

/**
 * People in shared goals with how much each saved. Without goalId: every goal you
 * share (goals nobody else is in are left out).
 */
export function useGoalPeople(goalId?: string) {
  return useQuery({
    queryKey: ["goal-people", goalId ?? "all"],
    queryFn: async () => unwrap(await supabase().rpc("get_goal_people", { p_goal_id: goalId ?? null })) as GoalPerson[],
  });
}

export function useGoalInvites() {
  return useQuery({
    queryKey: ["goal-invites"],
    queryFn: async () => unwrap(await supabase().rpc("my_goal_invites")) as GoalInvite[],
  });
}

/** Group goal people by goal id. */
export function peopleByGoal(people: GoalPerson[] | undefined) {
  const map = new Map<string, GoalPerson[]>();
  for (const p of people ?? []) {
    const list = map.get(p.goal_id) ?? [];
    list.push(p);
    map.set(p.goal_id, list);
  }
  return map;
}

/** Your own money in a goal: your share of a shared goal, the whole amount of a goal only you save in. */
export function mySavedIn(goal: Pick<SavingsGoal, "id" | "user_id" | "current_amount">, shared: Map<string, GoalPerson[]>, userId: string): Money {
  const group = shared.get(goal.id);
  if (group && group.some((p) => p.role === "member")) return group.find((p) => p.user_id === userId)?.saved ?? 0;
  return goal.user_id === userId ? goal.current_amount : 0;
}
