declare namespace Express {
  export interface Request {
    requestId: string;
    tenantId?: string;
    tenant?: any;
    user?: {
      id: string;
      role: string;
      tenantId?: string;
    };
  }
}
