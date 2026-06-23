export interface Source {
  id: string;
  userId: string;
  url: string;
  title: string;
  isActive: boolean;
  lastFetchedAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface CreateSourceRequest {
  url: string;
}

export interface UpdateSourceRequest {
  title?: string;
  isActive?: boolean;
}
