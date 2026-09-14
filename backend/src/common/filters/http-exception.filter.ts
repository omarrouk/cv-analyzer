import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const error = this.messageFor(exception, status);

    response.status(status).json({
      error,
      statusCode: status,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }

  private messageFor(exception: unknown, status: number): string {
    if (!(exception instanceof HttpException)) return 'Internal server error';

    const payload = exception.getResponse();
    if (typeof payload === 'string') return payload;
    if (typeof payload === 'object' && payload && 'message' in payload) {
      const message = (payload as { message?: unknown }).message;
      return Array.isArray(message) ? message.join(', ') : String(message);
    }

    return status === HttpStatus.INTERNAL_SERVER_ERROR ? 'Internal server error' : exception.message;
  }
}
