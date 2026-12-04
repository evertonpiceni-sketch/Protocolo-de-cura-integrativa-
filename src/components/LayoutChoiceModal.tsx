import React, { useRef, useState } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Check } from 'lucide-react';
import { OFFICIAL_LAYOUTS, LayoutId } from '../config/layouts';

interface LayoutChoiceModalProps {
  onSelect: (layout: LayoutId) => void | Promise<void>;
}

export default function LayoutChoiceModal({ onSelect }: LayoutChoiceModalProps) {
  const [selectedLayout, setSelectedLayout] = useState<LayoutId | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const confirmSelection = async () => {
    if (!selectedLayout || isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await onSelect(selectedLayout);
    } catch (error) {
      console.error('Layout selection could not be persisted', error);
      setSaveError('Não foi possível salvar sua escolha. Tente novamente.');
    } finally {
      setIsSaving(false);
    }
  };
  const dialogRef = useRef<HTMLDivElement>(null);
  // Selection is mandatory: trap keyboard focus without allowing Escape to bypass confirmation.
  useDialogFocus(true, dialogRef, null);
  const selectedDefinition = OFFICIAL_LAYOUTS.find(layout => layout.id === selectedLayout);
  // Antes da escolha, o CTA permanece neutro. A cor do estilo só aparece após seleção explícita.
  const confirmButtonTone = !selectedLayout
    ? 'bg-gradient-to-r from-[#A99B84] via-[#B7AD9D] to-[#817460] focus-visible:ring-[#817460]/40'
    : selectedLayout === 'essencia-luminosa'
      ? 'bg-gradient-to-r from-[#D8C59B] via-[#C6A46A] to-[#E9DCC4] focus-visible:ring-[#C6A46A]/40'
      : 'bg-gradient-to-r from-[#C89D52] via-[#D9B66D] to-[#A87E37] focus-visible:ring-[#B88736]/40';

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[160] flex items-center justify-center overflow-hidden bg-[#2A2420]/35 p-2 sm:p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="layout-choice-title"
    >
      <section className="flex max-h-full min-h-0 w-full max-w-4xl flex-col overflow-hidden rounded-[1.5rem] border border-[#E5DAC6] bg-[#FBF8F2] shadow-2xl">
        <div className="mx-auto w-full shrink-0 px-4 pb-2 pt-3 text-center sm:pt-5">
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-[#817460]">4 estilos, uma mesma essência</p>
          <h2 id="layout-choice-title" className="mt-1 font-display text-2xl text-[#2A2420] sm:text-3xl">Escolha o que mais toca você</h2>
          <p className="mt-1 text-xs leading-relaxed text-[#5C5248] sm:text-sm">
            Veja como é a tela de acolhimento de cada estilo.
          </p>
        </div>

        <div className="grid min-h-0 grid-cols-2 gap-2 overflow-y-auto overscroll-contain px-3 py-2 sm:grid-cols-4 sm:gap-3 sm:px-5 sm:py-3">
          {OFFICIAL_LAYOUTS.map(layout => {
            const isSelected = selectedLayout === layout.id;
            const isEssenciaCard = layout.id === 'essencia-luminosa';
            const selectionClasses = isEssenciaCard
              ? isSelected
                ? 'border-[#C6A46A] ring-2 ring-[#C6A46A]/20 shadow-lg'
                : 'border-[#E5DAC6] hover:border-[#C6A46A]/60'
              : isSelected
                ? 'border-[#B88736] ring-2 ring-[#B88736]/20 shadow-lg'
                : 'border-[#E5DAC6] hover:border-[#B88736]/60';
            const focusRingClass = isEssenciaCard ? 'focus-visible:ring-[#C6A46A]/35' : 'focus-visible:ring-[#B88736]/35';
            return (
              <button
                key={layout.id}
                type="button"
                onClick={() => { setSelectedLayout(layout.id); setSaveError(null); }}
                disabled={isSaving}
                aria-pressed={isSelected}
                className={`group min-w-0 rounded-xl border bg-white/85 p-2 text-left transition hover:shadow-md sm:p-3 focus-visible:outline-none focus-visible:ring-2 ${focusRingClass} ${selectionClasses}`}
              >
                <img
                  src={`/brand/${layout.id}/previa-acolhimento.webp`}
                  alt=""
                  width={390}
                  height={620}
                  decoding="async"
                  draggable={false}
                  className="mx-auto h-[clamp(5.5rem,24dvh,9rem)] w-auto max-w-full rounded-lg border border-[#E5DAC6] object-contain sm:h-[clamp(9rem,39dvh,17rem)]"
                />
                <div className="mt-2 flex min-h-9 items-center justify-between gap-1.5">
                  <h3 className="min-w-0 font-display text-sm font-semibold leading-tight text-[#2A2420] sm:text-lg">{layout.name}</h3>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${isSelected ? (isEssenciaCard ? 'border-[#C6A46A] bg-[#C6A46A] text-white opacity-100' : 'border-[#A87E37] bg-[#A87E37] text-white') : 'border-[#E5DAC6] text-transparent'}`} aria-hidden="true">
                    <Check size={12} />
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="shrink-0 flex flex-col items-center gap-1.5 border-t border-[#E5DAC6] px-3 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] sm:p-4">
          <button
            type="button"
            disabled={!selectedLayout || isSaving}
            onClick={confirmSelection}
            className={`min-h-11 w-full max-w-sm rounded-xl ${confirmButtonTone} px-3 py-2 text-xs sm:text-sm font-bold uppercase tracking-[.12em] text-[#2A2420] shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2`}
          >
            {isSaving ? 'Salvando escolha…' : selectedDefinition ? `Confirmar ${selectedDefinition.name}` : 'Selecione um estilo'}
          </button>
          {saveError && <p role="alert" className="text-center text-sm font-medium text-red-800">{saveError}</p>}
          <p className="text-center text-xs text-[#6B625B]">O estilo só será aplicado depois da sua confirmação.</p>
        </div>
      </section>
    </div>
  );
}
