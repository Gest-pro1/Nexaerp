"use client";

import React, { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { validarResetSenha, getMensagemForcaSenha } from "../reset-password/resetConfig";
import { api } from "@/lib/api";
import { clearAuth, getToken } from "@/lib/auth";
import { verifySession } from "@/lib/session";

interface ForcaSenhaState {
  minimo8Caracteres?: boolean;
  temMaiuscula?: boolean;
  temMinuscula?: boolean;
  temNumero?: boolean;
  temEspecial?: boolean;
  [key: string]: boolean | undefined;
}

export function PrimeiroAcessoContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tokenFromQuery =
    searchParams.get("token") || searchParams.get("access_token") || "";
  const emailFromQuery = searchParams.get("email") || "";
  const modeParam = searchParams.get("mode");
  const isAuthenticatedMode = modeParam === "authenticated" && !tokenFromQuery;

  const [token, setToken] = useState(tokenFromQuery);
  const [userEmail, setUserEmail] = useState(emailFromQuery);
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const [forcaSenha, setForcaSenha] = useState<ForcaSenhaState>({});
  const [submitError, setSubmitError] = useState("");
  const [mensagemForca, setMensagemForca] = useState("");
  const [success, setSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(isAuthenticatedMode);

  useEffect(() => {
    setToken(tokenFromQuery);
  }, [tokenFromQuery]);

  useEffect(() => {
    if (!token && !isAuthenticatedMode && typeof window !== "undefined") {
      const hash = window.location.hash.replace(/^#/, "");
      if (hash) {
        const hashParams = new URLSearchParams(hash);
        const hashToken = hashParams.get("token") || hashParams.get("access_token");
        if (hashToken) {
          setToken(hashToken);
        }
      }
    }
  }, [token, isAuthenticatedMode]);

  useEffect(() => {
    if (!isAuthenticatedMode) {
      setCheckingSession(false);
      return;
    }

    let isMounted = true;
    const activeToken = getToken();
    if (!activeToken) {
      clearAuth();
      router.replace("/login?reason=session_expired");
      return;
    }

    verifySession(activeToken)
      .then((res) => {
        if (!isMounted) return;
        if (res.status === "unauthenticated") {
          router.replace("/login?reason=session_expired");
          return;
        }
        if (res.status === "authenticated_admin") {
          router.replace("/menu-modulos");
          return;
        }
        if (res.status === "authenticated_tenant") {
          router.replace("/menu-modulos");
          return;
        }
        if (res.status === "company_blocked" || res.status === "forbidden") {
          clearAuth();
          router.replace("/login?reason=company_blocked");
          return;
        }
        if (res.status === "error") {
          setSubmitError(res.message);
        }
        if (res.status === "password_change_required" && res.user?.email) {
          setUserEmail((prev) => prev || res.user?.email || "");
        }
        setCheckingSession(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setSubmitError("Não foi possível validar sua sessão. Faça login novamente.");
        setCheckingSession(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isAuthenticatedMode, router]);

  const handlePasswordChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setPassword(value);

    if (value) {
      const validacao = validarResetSenha(value, confirmPassword);
      setForcaSenha(validacao.forcaSenha);
      setMensagemForca(getMensagemForcaSenha(validacao.forcaSenha).mensagem);
    } else {
      setForcaSenha({});
      setMensagemForca("");
    }
  };

  const handleConfirmPasswordChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setConfirmPassword(value);

    if (value && value !== password) {
      setConfirmPasswordError("As senhas não conferem.");
    } else {
      setConfirmPasswordError("");
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError("");

    if (isAuthenticatedMode && !currentPassword) {
      setSubmitError("Por favor, informe sua senha atual.");
      return;
    }

    if (!isAuthenticatedMode && !token.trim()) {
      setSubmitError(
        "Token de primeiro acesso não encontrado. Utilize o link recebido por e-mail.",
      );
      return;
    }

    const validacao = validarResetSenha(password, confirmPassword);
    if (!validacao.valido) {
      setSubmitError(validacao.erros.join("\n"));
      return;
    }

    try {
      setIsLoading(true);
      if (isAuthenticatedMode) {
        const res = await api.auth.firstAccessChangePassword({
          senhaAtual: currentPassword,
          novaSenha: password,
          confirmarNovaSenha: confirmPassword,
        });
        if (!res?.success) {
          setSubmitError("Não foi possível confirmar a definição da senha.");
          return;
        }
        clearAuth();
        setSuccessMessage(
          res.message ||
            "Senha definitiva definida com sucesso. Faça login novamente para acessar o ERP.",
        );
        setSuccess(true);
      } else {
        const res = await api.auth.primeiroAcesso({
          token: token.trim(),
          novaSenha: password,
          confirmarNovaSenha: confirmPassword,
          ...(userEmail.trim() ? { email: userEmail.trim() } : {}),
        });
        if (!res?.success) {
          setSubmitError("Não foi possível confirmar a definição da senha.");
          return;
        }
        clearAuth();
        setSuccessMessage(
          res.message ||
            "Senha definitiva definida com sucesso! Faça login para acessar o sistema.",
        );
        setSuccess(true);
      }
    } catch (err: any) {
      const status = Number(err?.status || 0);
      const message = String(err?.message || "");
      const isWrongCurrentPwd =
        isAuthenticatedMode &&
        status === 401 &&
        message.toLowerCase().includes("senha atual inválida");

      if (status === 401 && !isWrongCurrentPwd) {
        clearAuth();
        router.replace("/login?reason=session_expired");
        return;
      }

      setSubmitError(
        message || "Erro ao definir nova senha. Verifique os dados inseridos.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1E40AF] text-white">
        Carregando...
      </div>
    );
  }

  return (
    <>
      <div className="fixed inset-0 -z-10">
        <div className="h-1/2 bg-[#1E40AF]" />
        <div className="h-1/2 bg-white" />
      </div>
      <main className="w-full flex items-center justify-center px-2 sm:px-6 lg:px-8 min-h-screen relative z-10">
        <div
          className="
            w-full
            sm:max-w-md
            lg:max-w-lg
            lg:w-1/2
            bg-white
            p-6 sm:p-8
            rounded-3xl
            shadow-2xl
            text-black
            flex
            items-center
            justify-center
          "
        >
          {/* WRAPPER INTERNO */}
          <div className="flex flex-col items-center mb-4 -mt-15 gap-2">
            {success ? (
              <section className="flex flex-col items-center p-8 sm:p-10 gap-8">
                <Image src="/yes.svg" alt="success" width={80} height={30} />
                <div className="flex flex-col text-center gap-3">
                  <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
                    Senha Definida com Sucesso!
                  </h2>
                  <p className="font-medium text-xs sm:text-sm text-gray-500">
                    {successMessage ||
                      "Sua senha definitiva foi cadastrada. Faça login com sua nova credencial para acessar o sistema."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    clearAuth();
                    router.push("/login");
                  }}
                  className="w-full h-10 sm:h-12 text-white font-semibold text-xs sm:text-base rounded-lg transition mt-2 bg-[#1E40AF] cursor-pointer hover:bg-blue-700 shadow-md"
                >
                  Ir para o Login
                </button>
                <div className="mt-1 pt-6 border-t border-gray-200 justify-center flex items-center gap-3">
                  <p className="text-sm text-gray-500 font-medium">
                    Problemas para acessar?
                  </p>
                  <a
                    href="https://wa.me/5583999999999"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-[#1E40AF] hover:text-blue-700 transition"
                  >
                    Contate o suporte
                  </a>
                </div>
              </section>
            ) : (
              <>
                {/* TÍTULO e LOGO */}
                <section className="flex flex-col items-center">
                  <Image
                    src="/nova-logo.svg"
                    alt="logo-login"
                    width={380}
                    height={60}
                  />

                  <div className="flex flex-col text-center -mt-10">
                    <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
                      Primeiro Acesso · Criar Senha
                    </h2>
                    <p className="mt-1 text-xs text-gray-500 font-light max-w-xs">
                      Por segurança, cadastre sua nova senha definitiva para liberar seu acesso ao sistema.
                    </p>
                  </div>
                </section>

                {/* FORM */}
                <form
                  className="w-full flex flex-col gap-3.5 sm:mt-3 mb-2 p-3"
                  onSubmit={handleSubmit}
                >
                  {!isAuthenticatedMode && !token && (
                    <div
                      className="p-3 mb-2 text-xs text-amber-800 rounded-lg bg-amber-50 border border-amber-200"
                      role="alert"
                    >
                      Nenhum token de primeiro acesso encontrado na URL. Utilize o link recebido por e-mail ou{" "}
                      <a
                        href="/login/forgot-password"
                        className="font-semibold underline text-amber-900"
                      >
                        solicite uma nova definição aqui
                      </a>
                      .
                    </div>
                  )}

                  {submitError && (
                    <div
                      className="p-3.5 mb-2 text-xs text-red-800 rounded-lg bg-red-50 border border-red-200"
                      role="alert"
                    >
                      {submitError.split("\n").map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                    </div>
                  )}

                  {userEmail && (
                    <div>
                      <label className="block text-xs font-medium text-gray-900 mb-1">
                        E-mail da Conta
                      </label>
                      <input
                        type="email"
                        value={userEmail}
                        onChange={(e) => setUserEmail(e.target.value)}
                        placeholder="Digite seu e-mail"
                        readOnly={Boolean(emailFromQuery)}
                        className="bg-[#F1F3F6] w-full rounded-lg text-xs sm:text-sm py-2 sm:py-2.5 px-3 outline-none focus:ring-2 focus:ring-indigo-500 transition font-light text-gray-700"
                      />
                    </div>
                  )}

                  {isAuthenticatedMode && (
                    <div>
                      <label className="block text-xs font-medium text-gray-900 mb-1">
                        Senha Atual
                      </label>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Digite sua senha atual"
                        required
                        className="bg-[#F1F3F6] w-full rounded-lg text-xs sm:text-sm py-2 sm:py-2.5 px-3 outline-none focus:ring-2 focus:ring-indigo-500 transition font-light"
                      />
                    </div>
                  )}

                  {/* NOVA SENHA */}
                  <div>
                    <label className="block text-xs font-medium text-gray-900 mb-1.5">
                      Nova Senha
                    </label>
                    <div className="relative">
                      <input
                        type="password"
                        value={password}
                        onChange={handlePasswordChange}
                        placeholder="Digite sua nova senha"
                        required
                        className="
                          bg-[#F1F3F6]
                          w-full
                          rounded-lg
                          text-xs sm:text-sm
                          py-2 sm:py-2.5
                          pl-3 sm:pl-4
                          pr-9 sm:pr-10
                          outline-none
                          focus:ring-2
                          focus:ring-indigo-500
                          transition
                          font-light
                        "
                      />
                      <span className="absolute right-1 top-1/2 -translate-y-1/2 bg-indigo-600 p-2.5 rounded text-white">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-4 h-4"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
                          />
                        </svg>
                      </span>
                    </div>
                    {password && (
                      <div className="mt-2">
                        <div className="flex items-center gap-2">
                          <p className="text-xs text-gray-600">Força da senha:</p>
                          <p
                            className={`text-xs font-medium ${
                              Object.values(forcaSenha).every((v) => v)
                                ? "text-green-600"
                                : Object.values(forcaSenha).filter((v) => v).length >= 3
                                  ? "text-yellow-600"
                                  : "text-red-600"
                            }`}
                          >
                            {mensagemForca}
                          </p>
                        </div>
                        <ul className="mt-1 text-xs text-gray-600 space-y-1">
                          <li
                            className={
                              forcaSenha.minimo8Caracteres ? "text-green-600" : "text-red-600"
                            }
                          >
                            ✓ Mínimo 8 caracteres
                          </li>
                          <li
                            className={
                              forcaSenha.temMaiuscula ? "text-green-600" : "text-red-600"
                            }
                          >
                            ✓ Contém letra maiúscula
                          </li>
                          <li
                            className={
                              forcaSenha.temMinuscula ? "text-green-600" : "text-red-600"
                            }
                          >
                            ✓ Contém letra minúscula
                          </li>
                          <li
                            className={forcaSenha.temNumero ? "text-green-600" : "text-red-600"}
                          >
                            ✓ Contém número
                          </li>
                          <li
                            className={
                              forcaSenha.temEspecial ? "text-green-600" : "text-red-600"
                            }
                          >
                            ✓ Contém caractere especial (!@#$%^&*)
                          </li>
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* CONFIRMAR SENHA */}
                  <div>
                    <label className="block text-xs font-medium text-gray-900 mb-1.5">
                      Confirmar Nova Senha
                    </label>
                    <div className="relative">
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={handleConfirmPasswordChange}
                        placeholder="Confirme sua nova senha"
                        required
                        className="
                          bg-[#F1F3F6]
                          w-full
                          rounded-lg
                          text-xs sm:text-sm
                          py-2 sm:py-3
                          pl-3 sm:pl-4
                          pr-9 sm:pr-10
                          outline-none
                          focus:ring-2
                          focus:ring-indigo-500
                          transition
                          font-light
                        "
                      />
                      <span className="absolute right-1 top-1/2 -translate-y-1/2 bg-indigo-600 p-2.5 rounded text-white">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-4 h-4"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
                          />
                        </svg>
                      </span>
                    </div>
                    {confirmPasswordError && (
                      <p className="mt-1 text-sm text-red-500">{confirmPasswordError}</p>
                    )}
                    {confirmPassword && password === confirmPassword && (
                      <p className="mt-1 text-sm text-green-500">✓ Senhas conferem</p>
                    )}
                  </div>

                  {/* BOTÃO */}
                  <button
                    type="submit"
                    disabled={
                      isLoading ||
                      !password ||
                      !confirmPassword ||
                      !!confirmPasswordError ||
                      password !== confirmPassword ||
                      (isAuthenticatedMode && !currentPassword) ||
                      (!isAuthenticatedMode && !token)
                    }
                    className={`
                      w-full
                      h-9 sm:h-10
                      text-white
                      font-semibold
                      text-xs sm:text-sm
                      rounded-lg
                      transition
                      mt-2
                      ${
                        isLoading ||
                        !password ||
                        !confirmPassword ||
                        confirmPasswordError ||
                        password !== confirmPassword ||
                        (isAuthenticatedMode && !currentPassword) ||
                        (!isAuthenticatedMode && !token)
                          ? "bg-gray-400 cursor-not-allowed opacity-60"
                          : "bg-indigo-600 hover:bg-indigo-500 cursor-pointer shadow-md"
                      }
                    `}
                  >
                    {isLoading ? "Processando..." : "Salvar Senha Definitiva"}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
