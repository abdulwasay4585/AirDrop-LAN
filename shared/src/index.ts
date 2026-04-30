export interface UserDTO {
  id: string;
  email: string;
  plan: 'FREE' | 'PREMIUM';
}

export interface AuthResponse {
  user: UserDTO;
  accessToken: string;
}

export interface RefreshRequest {
  // Can be left empty or extended if body parameters are sent during token refresh.
  // We use HTTP-only cookies for the refresh token itself.
}

export const MAX_CONCURRENT_TRANSFERS = 3;
