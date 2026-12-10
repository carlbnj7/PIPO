/** Row types mirroring supabase/migrations. Numeric columns arrive as numbers or strings. */
export type Money = number | string;

export type TransactionType = "income" | "expense";
export type PaymentMethod = "cash" | "bank_transfer" | "gcash" | "maya" | "other";

export interface Profile {
  id: string;
  full_name: string;
  username: string;
  discoverable: boolean;
  avatar_url: string | null;
  monthly_income: Money | null;
  onboarded: boolean;
  created_at: string;
  updated_at: string;
}

export type ThemePref = "light" | "dark" | "system";
export type DateFormatPref = "MMM d, yyyy" | "dd/MM/yyyy" | "MM/dd/yyyy" | "yyyy-MM-dd";

export interface UserPreferences {
  user_id: string;
  currency: string;
  theme: ThemePref;
  date_format: DateFormatPref;
  hide_amounts: boolean;
  daily_limit_enabled: boolean;
  notify_budget: boolean;
  notify_bills: boolean;
  notify_goals: boolean;
  notify_challenges: boolean;
  notify_summary: boolean;
  bill_reminder_days: number;
}

export interface Transaction {
  id: string;
  user_id: string;
  title: string;
  amount: Money;
  type: TransactionType;
  category: string;
  date: string;
  payment_method: PaymentMethod;
  notes: string | null;
  bill_id: string | null;
  income_schedule_id: string | null;
  created_at: string;
  updated_at: string;
}

export type GoalStatus = "active" | "completed" | "archived";

export interface SavingsGoal {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  target_amount: Money;
  current_amount: Money;
  target_date: string | null;
  icon: string;
  color: string;
  status: GoalStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavingsContribution {
  id: string;
  user_id: string;
  goal_id: string;
  kind: "deposit" | "withdrawal";
  amount: Money;
  date: string;
  note: string | null;
  from_balance: boolean;
  challenge_progress_id: string | null;
  created_at: string;
}

export interface Budget {
  id: string;
  user_id: string;
  month: string;
  total_amount: Money;
  created_at: string;
  updated_at: string;
}

export interface BudgetCategory {
  id: string;
  user_id: string;
  budget_id: string;
  category: string;
  amount_limit: Money;
}

export type Recurrence = "once" | "weekly" | "monthly" | "yearly" | "custom";

export interface Bill {
  id: string;
  user_id: string;
  name: string;
  amount: Money;
  category: string;
  due_date: string;
  recurrence: Recurrence;
  interval_days: number | null;
  /** every N weeks / months / years */
  interval_count: number;
  /** the date the schedule counts from */
  anchor_date: string;
  /** installments: how many payments in all (null = never ends) */
  payments_total: number | null;
  /** how many payments have been marked paid */
  payments_made: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BillPayment {
  id: string;
  user_id: string;
  bill_id: string;
  amount: Money;
  due_date: string;
  paid_on: string;
  transaction_id: string | null;
  created_at: string;
}

export type IncomeFrequency = "once" | "daily" | "weekly" | "monthly";

export interface IncomeSchedule {
  id: string;
  user_id: string;
  name: string;
  amount: Money;
  category: string;
  frequency: IncomeFrequency;
  next_date: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type ChallengeKind = "30_day" | "52_week" | "no_spend" | "custom";
export type ChallengeStatus = "active" | "paused" | "completed" | "abandoned";

export interface SavingsChallenge {
  id: string;
  user_id: string;
  kind: ChallengeKind;
  title: string;
  description: string | null;
  cadence: "daily" | "weekly";
  total_periods: number;
  base_amount: Money;
  amount_mode: "fixed" | "incremental";
  start_date: string;
  status: ChallengeStatus;
  goal_id: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChallengeProgress {
  id: string;
  user_id: string;
  challenge_id: string;
  period_index: number;
  date: string;
  amount: Money;
  created_at: string;
}

export type NotificationType =
  | "budget_warning"
  | "budget_exceeded"
  | "bill_due"
  | "bill_paid_off"
  | "goal_milestone"
  | "goal_completed"
  | "challenge_completed"
  | "challenge_milestone"
  | "monthly_summary"
  | "system"
  | "friend_request"
  | "friend_accepted"
  | "goal_invite"
  | "goal_activity";

export interface AppNotification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface FinancialSummary {
  balance: Money;
  balance_prev: Money;
  income_month: Money;
  income_prev_month: Money;
  expense_month: Money;
  expense_prev_month: Money;
  savings_total: Money;
  savings_prev: Money;
  saved_month: Money;
}

export interface CashflowPoint {
  bucket: string;
  income: Money;
  expense: Money;
}

export interface CategoryTotal {
  category: string;
  total: Money;
  tx_count: number;
}

export interface SavingsFlowPoint {
  bucket: string;
  deposits: Money;
  withdrawals: Money;
  cumulative: Money;
}

// ---------------------------------------------------------------------------
// Friends & shared goals (other people: only name, @username and photo)
// ---------------------------------------------------------------------------
export interface PersonBasics {
  full_name: string;
  username: string;
  avatar_url: string | null;
}

export type Relation = "none" | "requested" | "incoming" | "friend";

export interface PersonSearchResult extends PersonBasics {
  id: string;
  relation: Relation;
  friendship_id: string | null;
}

export interface FriendRow extends PersonBasics {
  friendship_id: string;
  user_id: string;
  status: "friend" | "incoming" | "outgoing";
  created_at: string;
}

export interface GoalPerson extends PersonBasics {
  goal_id: string;
  user_id: string;
  role: "owner" | "member" | "invited";
  saved: Money;
  joined_at: string;
}

export interface GoalInvite {
  goal_id: string;
  name: string;
  icon: string;
  color: string;
  target_amount: Money;
  current_amount: Money;
  target_date: string | null;
  owner_name: string;
  owner_username: string;
  owner_avatar: string | null;
  invited_at: string;
}
