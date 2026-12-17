export interface Todo {
  id: string;
  user_id: string;
  title: string;
  completed: number;
  image_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuthUser {
  _id?: string;
  sub?: string;
  id?: string;
  email?: string;
  fullname?: string;
  name?: string;
  avatar?: string;
  picture?: string;
  profile?: string;
  wallet_address?: string;
  /** Their KOOMPI ID account's id, when they have signed in with one (_id is the app's key for them: lib/users.ts). */
  koompi_id?: string;
  /** Their Telegram user id, when Telegram or KOOMPI ID says which account is theirs. */
  telegram_id?: string;
  [key: string]: unknown;
}
