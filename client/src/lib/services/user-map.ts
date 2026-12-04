import type { User } from "@/types/user";

import { getBackgroundColor, getTextColor } from "@/lib/utils";

interface UserData {
  backgroundColor: string;
  textColor: string;
  username: string;
}

export class UserMap {
  private readonly users: Map<string, UserData>;

  constructor() {
    this.users = new Map();
  }

  private calculateUserData(username: string): UserData {
    return {
      username,
      backgroundColor: getBackgroundColor(username),
      textColor: getTextColor(getBackgroundColor(username)),
    };
  }

  add(id: string, username: string): void {
    this.users.set(id, this.calculateUserData(username));
  }

  addBulk(usersDict: Record<string, string>): void {
    for (const [id, username] of Object.entries(usersDict)) {
      this.add(id, username);
    }
  }

  get(id: string): string | undefined {
    return this.users.get(id)?.username;
  }

  delete(id: string): boolean {
    return this.users.delete(id);
  }

  clear(): void {
    this.users.clear();
  }

  getBackgroundColor(id: string): string {
    return this.users.get(id)?.backgroundColor ?? getBackgroundColor("");
  }

  getTextColor(id: string): string {
    return this.users.get(id)?.textColor ?? getTextColor("");
  }

  getColors(id: string): { backgroundColor: string; color: string } {
    const userData = this.users.get(id);
    return {
      backgroundColor: userData?.backgroundColor ?? getBackgroundColor(""),
      color: userData?.textColor ?? getTextColor(""),
    };
  }

  getAll(): User[] {
    return Array.from(this.users.entries()).map(([id, data]) => ({
      id,
      username: data.username,
    }));
  }
}

export const userMap = new UserMap();
