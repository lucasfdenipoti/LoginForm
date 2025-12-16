"use client";

/**
 * LoginForm
 * ----------
 * Formulário de login com:
 * - validações locais (UX)
 * - proteção contra múltiplos submits
 * - cancelamento de request (AbortController)
 * - tratamento robusto de erros
 * - integração com JWT (access + refresh)
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// Ícone decorativo
import { GalleryVerticalEnd } from "lucide-react";

// Utilitário para concatenar classes Tailwind com segurança
import { cn } from "@/lib/utils";

// Componentes UI (shadcn)
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import Link from "next/link";

/**
 * Validação simples de email no frontend
 * Evita requests desnecessários ao backend
 */
function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  /**
   * Router do Next.js
   * Usamos `replace` para evitar voltar ao login com o botão "voltar"
   */
  const router = useRouter();

  /**
   * Estados do formulário
   */
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  /**
   * Estados de controle de UX
   */
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Referência para AbortController
   * Permite cancelar requisições pendentes
   */
  const abortRef = useRef<AbortController | null>(null);

  /**
   * Define se o formulário pode ser submetido
   * O botão fica desabilitado até estar minimamente válido
   */
  const canSubmit = useMemo(() => {
    const e = email.trim();
    if (!isValidEmail(e)) return false;
    if (!password) return false;
    return true;
  }, [email, password]);

  /**
   * Cleanup automático:
   * cancela request se o componente desmontar
   */
  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  /**
   * Handler de submit do formulário
   */
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // Proteção extra contra double submit
    if (isSubmitting) return;

    // Limpa erro anterior
    setError(null);

    /**
     * Normalização do email:
     * - remove espaços
     * - força lowercase
     */
    const trimmedEmail = email.trim().toLowerCase();

    /**
     * Validações locais (UX)
     * Evitam request desnecessário ao backend
     */
    if (!isValidEmail(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    // Inicia estado de loading
    setIsSubmitting(true);

    /**
     * Cancela qualquer request anterior ainda em andamento
     * e cria um novo AbortController
     */
    abortRef.current?.abort();
    abortRef.current = new AbortController();

    try {
      /**
       * Base URL da API
       * Deve existir no .env.local
       */
      const base = process.env.NEXT_PUBLIC_API_BASE_URL;
      if (!base) {
        throw new Error("Missing API base URL. Check .env.local");
      }

      /**
       * Request de login
       * Backend espera email + password
       */
      const res = await fetch(`${base}/api/auth/login/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: abortRef.current.signal,
        body: JSON.stringify({
          email: trimmedEmail,
          password,
        }),
      });

      /**
       * Alguns erros do backend podem vir como texto/HTML
       * Por isso fazemos parsing defensivo
       */
      const contentType = res.headers.get("content-type") || "";
      const payload = contentType.includes("application/json")
        ? await res.json().catch(() => null)
        : await res.text().catch(() => "");

      /**
       * Tratamento de erro do backend
       */
      if (!res.ok) {
        const backendMsg =
          (typeof payload === "object" &&
            payload &&
            (payload.detail || payload.error)) ||
          (typeof payload === "string" && payload) ||
          null;

        throw new Error(backendMsg || "Email or password is incorrect.");
      }

      /**
       * Tokens JWT retornados pelo backend
       */
      const access = (payload as any)?.access;
      const refresh = (payload as any)?.refresh;

      if (!access || !refresh) {
        throw new Error("Login succeeded but tokens were not returned.");
      }

      /**
       * Persistência dos tokens
       */
      localStorage.setItem("accessToken", access);
      localStorage.setItem("refreshToken", refresh);

      /**
       * Redireciona para dashboard
       * replace evita voltar ao login
       */
      router.replace("/dashboard");
    } catch (err: any) {
      // Ignora erro de cancelamento voluntário
      if (err?.name === "AbortError") return;

      // Exibe erro amigável
      setError(err?.message ?? "Could not log in. Please try again.");
    } finally {
      // Libera o botão
      setIsSubmitting(false);
    }
  }

  /**
   * Renderização do formulário
   */
  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <form onSubmit={handleSubmit}>
        <FieldGroup>
          {/* Header */}
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex flex-col items-center gap-2 font-medium">
              <div className="flex size-8 items-center justify-center rounded-md">
                <GalleryVerticalEnd className="size-6" />
              </div>
              <span className="sr-only">Acme Inc.</span>
            </div>
            <h1 className="text-xl font-bold">Welcome to Acme Inc.</h1>
            <FieldDescription>
              Don&apos;t have an account? <Link href="/signup">Sign up</Link>
            </FieldDescription>
          </div>

          {/* Email */}
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              type="email"
              placeholder="m@example.com"
              autoComplete="email"
              inputMode="email"
              autoFocus
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>

          {/* Password */}
          <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input
              id="password"
              type="password"
              placeholder="••••••••"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>

          {/* Mensagem de erro */}
          {error && (
            <p className="text-sm text-red-500" role="alert" aria-live="polite">
              {error}
            </p>
          )}

          {/* Botão submit */}
          <Field>
            <Button type="submit" disabled={isSubmitting || !canSubmit}>
              {isSubmitting ? "Logging in..." : "Login"}
            </Button>
          </Field>

          <FieldSeparator>Or</FieldSeparator>
        </FieldGroup>
      </form>

      {/* Rodapé */}
      <FieldDescription className="px-6 text-center">
        By clicking continue, you agree to our{" "}
        <a href="#">Terms of Service</a> and{" "}
        <a href="#">Privacy Policy</a>.
      </FieldDescription>
    </div>
  );
}
