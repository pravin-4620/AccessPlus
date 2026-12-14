import type { ErrorRequestHandler } from "express";
import type { Failure } from "@accessplus/shared";
export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const handleError: ErrorRequestHandler = (
  error,
  _request,
  response,
  next,
) => {
  if (response.headersSent) return next(error);
  let problem = new ApiError(500, "INTERNAL", "Unexpected server error");
  if (error instanceof ApiError) problem = error;
  else if (error?.type === "entity.parse.failed")
    problem = new ApiError(400, "INVALID_JSON", "Malformed JSON");
  else if (error?.type === "entity.too.large")
    problem = new ApiError(413, "BODY_LIMIT", "Request too large");
  if (problem.status >= 500)
    console.error(
      JSON.stringify({
        requestId: response.get("X-Request-Id"),
        status: problem.status,
        code: problem.code,
      }),
    );
  const { message, code, status } = problem;
  response.status(status).json({
    success: false,
    message,
    errors: [{ message, code }],
  } satisfies Failure);
};
