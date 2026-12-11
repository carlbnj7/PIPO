import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Turns a Supabase/Postgres error into a message a person can act on. */
export function friendlyError(error: unknown): string {
  const message =
    typeof error === "string"
      ? error
      : error && typeof error === "object" && "message" in error
        ? String((error as { message: unknown }).message)
        : "Something went wrong. Please try again.";

  if (message.includes("savings_goals_current_amount_check")) {
    return "You can't withdraw more than what's saved in this goal.";
  }
  if (message.includes("profiles_username_key")) {
    return "That username is already taken. Try another one.";
  }
  if (message.includes("profiles_username_format")) {
    return "Usernames use 3–20 lowercase letters, numbers, dots or underscores.";
  }
  if (message.includes("challenge_progress_challenge_id_period_index_key")) {
    return "You've already checked in for this period.";
  }
  if (message.includes("budgets_user_id_month_key")) {
    return "A budget for this month already exists.";
  }
  if (message.includes("budget_categories_budget_id_category_key")) {
    return "This category already has a limit for this month.";
  }
  if (message.includes("profiles_avatar_url_own")) {
    return "Profile photos must be uploaded in PIPO. Try uploading it again.";
  }
  if (/Password should|weak password|weak_password/i.test(message)) {
    return "Use at least 8 characters with a letter and a number.";
  }
  if (/reauthenticat/i.test(message)) {
    return "For your safety, enter your current password again.";
  }
  if (message.includes("Failed to fetch") || message.includes("NetworkError")) {
    return "Can't reach the server. Check your connection and try again.";
  }
  if (message.includes("JWT") || message.includes("not authenticated")) {
    return "Your session expired. Please sign in again.";
  }
  return message;
}

export function initials(name: string | null | undefined): string {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "U";
}

export function downloadFile(filename: string, content: string, mime = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
