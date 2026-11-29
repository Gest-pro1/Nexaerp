import type { ReactNode } from "react";
import TenantRouteGuard from "@/components/auth/TenantRouteGuard";

export default function ModulosLayout({ children }: { children: ReactNode }) {
  return <TenantRouteGuard>{children}</TenantRouteGuard>;
}
