export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  /** Cómo puede entrar: con email y contraseña, con Google o con los dos. */
  loginMethods?: ('password' | 'google')[];
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}
