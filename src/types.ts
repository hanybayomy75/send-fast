export interface Profile {
  username: string;
  avatar_url: string | null;
  status: 'online' | 'offline';
  last_seen: string;
  phone?: string;
  is_approved?: boolean;
  email?: string;
  custom_status?: string | null;
  is_typing?: boolean;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string; // 'global' or username of recipient
  text: string;
  file_url: string | null;
  file_name: string | null;
  file_type: string | null;
  voice_url: string | null;
  created_at: string;
  is_read?: boolean;
  is_delivered?: boolean;
  status?: 'sent' | 'delivered' | 'read';
  reactions?: Record<string, string[]> | null;
}

export interface UserAccount {
  username: string;
  avatar_url: string | null;
}

export interface Group {
  id: string;
  name: string;
  creator_id: string;
  members: string; // comma-separated usernames
  created_at: string;
}
