"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { clearAuth } from "@/lib/auth";
import { subscribeToAuthEvents, verifySession } from "@/lib/session";

const SEGMENT_ROUTE_PATTERN =
  /^\/modulos\/(lojas-varejo|mercados-padarias|bares-restaurantes|saloes-barbearias)(?:\/|$)/;

export default function TenantRouteGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [authState, setAuthState] = useState<"checking" | "authorized" | "denied">(
    "checking",
  );

  useEffect(() => {
    let isMounted = true;

    const unsubscribe = subscribeToAuthEvents((event) => {
      if (!isMounted) return;
      if (event.type === "unauthorized") {
        setAuthState("denied");
        clearAuth();
        router.replace("/login?reason=session_expired");
      } else if (event.type === "password_change_required") {
        setAuthState("denied");
        router.replace("/login/primeiro-acesso?mode=authenticated");
      }
    });

    verifySession().then((res) => {
      if (!isMounted) return;

      if (res.status === "authenticated_tenant") {
        const match = pathname?.match(SEGMENT_ROUTE_PATTERN);
        const requestedSegment = match?.[1] ?? null;

        if (!res.segmentRoute || (requestedSegment && requestedSegment !== res.segmentRoute)) {
          setAuthState("denied");
          router.replace("/menu-modulos");
          return;
        }

        setAuthState("authorized");
        return;
      }

      if (res.status === "authenticated_admin") {
        setAuthState("authorized");
        return;
      }

      setAuthState("denied");

      if (res.status === "unauthenticated") {
        clearAuth();
        router.replace("/login?reason=session_expired");
      } else if (res.status === "password_change_required") {
        const emailQuery = res.user?.email
          ? `&email=${encodeURIComponent(res.user.email)}`
          : "";
        router.replace(`/login/primeiro-acesso?mode=authenticated${emailQuery}`);
      } else {
        clearAuth();
        router.replace("/login?reason=company_blocked");
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [pathname, router]);

  if (authState !== "authorized") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f0f2f5] text-sm text-slate-600">
        Validando acesso ao módulo...
      </div>
    );
  }

  return <>{children}</>;
}
