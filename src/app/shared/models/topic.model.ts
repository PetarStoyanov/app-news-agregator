export interface Topic {
  id: string;
  userId: string;
  keyword: string;
}

export interface CreateTopicRequest {
  keyword: string;
}
