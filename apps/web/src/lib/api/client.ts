const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function fetchApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_URL}${endpoint}`;

  const defaultOptions: RequestInit = {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    credentials: 'include',
  };

  const response = await fetch(url, defaultOptions);
  
  // Gestion spécifique du Rate Limiting (Trop de requêtes)
  if (response.status === 429) {
    throw new ApiError(429, 'Trop de tentatives. Veuillez patienter une minute avant de réessayer.');
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errorMessage = data?.message || 'Une erreur est survenue lors de la communication avec le serveur.';
    const message = Array.isArray(errorMessage) ? errorMessage[0] : errorMessage;
    throw new ApiError(response.status, message);
  }

  return data as T;
}
