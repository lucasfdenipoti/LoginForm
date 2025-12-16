"use client";

/**
 * SignupForm
 * ----------
 * Formulário de cadastro com:
 * - validações locais (UX rápida, evita requests desnecessários)
 * - proteção contra múltiplos submits
 * - cancelamento de request (AbortController) para evitar race conditions
 * - tratamento robusto de resposta (JSON ou texto)
 * - mensagens acessíveis (aria-live)
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// Componentes UI (shadcn)
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import Link from "next/link";

/**
 * Validação simples de email no frontend
 * - Ajuda a UX (feedback imediato)
 * - Backend continua sendo a “fonte da verdade” para validação final
 */
function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function SignupForm({ ...props }: React.ComponentProps<typeof Card>) {
  /**
   * Router do Next.js
   * Usamos `replace` para não permitir voltar ao signup com botão “voltar”
   * depois do cadastro bem-sucedido.
   */
  const router = useRouter();

  /**
   * Estados do formulário
   */
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");

  /**
   * Estados das senhas
   */
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  /**
   * Estados de UX
   * - isSubmitting: controla loading e previne double submit
   * - error/success: mensagens amigáveis ao usuário
   */
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  /**
   * AbortController guardado em ref para:
   * - cancelar request se usuário sair da tela
   * - cancelar request anterior se ele clicar rápido mais de uma vez
   */
  const abortRef = useRef<AbortController | null>(null);

  /**
   * canSubmit: define se o formulário está válido o suficiente para habilitar o botão
   * - melhora a UX (botão desabilitado quando inválido)
   * - evita requests desnecessários
   */
  const canSubmit = useMemo(() => {
    if (!fullName.trim()) return false;
    if (!isValidEmail(email.trim())) return false;
    if (password.length < 8) return false;
    if (password !== confirmPassword) return false;
    return true;
  }, [fullName, email, password, confirmPassword]);

  /**
   * Cleanup ao desmontar:
   * se existir request pendente, cancelamos para evitar:
   * - memory leak
   * - setState depois do componente sair da tela
   */
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  /**
   * Submit handler
   */
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    // Evita reload da página (comportamento padrão de form)
    event.preventDefault();

    // Proteção extra contra double submit
    if (isSubmitting) return;

    // Limpa mensagens anteriores para uma nova tentativa
    setError(null);
    setSuccess(null);

    /**
     * Normalização:
     * - Nome: trim (remove espaços nas pontas)
     * - Email: trim + lowercase (evita duplicidade por caixa alta)
     */
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    /**
     * Validações locais (UX)
     * Fazemos antes do request para:
     * - feedback instantâneo
     * - menos requisições ao backend
     */
    if (!trimmedName) {
      setError("Please enter your full name.");
      return;
    }

    if (!isValidEmail(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    // Ativa estado de envio
    setIsSubmitting(true);

    /**
     * Cancela request anterior, caso exista, e cria um novo controller
     */
    abortRef.current?.abort();
    abortRef.current = new AbortController();

    try {
      /**
       * Base URL do backend
       * Deve estar definido no .env.local (frontend)
       */
      const base = process.env.NEXT_PUBLIC_API_BASE_URL;
      if (!base) throw new Error("Missing API base URL. Check .env.local");

      /**
       * Request de cadastro
       * O backend espera: email, password, full_name
       */
      const res = await fetch(`${base}/api/auth/signup/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // signal permite cancelamento via AbortController
        signal: abortRef.current.signal,
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          full_name: trimmedName,
        }),
      });

      /**
       * Parsing defensivo:
       * Se o backend não retornar JSON, tentamos ler como texto
       */
      const contentType = res.headers.get("content-type") || "";
      const payload = contentType.includes("application/json")
        ? await res.json().catch(() => null)
        : await res.text().catch(() => "");

      /**
       * Se a resposta não for OK, tentamos extrair uma mensagem do backend
       */
      if (!res.ok) {
        const backendMsg =
          (typeof payload === "object" &&
            payload &&
            (payload.detail || payload.error)) ||
          (typeof payload === "string" && payload) ||
          null;

        /**
         * UX: mensagem amigável para o caso mais comum (email já existe)
         * (A condição depende do texto retornado pelo backend.)
         */
        if (backendMsg?.toLowerCase?.().includes("exists")) {
          throw new Error("This email is already registered. Try logging in.");
        }

        // Fallback com status code, caso não venha mensagem útil
        throw new Error(
          backendMsg || `Error creating account (status ${res.status})`
        );
      }

      /**
       * Cadastro OK:
       * - mostra mensagem rápida (pode ser útil se houver delay)
       * - redireciona para login de forma previsível
       */
      setSuccess("Account created! Redirecting to login…");

      // replace evita voltar para signup pelo botão "voltar"
      router.replace("/login");
    } catch (err: any) {
      // Ignora cancelamento voluntário
      if (err?.name === "AbortError") return;

      // Mensagem amigável (ou a mensagem do erro, se existir)
      setError(err?.message ?? "Could not create account. Please try again.");
    } finally {
      // Libera botão e encerra loading
      setIsSubmitting(false);
    }
  }

  /**
   * UI do formulário
   */
  return (
    <Card {...props}>
      <CardHeader>
        <CardTitle>Create an account</CardTitle>
        <CardDescription>
          Enter your information below to create your account
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit}>
          <FieldGroup>
            {/* Full name */}
            <Field>
              <FieldLabel htmlFor="name">Full Name</FieldLabel>
              <Input
                id="name"
                type="text"
                placeholder="John Doe"
                autoComplete="name"
                autoFocus
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </Field>

            {/* Email */}
            <Field>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input
                id="email"
                type="email"
                placeholder="m@example.com"
                autoComplete="email"
                inputMode="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <FieldDescription>
                We&apos;ll use this to contact you. We will not share your email
                with anyone else.
              </FieldDescription>
            </Field>

            {/* Password */}
            <Field>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <FieldDescription>
                Must be at least 8 characters long.
              </FieldDescription>
            </Field>

            {/* Confirm password */}
            <Field>
              <FieldLabel htmlFor="confirm-password">
                Confirm Password
              </FieldLabel>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <FieldDescription>Please confirm your password.</FieldDescription>
            </Field>

            {/* Mensagens (acessíveis com aria-live) */}
            {error && (
              <p className="text-sm text-red-500 mt-2" role="alert" aria-live="polite">
                {error}
              </p>
            )}

            {success && (
              <p
                className="text-sm text-emerald-600 mt-2"
                role="status"
                aria-live="polite"
              >
                {success}
              </p>
            )}

            {/* Ações */}
            <FieldGroup>
              <Field className="flex flex-col gap-2">
                {/* Botão submit:
                    - desabilita durante envio
                    - desabilita se formulário inválido (canSubmit) */}
                <Button type="submit" disabled={isSubmitting || !canSubmit}>
                  {isSubmitting ? "Creating account..." : "Create Account"}
                </Button>

                {/* Link para login */}
                <FieldDescription className="px-6 text-center">
                  Already have an account? <Link href="/login">Sign in</Link>
                </FieldDescription>
              </Field>
            </FieldGroup>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
