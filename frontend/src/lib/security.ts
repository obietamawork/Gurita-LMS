/**
 * Security Utilities for Gurita LMS
 * Provides client-side security functions
 */

// XSS Prevention - Sanitize user input
export function sanitizeHtml(input: string): string {
  const map: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#x27;",
    "/": "&#x2F;",
    "`": "&#x60;",
    "=": "&#x3D;",
  };

  return input.replace(/[&<>"'`=/]/g, (s) => map[s]);
}

// Sanitize input but allow basic formatting
export function sanitizeText(input: string): string {
  // Remove null bytes
  let sanitized = input.replace(/\0/g, "");

  // Remove dangerous tags but keep content
  sanitized = sanitized.replace(
    /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
    "",
  );
  sanitized = sanitized.replace(
    /<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi,
    "",
  );
  sanitized = sanitized.replace(
    /<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi,
    "",
  );
  sanitized = sanitized.replace(/<embed\b[^<]*>/gi, "");

  // Remove event handlers
  sanitized = sanitized.replace(/\s*on\w+\s*=\s*["'][^"']*["']/gi, "");
  sanitized = sanitized.replace(/\s*on\w+\s*=\s*[^\s>]*/gi, "");

  // Remove javascript: urls
  sanitized = sanitized.replace(/javascript:/gi, "");

  return sanitized;
}

// Validate email format
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

// Password strength checker
export interface PasswordStrength {
  score: number; // 0-5
  label: "very_weak" | "weak" | "fair" | "good" | "strong" | "very_strong";
  suggestions: string[];
  isValid: boolean;
}

export function checkPasswordStrength(password: string): PasswordStrength {
  let score = 0;
  const suggestions: string[] = [];

  // Length check
  if (password.length >= 8) score++;
  else suggestions.push("Gunakan minimal 8 karakter");

  if (password.length >= 12) score++;
  if (password.length >= 16) score++;

  // Uppercase check
  if (/[A-Z]/.test(password)) score++;
  else suggestions.push("Tambahkan huruf kapital");

  // Lowercase check
  if (/[a-z]/.test(password)) score++;
  else suggestions.push("Tambahkan huruf kecil");

  // Number check
  if (/[0-9]/.test(password)) score++;
  else suggestions.push("Tambahkan angka");

  // Special character check
  if (/[^\p{L}\p{N}\s]/u.test(password)) score++;
  else suggestions.push("Tambahkan karakter spesial (!@#$%^&*)");

  // Check for common patterns
  const commonPatterns = [
    "password",
    "123456",
    "qwerty",
    "admin",
    "letmein",
    "welcome",
    "abc123",
    "monkey",
    "dragon",
    "master",
    "login",
    "test",
  ];

  const lowerPassword = password.toLowerCase();
  if (commonPatterns.some((p) => lowerPassword.includes(p))) {
    score = Math.max(0, score - 2);
    suggestions.push('Hindari password umum seperti "password" atau "123456"');
  }

  // Check for sequential characters
  if (/(.)\1{2,}/.test(password)) {
    score = Math.max(0, score - 1);
    suggestions.push('Hindari karakter berulang (seperti "aaa" atau "111")');
  }

  // Check for keyboard sequences
  const sequences = ["qwerty", "asdfgh", "zxcvbn", "123456", "654321"];
  if (sequences.some((s) => lowerPassword.includes(s))) {
    score = Math.max(0, score - 1);
    suggestions.push('Hindari pola keyboard seperti "qwerty"');
  }

  const normalizedScore = Math.min(5, Math.floor((score * 5) / 7));

  const labels: Record<number, PasswordStrength["label"]> = {
    0: "very_weak",
    1: "weak",
    2: "fair",
    3: "good",
    4: "strong",
    5: "very_strong",
  };

  return {
    score: normalizedScore,
    label: labels[normalizedScore],
    suggestions: suggestions.slice(0, 3), // Max 3 suggestions
    isValid: normalizedScore >= 3 && password.length >= 8,
  };
}

// CSRF Token Management
let csrfToken: string | null = null;

export function getCsrfToken(): string | null {
  if (csrfToken) return csrfToken;

  // Try to get from meta tag
  const metaTag = document.querySelector('meta[name="csrf-token"]');
  if (metaTag) {
    csrfToken = metaTag.getAttribute("content");
  }

  // Try to get from cookie
  if (!csrfToken) {
    const cookies = document.cookie.split(";");
    const xsrfCookie = cookies.find((c) => c.trim().startsWith("XSRF-TOKEN="));
    if (xsrfCookie) {
      csrfToken = decodeURIComponent(xsrfCookie.split("=")[1]);
    }
  }

  return csrfToken;
}

export function setCsrfToken(token: string): void {
  csrfToken = token;
}

// File validation
export interface FileValidation {
  isValid: boolean;
  errors: string[];
}

export function validateFile(
  file: File,
  options: {
    maxSizeMB?: number;
    allowedTypes?: string[];
    allowedExtensions?: string[];
  } = {},
): FileValidation {
  const {
    maxSizeMB = 10,
    allowedTypes = ["image/jpeg", "image/png", "image/gif", "application/pdf"],
    allowedExtensions = ["jpg", "jpeg", "png", "gif", "pdf"],
  } = options;

  const errors: string[] = [];

  // Check file size
  const maxSizeBytes = maxSizeMB * 1024 * 1024;
  if (file.size > maxSizeBytes) {
    errors.push(`Ukuran file maksimal ${maxSizeMB}MB`);
  }

  // Check MIME type
  if (!allowedTypes.includes(file.type)) {
    errors.push(
      `Tipe file tidak didukung. Gunakan: ${allowedTypes.join(", ")}`,
    );
  }

  // Check extension
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!extension || !allowedExtensions.includes(extension)) {
    errors.push(
      `Ekstensi file tidak valid. Gunakan: ${allowedExtensions.join(", ")}`,
    );
  }

  // Check for double extensions (security)
  const parts = file.name.split(".");
  if (parts.length > 2) {
    const dangerousExtensions = ["php", "exe", "sh", "bat", "js", "html"];
    const secondToLast = parts[parts.length - 2].toLowerCase();
    if (dangerousExtensions.includes(secondToLast)) {
      errors.push("File memiliki ekstensi ganda yang mencurigakan");
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

// Secure storage wrapper
const STORAGE_PREFIX = "gurita_";

export const secureStorage = {
  set(key: string, value: unknown, expiryMinutes?: number): void {
    const data = {
      value,
      expiry: expiryMinutes ? Date.now() + expiryMinutes * 60 * 1000 : null,
    };
    try {
      localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(data));
    } catch (e) {
      console.warn("Failed to save to localStorage:", e);
    }
  },

  get<T>(key: string): T | null {
    try {
      const item = localStorage.getItem(STORAGE_PREFIX + key);
      if (!item) return null;

      const data = JSON.parse(item);

      // Check expiry
      if (data.expiry && Date.now() > data.expiry) {
        localStorage.removeItem(STORAGE_PREFIX + key);
        return null;
      }

      return data.value as T;
    } catch (e) {
      console.warn("Failed to read from localStorage:", e);
      return null;
    }
  },

  remove(key: string): void {
    localStorage.removeItem(STORAGE_PREFIX + key);
  },

  clear(): void {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => localStorage.removeItem(key));
  },
};

// Rate limiting for client-side actions
const rateLimiters: Record<string, { count: number; resetTime: number }> = {};

export function isRateLimited(
  action: string,
  maxAttempts: number = 5,
  windowSeconds: number = 60,
): boolean {
  const now = Date.now();
  const limiter = rateLimiters[action];

  if (!limiter || now > limiter.resetTime) {
    rateLimiters[action] = {
      count: 1,
      resetTime: now + windowSeconds * 1000,
    };
    return false;
  }

  limiter.count++;
  return limiter.count > maxAttempts;
}

// Detect potential bot behavior
export function detectBotBehavior(): boolean {
  const indicators: boolean[] = [];
  const browserWindow = window as Window & {
    _phantom?: unknown;
    __nightmare?: unknown;
  };

  // Check for headless browser
  indicators.push(navigator.webdriver === true);

  // Check for phantom
  indicators.push(browserWindow._phantom !== undefined);

  // Check for nightmare
  indicators.push(browserWindow.__nightmare !== undefined);

  // Check for selenium
  indicators.push(
    document.documentElement.getAttribute("webdriver") !== null ||
      document.documentElement.getAttribute("selenium") !== null,
  );

  // Check plugins (headless usually has 0)
  indicators.push(navigator.plugins.length === 0);

  // Check languages
  indicators.push(!navigator.languages || navigator.languages.length === 0);

  // Count true indicators
  const trueCount = indicators.filter(Boolean).length;

  // If more than 2 indicators are true, likely a bot
  return trueCount >= 2;
}

// Sanitize URL
export function sanitizeUrl(url: string): string | null {
  try {
    const parsed = new URL(url);

    // Only allow http and https
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return null;
    }

    // Block javascript: and data: URLs
    if (
      parsed.href.toLowerCase().startsWith("javascript:") ||
      parsed.href.toLowerCase().startsWith("data:")
    ) {
      return null;
    }

    return parsed.href;
  } catch {
    return null;
  }
}

// Debounce function to prevent rapid submissions
export function debounce<T extends (...args: unknown[]) => unknown>(
  func: T,
  wait: number,
): (...args: Parameters<T>) => void {
  let timeout: ReturnType<typeof setTimeout> | null = null;

  return function (this: unknown, ...args: Parameters<T>) {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), wait);
  };
}

// Generate secure random string (for client-side IDs)
export function generateSecureId(length: number = 16): string {
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Content Security Policy violation reporter
export function setupCspReporting(): void {
  document.addEventListener("securitypolicyviolation", (e) => {
    console.warn("CSP Violation:", {
      blockedURI: e.blockedURI,
      violatedDirective: e.violatedDirective,
      originalPolicy: e.originalPolicy,
    });

    // In production, you might want to send this to your server
    // fetch('/api/v1/security/csp-report', {
    //   method: 'POST',
    //   body: JSON.stringify({...})
    // });
  });
}
