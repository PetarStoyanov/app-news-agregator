export interface User {
  id: string;
  email: string;
  hideUnmatched: boolean;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface MeResponse {
  user: User;
}
