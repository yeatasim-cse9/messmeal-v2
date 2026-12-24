export interface PublicUser {
  id: string;
  firebaseUid: string;
  name?: string;
  email?: string;
  phone?: string;
  avatar?: string;
  lastLoginAt?: string | null;
  isSuperAdmin: boolean;
}
