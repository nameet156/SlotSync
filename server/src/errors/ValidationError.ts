import { AppError } from './AppError.js';

export class ValidationError extends AppError {
  public readonly errors?: { path: string; message: string }[];

  constructor(message: string = 'Validation Error', errors?: { path: string; message: string }[]) {
    super(message, 400, 'VALIDATION_ERROR');
    this.errors = errors;
  }
}
