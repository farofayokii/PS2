import { useRef, useState, type FormEvent } from 'react';
import { RefreshCw, Upload, X } from 'lucide-react';
import { getBackCoverStyle, getFrontCoverStyle, getSpineStyle } from '../lib/coverSlicer';
import { uploadGameImageToStorage } from '../lib/gameService';
import { useResolvedImageUrl } from '../lib/mediaStore';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  generateProductCode,
  normalizeProductCode,
  type GameCategory,
  type GameFormInput,
  type GameProduct,
  type GameStatus,
} from '../types/game';

interface GameFormModalProps {
  open: boolean;
  editingGame: GameProduct | null;
  onClose: () => void;
  onSubmit: (input: GameFormInput, editingId?: string) => Promise<void>;
}

function buildInitialState(game: GameProduct | null): GameFormInput {
  if (game) {
    return {
      code: game.code || generateProductCode(),
      name: game.name,
      price: game.price,
      category: game.category,
      description: game.description,
      stock: game.stock,
      status: game.status,
      isNewRelease: game.isNewRelease,
      isFeatured: Boolean(game.isFeatured),
      isDemo: game.isDemo,
      coverImageUrl: game.coverImageUrl,
      discImageUrl: game.discImageUrl ?? '',
      spineStartRatio: game.spineStartRatio ?? 0.474,
      spineEndRatio: game.spineEndRatio ?? 0.526,
    };
  }
  return {
    code: generateProductCode(),
    name: '',
    price: 0,
    category: 'acao',
    description: '',
    stock: 1,
    status: 'disponivel',
    isNewRelease: false,
    isFeatured: false,
    isDemo: false,
    coverImageUrl: '',
    discImageUrl: '',
    spineStartRatio: 0.474,
    spineEndRatio: 0.526,
  };
}

