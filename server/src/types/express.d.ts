// Augment the Express Request with the authenticated user id, attached by the
// auth middleware after verifying the Bearer token.
declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export {};
