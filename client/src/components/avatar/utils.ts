import type { User } from "@/types/user";

const WHITESPACE_PATTERN = /\s+/;

export const getInitials = (name: string): string => {
  const [firstName, secondName = ""] = name.trim().split(WHITESPACE_PATTERN);
  const firstInitial = firstName?.[0] ?? "";
  const secondInitial = secondName?.[0] ?? firstName?.[1] ?? "";
  return (firstInitial + secondInitial).toUpperCase();
};

export const getDisplayName = (user: User, currentUserId: string) => {
  return user.id === currentUserId ? `${user.username} (you)` : user.username;
};
