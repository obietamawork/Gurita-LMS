import { describe, it, expect } from "vitest";
import { ApiRequestError } from "./api";

describe("ApiRequestError", () => {
  it("exposes status code, error code, and message", () => {
    const err = new ApiRequestError("Invalid data", 422, "VALIDATION_ERROR", {
      email: ["Email is required"],
    });

    expect(err.message).toBe("Invalid data");
    expect(err.statusCode).toBe(422);
    expect(err.errorCode).toBe("VALIDATION_ERROR");
    expect(err.errors).toEqual({ email: ["Email is required"] });
  });

  it("isValidationError is true only for 422", () => {
    expect(new ApiRequestError("x", 422).isValidationError()).toBe(true);
    expect(new ApiRequestError("x", 401).isValidationError()).toBe(false);
  });

  it("isAuthError is true only for 401", () => {
    expect(new ApiRequestError("x", 401).isAuthError()).toBe(true);
    expect(new ApiRequestError("x", 403).isAuthError()).toBe(false);
  });

  it("isRateLimited is true only for 429", () => {
    expect(new ApiRequestError("x", 429).isRateLimited()).toBe(true);
    expect(new ApiRequestError("x", 500).isRateLimited()).toBe(false);
  });

  it("getFirstError returns the first field error when present", () => {
    const err = new ApiRequestError("Validation failed", 422, "VALIDATION_ERROR", {
      password: ["Password too short", "Password must contain a number"],
    });

    expect(err.getFirstError()).toBe("Password too short");
  });

  it("getFirstError falls back to the top-level message with no field errors", () => {
    const err = new ApiRequestError("Something went wrong", 500);
    expect(err.getFirstError()).toBe("Something went wrong");
  });
});
