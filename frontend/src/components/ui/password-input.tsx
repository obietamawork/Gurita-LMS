import * as React from "react";
import { cn } from "@/lib/utils";
import { checkPasswordStrength, type PasswordStrength } from "@/lib/security";
import { Eye, EyeOff, Check, X } from "lucide-react";
import { Input } from "./input";

interface PasswordInputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type"
> {
  showStrength?: boolean;
  showRequirements?: boolean;
  onStrengthChange?: (strength: PasswordStrength) => void;
}

const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  (
    {
      className,
      showStrength = false,
      showRequirements = false,
      onStrengthChange,
      onChange,
      ...props
    },
    ref,
  ) => {
    const [showPassword, setShowPassword] = React.useState(false);
    const [strength, setStrength] = React.useState<PasswordStrength | null>(
      null,
    );

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;

      if (showStrength || showRequirements) {
        const newStrength = checkPasswordStrength(value);
        setStrength(value ? newStrength : null);
        onStrengthChange?.(newStrength);
      }

      onChange?.(e);
    };

    return (
      <div className="space-y-2">
        <div className="relative">
          <Input
            type={showPassword ? "text" : "password"}
            className={cn("pr-10", className)}
            ref={ref}
            onChange={handleChange}
            {...props}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            tabIndex={-1}
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>

        {showStrength && strength && <StrengthIndicator strength={strength} />}
        {showRequirements && strength && (
          <PasswordRequirements strength={strength} />
        )}
      </div>
    );
  },
);
PasswordInput.displayName = "PasswordInput";

interface StrengthIndicatorProps {
  strength: PasswordStrength;
}

function StrengthIndicator({ strength }: StrengthIndicatorProps) {
  const config = {
    very_weak: {
      color: "bg-red-500",
      width: "w-[20%]",
      label: "Sangat Lemah",
      textColor: "text-red-500",
    },
    weak: {
      color: "bg-orange-500",
      width: "w-[40%]",
      label: "Lemah",
      textColor: "text-orange-500",
    },
    fair: {
      color: "bg-yellow-500",
      width: "w-[60%]",
      label: "Cukup",
      textColor: "text-yellow-500",
    },
    good: {
      color: "bg-lime-500",
      width: "w-[80%]",
      label: "Baik",
      textColor: "text-lime-500",
    },
    strong: {
      color: "bg-green-500",
      width: "w-[90%]",
      label: "Kuat",
      textColor: "text-green-500",
    },
    very_strong: {
      color: "bg-green-600",
      width: "w-full",
      label: "Sangat Kuat",
      textColor: "text-green-600",
    },
  };

  const { color, width, label, textColor } = config[strength.label];

  return (
    <div className="space-y-1">
      <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            color,
            width,
          )}
        />
      </div>
      <div className="flex justify-between items-center text-xs">
        <span className={cn("font-medium", textColor)}>{label}</span>
        <span className="text-muted-foreground">Skor: {strength.score}/5</span>
      </div>
    </div>
  );
}

function PasswordRequirements({ strength }: StrengthIndicatorProps) {
  const requirements = [
    { label: "Minimal 8 karakter", met: strength.score >= 1 },
    {
      label: "Huruf kapital (A-Z)",
      met: !strength.suggestions.some((s) => s.includes("kapital")),
    },
    {
      label: "Huruf kecil (a-z)",
      met: !strength.suggestions.some((s) => s.includes("kecil")),
    },
    {
      label: "Angka (0-9)",
      met: !strength.suggestions.some((s) => s.includes("angka")),
    },
    {
      label: "Karakter spesial (!@#$%)",
      met: !strength.suggestions.some((s) => s.includes("spesial")),
    },
  ];

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">
        Persyaratan Password:
      </p>
      <ul className="space-y-1">
        {requirements.map((req, i) => (
          <li key={i} className="flex items-center gap-2 text-xs">
            {req.met ? (
              <Check className="h-3 w-3 text-green-500" />
            ) : (
              <X className="h-3 w-3 text-muted-foreground" />
            )}
            <span
              className={req.met ? "text-green-600" : "text-muted-foreground"}
            >
              {req.label}
            </span>
          </li>
        ))}
      </ul>
      {strength.suggestions.length > 0 && (
        <div className="mt-2 p-2 bg-yellow-50 dark:bg-yellow-950 rounded border border-yellow-200 dark:border-yellow-800">
          <p className="text-xs font-medium text-yellow-800 dark:text-yellow-200 mb-1">
            Saran:
          </p>
          <ul className="space-y-0.5">
            {strength.suggestions.map((suggestion, i) => (
              <li
                key={i}
                className="text-xs text-yellow-700 dark:text-yellow-300"
              >
                • {suggestion}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// Standalone strength meter (for use without input)
interface PasswordStrengthMeterProps {
  password: string;
  className?: string;
}

function PasswordStrengthMeter({
  password,
  className,
}: PasswordStrengthMeterProps) {
  const strength = checkPasswordStrength(password);

  if (!password) return null;

  return (
    <div className={className}>
      <StrengthIndicator strength={strength} />
    </div>
  );
}

export {
  PasswordInput,
  StrengthIndicator,
  PasswordRequirements,
  PasswordStrengthMeter,
};
