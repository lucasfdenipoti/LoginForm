"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type MeResponse = {
  id: number;
  email: string;
  full_name: string;
};

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadUser() {
      const accessToken =
        typeof window !== "undefined"
          ? localStorage.getItem("accessToken")
          : null;

      if (!accessToken) {
        // não logado → manda pro login
        router.replace("/login");
        return;
      }

      try {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_BASE_URL}/api/auth/me/`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          }
        );

        if (res.status === 401) {
          // token inválido/expirado → manda pro login (depois podemos usar refresh aqui)
          router.replace("/login");
          return;
        }

        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.detail || "Erro ao buscar usuário");
        }

        const data = (await res.json()) as MeResponse;
        setUser(data);
      } catch (err: any) {
        setError(err.message ?? "Erro inesperado");
      } finally {
        setLoading(false);
      }
    }

    loadUser();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Carregando...</p>
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Erro: {error ?? "Não foi possível carregar o usuário."}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <p>
        Bem-vindo, <span className="font-semibold">{user.full_name}</span> 🎉
      </p>
      <button
        className="border px-4 py-2 rounded"
        onClick={() => {
          if (typeof window !== "undefined") {
            localStorage.removeItem("accessToken");
            localStorage.removeItem("refreshToken");
          }
          router.replace("/login");
        }}
      >
        Sair
      </button>
    </div>
  );
}
