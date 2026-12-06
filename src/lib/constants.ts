import {
  Utensils, Bus, GraduationCap, Zap, ShoppingBag, Clapperboard, HeartPulse, Sparkles, Users, PiggyBank,
  CircleEllipsis, Briefcase, Wallet, Laptop, Store, Gift, TrendingUp, Banknote, Landmark, Smartphone,
  CreditCard, Plane, Bike, ShieldCheck, Home, Car, Camera, Gamepad2, Heart, Baby, BookOpen, Music,
  Shirt, Dumbbell, Stethoscope, type LucideIcon,
} from "lucide-react";
import type { PaymentMethod } from "./types";

export interface CategoryDef {
  name: string;
  icon: LucideIcon;
  color: string;
}

export const EXPENSE_CATEGORIES: CategoryDef[] = [
  { name: "Food and Dining", icon: Utensils, color: "#F97316" },
  { name: "Transportation", icon: Bus, color: "#3B82F6" },
  { name: "Education", icon: GraduationCap, color: "#8B5CF6" },
  { name: "Bills and Utilities", icon: Zap, color: "#EAB308" },
  { name: "Shopping", icon: ShoppingBag, color: "#EC4899" },
  { name: "Entertainment", icon: Clapperboard, color: "#06B6D4" },
  { name: "Health", icon: HeartPulse, color: "#EF4444" },
  { name: "Personal Care", icon: Sparkles, color: "#A855F7" },
  { name: "Family", icon: Users, color: "#14B8A6" },
  { name: "Savings", icon: PiggyBank, color: "#10B981" },
  { name: "Other", icon: CircleEllipsis, color: "#64748B" },
];

export const INCOME_CATEGORIES: CategoryDef[] = [
  { name: "Salary", icon: Briefcase, color: "#10B981" },
  { name: "Allowance", icon: Wallet, color: "#22C55E" },
  { name: "Freelance", icon: Laptop, color: "#0EA5E9" },
  { name: "Business", icon: Store, color: "#6366F1" },
  { name: "Gifts", icon: Gift, color: "#EC4899" },
  { name: "Investments", icon: TrendingUp, color: "#F59E0B" },
  { name: "Other", icon: CircleEllipsis, color: "#64748B" },
];

const FALLBACK: CategoryDef = { name: "Other", icon: CircleEllipsis, color: "#64748B" };

export function getCategory(name: string, type: "income" | "expense" = "expense"): CategoryDef {
  const list = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return list.find((c) => c.name === name) ?? [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].find((c) => c.name === name) ?? { ...FALLBACK, name };
}

export const PAYMENT_METHODS: { value: PaymentMethod; label: string; icon: LucideIcon }[] = [
  { value: "cash", label: "Cash", icon: Banknote },
  { value: "bank_transfer", label: "Bank Transfer", icon: Landmark },
  { value: "gcash", label: "GCash", icon: Smartphone },
  { value: "maya", label: "Maya", icon: Smartphone },
  { value: "other", label: "Other", icon: CreditCard },
];

export function paymentLabel(value: string) {
  return PAYMENT_METHODS.find((p) => p.value === value)?.label ?? value;
}

export const GOAL_ICONS: Record<string, LucideIcon> = {
  "piggy-bank": PiggyBank,
  smartphone: Smartphone,
  laptop: Laptop,
  "shield-check": ShieldCheck,
  "graduation-cap": GraduationCap,
  plane: Plane,
  bike: Bike,
  home: Home,
  car: Car,
  camera: Camera,
  gamepad: Gamepad2,
  heart: Heart,
  baby: Baby,
  book: BookOpen,
  music: Music,
  shirt: Shirt,
  dumbbell: Dumbbell,
  stethoscope: Stethoscope,
  gift: Gift,
  store: Store,
};

export function goalIcon(name: string): LucideIcon {
  return GOAL_ICONS[name] ?? PiggyBank;
}

export const GOAL_COLORS = ["#10B981", "#0EA5E9", "#6366F1", "#8B5CF6", "#EC4899", "#F43F5E", "#F97316", "#F59E0B", "#14B8A6", "#64748B"];

export const GOAL_TEMPLATES: { name: string; icon: string; color: string; target: number }[] = [
  { name: "New Phone", icon: "smartphone", color: "#0EA5E9", target: 25000 },
  { name: "Laptop", icon: "laptop", color: "#6366F1", target: 50000 },
  { name: "Emergency Fund", icon: "shield-check", color: "#10B981", target: 60000 },
  { name: "Tuition Fee", icon: "graduation-cap", color: "#8B5CF6", target: 40000 },
  { name: "Travel Fund", icon: "plane", color: "#F97316", target: 30000 },
  { name: "New Motorcycle", icon: "bike", color: "#F43F5E", target: 90000 },
  { name: "Personal Savings", icon: "piggy-bank", color: "#EC4899", target: 10000 },
];

export const BILL_TEMPLATES = ["Electricity", "Water", "Internet", "Rent", "Mobile Plan", "Streaming Subscription", "Tuition"];
