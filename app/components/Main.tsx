'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { RadioGroup } from '@headlessui/react';
import { CheckCircleIcon, CheckIcon } from '@heroicons/react/20/solid';
import { api, type ModuloCatalogoV2 } from '@/lib/api';
import { buildPlanDisplayData, type PlanDisplayData } from '@/lib/checkout';

/* ================= UTIL ================= */
function classNames(...classes: (string | false | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

/* ================= DATA ================= */
const frequencies = [
  { value: 'Mês' as const, label: 'Mês', priceSuffix: '/Mês' },
  { value: 'Ano' as const, label: 'Ano', priceSuffix: '/Ano' },
];

/* ================= COMPONENT ================= */
export default function Main() {
  const router = useRouter();
  const [frequency, setFrequency] = useState(frequencies[0]);
  const [displayTiers, setDisplayTiers] = useState<PlanDisplayData[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<PlanDisplayData | null>(null);
  const [planosLoading, setPlanosLoading] = useState(true);
  const [planosError, setPlanosError] = useState<string | null>(null);

  const loadPlanos = useCallback(async () => {
    setPlanosLoading(true);
    setPlanosError(null);
    try {
      const apiPlanos = await api.planos.list();
      if (!Array.isArray(apiPlanos) || apiPlanos.length === 0) {
        setDisplayTiers([]);
        setSelectedPlan(null);
        setPlanosError('Nenhum plano disponível no catálogo no momento.');
        return;
      }

      const needsCatalog = apiPlanos.some(
        (p) =>
          Array.isArray(p.modulos_inclusos) &&
          p.modulos_inclusos.length > 0 &&
          (!Array.isArray(p.modulos_detalhes) || p.modulos_detalhes.length === 0),
      );
      let catalogo: ModuloCatalogoV2[] = [];
      if (needsCatalog) {
        catalogo = await api.modelos.listarCatalogo().catch(() => []);
      }

      const sorted = [...apiPlanos].sort(
        (a, b) => (Number(a.ordem) || 0) - (Number(b.ordem) || 0),
      );
      const mapped = sorted.map((p) => buildPlanDisplayData(p, catalogo));
      setDisplayTiers(mapped);
      const popularOrFirst = mapped.find((m) => m.recommended) || mapped[0] || null;
      setSelectedPlan(popularOrFirst);
    } catch (err: any) {
      setDisplayTiers([]);
      setSelectedPlan(null);
      setPlanosError(err?.message || 'Não foi possível carregar os planos disponíveis.');
    } finally {
      setPlanosLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlanos();
    const shouldReload = (raw?: any) => {
      const sis = String(raw?.sistema || 'all').toLowerCase();
      if (sis === 'all' || sis === 'nexaerp') {
        void loadPlanos();
      }
    };
    const onFocus = () => void loadPlanos();
    const onVis = () => {
      if (document.visibilityState === 'visible') void loadPlanos();
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== 'basesys_planos_catalog_sync' || !ev.newValue) return;
      try {
        shouldReload(JSON.parse(ev.newValue));
      } catch {
        void loadPlanos();
      }
    };
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('basesys_planos_sync');
        bc.onmessage = (ev: MessageEvent) => shouldReload(ev.data);
      }
    } catch {
      bc = null;
    }
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('storage', onStorage);
      if (bc) {
        try {
          bc.close();
        } catch {
          /* ignore */
        }
      }
    };
  }, [loadPlanos]);

  const handleSelectPlan = (tier: PlanDisplayData) => {
    router.push(
      `/register?plan=${encodeURIComponent(tier.id)}&frequency=${encodeURIComponent(frequency.value)}`,
    );
  };

  return (
    <main className="overflow-hidden font-bevietnam font-medium">
      {/* ================= HERO ================= */}
      <section
        id="beneficios"
        className="relative w-full overflow-hidden bg-[#F3F5FF] py-16 sm:py-20 lg:py-24"
      >
        {/* Shape decorativo */}
        <div className="absolute hidden sm:block right-[-780px] top-1/2 -translate-y-1/2 w-[1340px] h-[1600px] bg-[#00218F] rounded-full -rotate-[50deg] scale-x-[0.88] skew-y-[-8deg]" />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            {/* Texto */}
            <div>
              <h2 className="mb-8 text-3xl sm:text-4xl lg:text-[3rem] font-bold leading-tight text-[#0B0B3B]">
                Que benefícios
                <br />
                você terá?
              </h2>

              <ul className="space-y-6">
                {[
                  ['Controle Financeiro Total', 'Fluxo de caixa integrado.'],
                  ['Emissão Fiscal Descomplicada', 'NF-e e NFC-e em poucos cliques.'],
                  ['Fidelização de Clientes', 'CRM integrado.'],
                  ['Acesso de Qualquer Lugar', 'Sistema 100% online.'],
                ].map(([title, desc]) => (
                  <li key={title} className="flex gap-3">
                    <CheckCircleIcon className="h-5 w-5 text-[#39FF14] drop-shadow-[0_0_6px_#39FF14]" />
                    <div>
                      <p className="font-semibold text-[#0B0B3B]">{title}</p>
                      <p className="text-sm text-[#4A4A68]">{desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* Imagem */}
            <div className="flex justify-center">
              <Image
                src="/dash-2.svg"
                alt="Dashboard"
                width={870}
                height={480}
                className="w-full max-w-xl lg:max-w-none rounded-xl shadow-2xl"
                priority
              />
            </div>
          </div>
        </div>
      </section>

      {/* ================= PRICING ================= */}
      <section id="precos" className="bg-white py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="text-center max-w-3xl mx-auto">
            <h2 className="text-3xl sm:text-4xl lg:text-[3.5rem] font-bold text-[#0C0047]">
              Nossos Preços
            </h2>
            <p className="mt-3 text-gray-600 font-medium">
              Pague online com segurança e gerencie sua assinatura em qualquer dispositivo.
            </p>
          </div>

          {/* Toggle */}
          <div className="mt-12 flex justify-center">
            <RadioGroup
              value={frequency}
              onChange={setFrequency}
              className="grid grid-cols-2 gap-1 rounded-full p-1 ring-1 ring-gray-200"
            >
              {frequencies.map((option) => (
                <RadioGroup.Option
                  key={option.value}
                  value={option}
                  className={({ checked }) =>
                    classNames(
                      checked ? 'bg-[#00218F] text-white' : 'text-gray-500',
                      'cursor-pointer rounded-full px-4 py-2 text-sm font-semibold',
                    )
                  }
                >
                  {option.label}
                </RadioGroup.Option>
              ))}
            </RadioGroup>
          </div>

          {/* Cards */}
          <div className="mx-auto mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 justify-items-center">
            {planosLoading && (
              <div className="col-span-full py-12 text-center text-gray-500 font-medium">
                Carregando planos disponíveis...
              </div>
            )}

            {!planosLoading && planosError && (
              <div className="col-span-full max-w-md w-full rounded-[14px] border border-red-200 bg-red-50 p-6 text-center text-red-700">
                <p className="font-semibold">{planosError}</p>
                <button
                  type="button"
                  onClick={loadPlanos}
                  className="mt-4 rounded-xl bg-[#00218F] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 cursor-pointer"
                >
                  Tentar novamente
                </button>
              </div>
            )}

            {!planosLoading &&
              !planosError &&
              displayTiers.map((tier) => {
                const isSelected = selectedPlan?.id === tier.id;

                return (
                  <div
                    key={tier.id}
                    onClick={() => setSelectedPlan(tier)}
                    className={classNames(
                      isSelected
                        ? 'bg-[#00218F] text-white ring-2 ring-[#00218F] shadow-xl'
                        : 'bg-white text-gray-900 ring-1 ring-gray-200',
                      `
                        relative
                        cursor-pointer
                        rounded-[14px]
                        p-6 sm:p-8
                        transition-all
                        duration-300
                        w-full
                        max-w-[384px]
                        min-h-[680px]
                        flex
                        flex-col
                      `,
                    )}
                  >
                    {tier.recommended && (
                      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-[#39FF14] text-[#0B0B3B] text-xs font-extrabold px-3 py-1 rounded-full shadow-md uppercase tracking-wider">
                        Mais Popular
                      </div>
                    )}

                    {/* Título */}
                    <h3 className="text-2xl font-semibold text-center mt-2">{tier.name}</h3>

                    {/* Descrição */}
                    <p
                      className={classNames(
                        'mt-6 text-center',
                        isSelected ? 'text-white/90' : 'text-gray-600',
                      )}
                    >
                      {tier.description}
                    </p>

                    {/* Preço */}
                    <p className="mt-8 text-3xl sm:text-4xl font-bold text-center">
                      {frequency.value === 'Ano' && tier.annualPrice <= 0
                        ? 'Sob consulta'
                        : tier.priceFormatted[frequency.value]}
                      {!(frequency.value === 'Ano' && tier.annualPrice <= 0) && (
                        <span
                          className={classNames(
                            'ml-1 text-sm',
                            isSelected ? 'text-white/70' : 'text-gray-500',
                          )}
                        >
                          {frequency.priceSuffix}
                        </span>
                      )}
                    </p>

                    {/* Botão */}
                    <button
                      disabled={frequency.value === 'Ano' && tier.annualPrice <= 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectPlan(tier);
                      }}
                      className={classNames(
                        isSelected ? 'bg-white text-[#0B0B3B]' : 'bg-[#00218F] text-white',
                        'mt-8 w-full rounded-xl py-3 text-sm font-semibold transition hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed',
                      )}
                    >
                      {frequency.value === 'Ano' && tier.annualPrice <= 0
                        ? 'Ciclo anual indisponível'
                        : isSelected
                          ? 'Continuar com este plano'
                          : 'Selecionar Plano'}
                    </button>

                    {/* Features */}
                    <ul className="mt-8 space-y-3 text-base flex-1">
                      {tier.features.map((feature, idx) => (
                        <li key={`${tier.id}-${idx}-${feature}`} className="flex gap-3">
                          <CheckIcon
                            className={classNames(
                              'h-5 w-5',
                              isSelected ? 'text-white' : 'text-indigo-600',
                            )}
                          />
                          {feature}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
          </div>
        </div>
      </section>
    </main>
  );
}
