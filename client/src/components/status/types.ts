export interface ServiceStatus {
  color: string;
  description: string;
  label: string;
}

export interface ServerStatusResponse {
  status: "online" | "offline";
  uptime: number;
  users: number;
}