export function GameFormModal({ open, editingGame, onClose, onSubmit }: GameFormModalProps) {
  const [form, setForm] = useState<GameFormInput>(() => buildInitialState(editingGame));
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState<number | null>(null);
  const [uploadingDisc, setUploadingDisc] = useState<number | null>(null);
  const [error, setError] = useState('');
  const mouseDownOnBackdropRef = useRef(false);

  // Reset internal form state cleanly whenever modal opens with a different game
  const key = editingGame?.id ?? 'new';
  const [lastKey, setLastKey] = useState(key);
  if (open && key !== lastKey) {
    setLastKey(key);
    setForm(buildInitialState(editingGame));
    setError('');
  }

  const resolvedCoverPreview = useResolvedImageUrl(form.coverImageUrl);
  const resolvedDiscPreview = useResolvedImageUrl(form.discImageUrl);

  if (!open) return null;

  const handleCoverUpload = async (file?: File | null) => {
    if (!file) return;
    setError('');
    setUploadingCover(0);
    try {
      const url = await uploadGameImageToStorage(file, 'covers', (pct) => setUploadingCover(pct));
      setForm((prev) => ({ ...prev, coverImageUrl: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar capa completa.');
    } finally {
      setUploadingCover(null);
    }
  };

  const handleDiscUpload = async (file?: File | null) => {
    if (!file) return;
    setError('');
    setUploadingDisc(0);
    try {
      const url = await uploadGameImageToStorage(file, 'discs', (pct) => setUploadingDisc(pct));
      setForm((prev) => ({ ...prev, discImageUrl: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar imagem do disco.');
    } finally {
      setUploadingDisc(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!form.name.trim()) {
      setError('Informe o nome do jogo.');
      return;
    }
    if (!form.coverImageUrl.trim()) {
      setError('Envie a imagem completa da embalagem (contracapa, lombada e capa frontal) ou informe uma URL HTTPS.');
      return;
    }
    if (!form.description.trim()) {
      setError('Adicione uma breve descrição do jogo.');
      return;
    }
    if (form.spineStartRatio >= form.spineEndRatio - 0.015) {
      setError('O início da lombada deve ser menor que o fim da lombada.');
      return;
    }

    const normalizedCode = normalizeProductCode(form.code);
    if (normalizedCode.length < 2) {
      setError('Informe um código válido para o produto (ex.: PS2-1042).');
      return;
    }

    setSaving(true);
    try {
      await onSubmit(
        { ...form, code: normalizedCode },
        editingGame?.isLocalDemo ? undefined : editingGame?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o produto.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-6 overflow-y-auto"
      style={{ backgroundColor: 'rgba(4, 6, 12, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-form-title"
      onMouseDown={(e) => {
        mouseDownOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const startedOutside = mouseDownOnBackdropRef.current;
        mouseDownOnBackdropRef.current = false;
        if (startedOutside && e.target === e.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-4xl bg-[#0D121C] border-0 sm:border sm:border-[#232A3B] rounded-none sm:rounded-xl overflow-hidden h-full sm:h-auto sm:my-auto sm:max-h-[92vh] flex flex-col">
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#232A3B] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 id="game-form-title" className="font-display text-lg sm:text-xl font-semibold text-white truncate">
              {editingGame ? 'Editar jogo de PlayStation 2' : 'Cadastrar novo jogo'}
            </h2>
            <p className="text-[11px] sm:text-xs text-[#98A2B8] mt-0.5">
              Envie a embalagem completa aberta (contracapa · lateral · capa frontal) para montagem em 3D.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Fechar formulário"
            className="w-9 h-9 shrink-0 rounded-lg border border-[#232A3B] bg-[#10141E] text-[#C0C8D8] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
          {error && (
            <div className="rounded-lg border border-[#B91C1C]/60 bg-[#450A0A]/40 px-4 py-3 text-xs text-[#FECACA]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-medium text-[#C0C8D8] mb-1.5" htmlFor="gf-name">
                Nome do jogo
              </label>
              <input
                id="gf-name"
                type="text"
                required
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Ex.: Shadow of the Colossus"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-sm text-white focus:border-[#2E7CF6] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C0C8D8] mb-1.5" htmlFor="gf-code">
                Código do produto
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="gf-code"
                  type="text"
                  required
                  maxLength={24}
                  value={form.code}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                    }))
                  }
                  placeholder="Ex.: PS2-1042"
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-sm font-mono uppercase text-white focus:border-[#2E7CF6] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, code: generateProductCode() }))}
                  title="Gerar novo código"
                  aria-label="Gerar novo código"
                  className="px-3 py-2.5 rounded-lg border border-[#232A3B] bg-[#10141E] hover:border-[#2E7CF6] text-[#C0C8D8] hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C0C8D8] mb-1.5" htmlFor="gf-price">
                Preço (R$)
              </label>
              <input
                id="gf-price"
                type="number"
                required
                min={0}
                max={100000}
                step="0.01"
                value={form.price}
                onChange={(e) => setForm((p) => ({ ...p, price: Number(e.target.value) }))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-sm font-mono tabular-nums text-white focus:border-[#2E7CF6] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C0C8D8] mb-1.5" htmlFor="gf-category">
                Categoria
              </label>
              <select
                id="gf-category"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as GameCategory }))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-sm text-white focus:border-[#2E7CF6] outline-none"
              >
                {CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C0C8D8] mb-1.5" htmlFor="gf-stock">
                Quantidade em estoque
              </label>
              <input
                id="gf-stock"
                type="number"
                required
                min={0}
                max={9999}
                step={1}
                value={form.stock}
                onChange={(e) => setForm((p) => ({ ...p, stock: Math.floor(Number(e.target.value) || 0) }))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-sm font-mono tabular-nums text-white focus:border-[#2E7CF6] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C0C8D8] mb-1.5" htmlFor="gf-status">
                Status
              </label>
              <select
                id="gf-status"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as GameStatus }))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-sm text-white focus:border-[#2E7CF6] outline-none"
              >
                <option value="disponivel">Disponível</option>
                <option value="indisponivel">Indisponível</option>
              </select>
            </div>

            <div className="md:col-span-2 flex flex-wrap items-center gap-x-6 gap-y-3 pt-1">
              <label className="flex items-center gap-2.5 text-xs text-[#E8ECF4] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm((p) => ({ ...p, isFeatured: e.target.checked }))}
                  className="w-4 h-4 accent-[#0050C8] rounded"
                />
                Destaque (fixar no topo da lista)
              </label>
              <label className="flex items-center gap-2.5 text-xs text-[#C0C8D8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isNewRelease}
                  onChange={(e) => setForm((p) => ({ ...p, isNewRelease: e.target.checked }))}
                  className="w-4 h-4 accent-[#0050C8] rounded"
                />
                Exibir em Lançamentos
              </label>
              <label className="flex items-center gap-2.5 text-xs text-[#C0C8D8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isDemo}
                  onChange={(e) => setForm((p) => ({ ...p, isDemo: e.target.checked }))}
                  className="w-4 h-4 accent-[#0050C8] rounded"
                />
                Marcar como exemplo
              </label>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#C0C8D8] mb-1.5" htmlFor="gf-desc">
                Descrição e estado de conservação
              </label>
              <textarea
                id="gf-desc"
                required
                rows={3}
                maxLength={1200}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Descreva a edição, estado do encarte, manual e funcionamento do disco..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-sm text-white focus:border-[#2E7CF6] outline-none resize-none"
              />
            </div>
          </div>

          {/* Wraparound Full Cover Image Upload + Live 3-Face Slicer Preview */}
          <div className="border-t border-[#232A3B] pt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Embalagem completa aberta (contracapa · lombada · capa frontal)
                </h3>
                <p className="text-xs text-[#98A2B8] mt-0.5">
                  O sistema preserva sua arte original e aplica cada parte na face correspondente do objeto 3D.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#10141E] border border-[#232A3B] hover:border-[#2E7CF6] text-xs font-medium text-white cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                {uploadingCover !== null ? `Enviando ${uploadingCover}%` : 'Enviar arquivo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleCoverUpload(e.target.files?.[0])}
                />
              </label>
            </div>

            <input
              type="text"
              value={form.coverImageUrl}
              onChange={(e) => setForm((p) => ({ ...p, coverImageUrl: e.target.value }))}
              placeholder="Ou cole a URL HTTPS da imagem completa da embalagem..."
              aria-label="URL da embalagem completa"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-xs font-mono text-white placeholder:text-[#98A2B8] focus:border-[#2E7CF6] outline-none"
            />

            {resolvedCoverPreview && (
              <div className="space-y-4">
                {/* Full wraparound visual guide with live spine cut markers */}
                <div className="relative rounded-lg overflow-hidden border border-[#232A3B] bg-[#06070B] aspect-[3/2] max-h-60 mx-auto">
                  <img
                    src={resolvedCoverPreview}
                    alt="Pré-visualização da embalagem completa"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-fill"
                  />
                  {/* Spine Region Overlay */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 border-x-2 border-[#2E7CF6] bg-[#2E7CF6]/15 pointer-events-none"
                    style={{
                      left: `${form.spineStartRatio * 100}%`,
                      width: `${Math.max(1, (form.spineEndRatio - form.spineStartRatio) * 100)}%`,
                    }}
                  />
                </div>

                {/* Fine-tune spine dividers */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <label className="space-y-1.5">
                    <div className="flex justify-between text-[#C0C8D8]">
                      <span>Início da lombada</span>
                      <span className="font-mono tabular-nums">{(form.spineStartRatio * 100).toFixed(1)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.35}
                      max={0.52}
                      step={0.002}
                      value={form.spineStartRatio}
                      onChange={(e) => setForm((p) => ({ ...p, spineStartRatio: Number(e.target.value) }))}
                      className="w-full accent-[#2E7CF6]"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <div className="flex justify-between text-[#C0C8D8]">
                      <span>Fim da lombada</span>
                      <span className="font-mono tabular-nums">{(form.spineEndRatio * 100).toFixed(1)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.48}
                      max={0.65}
                      step={0.002}
                      value={form.spineEndRatio}
                      onChange={(e) => setForm((p) => ({ ...p, spineEndRatio: Number(e.target.value) }))}
                      className="w-full accent-[#2E7CF6]"
                    />
                  </label>
                </div>

                {/* Exact 3-face mapping preview */}
                <div className="flex items-end justify-center gap-4 pt-2">
                  <div className="text-center">
                    <div
                      className="w-24 aspect-[135/190] rounded-[2px] border border-[#232A3B] bg-[#06070B]"
                      style={getBackCoverStyle(resolvedCoverPreview, form.spineStartRatio, form.spineEndRatio)}
                    />
                    <span className="text-[11px] text-[#98A2B8] mt-1.5 block">Contracapa</span>
                  </div>
                  <div className="text-center">
                    <div
                      className="w-3.5 h-[135px] rounded-[2px] border border-[#232A3B] bg-[#06070B] mx-auto"
                      style={getSpineStyle(resolvedCoverPreview, form.spineStartRatio, form.spineEndRatio)}
                    />
                    <span className="text-[11px] text-[#98A2B8] mt-1.5 block">Lombada</span>
                  </div>
                  <div className="text-center">
                    <div
                      className="w-24 aspect-[135/190] rounded-[2px] border border-[#2E7CF6]/70 bg-[#06070B]"
                      style={getFrontCoverStyle(resolvedCoverPreview, form.spineStartRatio, form.spineEndRatio)}
                    />
                    <span className="text-[11px] text-[#E8ECF4] mt-1.5 block">Capa frontal</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Optional Disc Artwork */}
          <div className="border-t border-[#232A3B] pt-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Parte interna / imagem do disco (opcional)</h3>
                <p className="text-xs text-[#98A2B8] mt-0.5">
                  Se não for enviada, o visualizador 3D exibirá apenas frente, lateral e costas da capa.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#10141E] border border-[#232A3B] hover:border-[#2E7CF6] text-xs font-medium text-white cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                {uploadingDisc !== null ? `Enviando ${uploadingDisc}%` : 'Enviar disco'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleDiscUpload(e.target.files?.[0])}
                />
              </label>
            </div>
            <input
              type="text"
              value={form.discImageUrl}
              onChange={(e) => setForm((p) => ({ ...p, discImageUrl: e.target.value }))}
              placeholder="Ou cole a URL HTTPS da arte circular do disco..."
              aria-label="URL da arte do disco"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-xs font-mono text-white placeholder:text-[#98A2B8] focus:border-[#2E7CF6] outline-none"
            />
            {resolvedDiscPreview && (
              <div className="pt-2 flex items-center gap-3">
                <img
                  src={resolvedDiscPreview}
                  alt="Pré-visualização do disco"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-full object-cover border border-[#232A3B]"
                />
                <span className="text-xs text-[#98A2B8]">Arte do disco pronta para renderização em 360°.</span>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 sm:gap-3 pt-4 pb-2 border-t border-[#232A3B]">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-lg border border-[#232A3B] text-sm font-medium text-[#C0C8D8] hover:text-white transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || uploadingCover !== null || uploadingDisc !== null}
              className="w-full sm:w-auto px-6 py-3 sm:py-2.5 rounded-lg bg-[#0050C8] hover:bg-[#2E7CF6] disabled:opacity-50 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              {saving ? 'Salvando...' : editingGame ? 'Salvar alterações' : 'Publicar jogo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
