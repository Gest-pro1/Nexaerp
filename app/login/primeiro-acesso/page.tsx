import { Suspense } from "react";
import { PrimeiroAcessoContent } from "./PrimeiroAcessoContent";

export default function PrimeiroAcessoPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#1E40AF] text-white">
          Carregando...
        </div>
      }
    >
      <PrimeiroAcessoContent />
    </Suspense>
  );
}
