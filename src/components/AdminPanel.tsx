import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ClipboardList,
  Database,
  KeyRound,
  LogOut,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { getFrontCoverStyle } from '../lib/coverSlicer';
import { auth, googleProvider } from '../lib/firebase';
import { useResolvedImageUrl } from '../lib/mediaStore';
import {
  createGame,
  deleteGame,
  importDemoGamesToFirestore,
  removeAllDemoGamesFromFirestore,
  updateGame,
} from '../lib/gameService';
import { deleteOrder, fetchOrders, updateOrderStatus } from '../lib/orderService';
import {
  ADMIN_EMAIL,
  CATEGORY_LABELS,
  deriveFallbackProductCode,
  formatBRL,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_ORDER,
  type GameFormInput,
  type GameProduct,
  type OrderRecord,
  type OrderStatus,
} from '../types/game';
import { GameFormModal } from './GameFormModal';

function AdminCoverThumb({ game }: { game: GameProduct }) {
  const resolved = useResolvedImageUrl(game.coverImageUrl);
  return (
    <div
      className="w-9 aspect-[135/190] shrink-0 rounded-[2px] border border-[#233861] bg-[#06070B]"
      style={resolved ? getFrontCoverStyle(resolved, game.spineStartRatio, game.spineEndRatio) : undefined}
    />
  );
}

function formatOrderDate(ms: number): string {
  try {
    return new Date(ms).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

interface AdminPanelProps {
  gateToken: string | null;
  onGateVerified: (token: string) => void;
  onGateReset: () => void;
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  games: GameProduct[];
  usingLocalDemos: boolean;
  onRefreshCatalog: () => Promise<void>;
  onBackToStore: () => void;
}

type AdminTab = 'produtos' | 'pedidos';

export function AdminPanel({
  gateToken,
  onGateVerified,
  onGateReset,
  user,
  authReady,
  isAdmin,
  games,
  usingLocalDemos,
  onRefreshCatalog,
  onBackToStore,
}: AdminPanelProps) {
  // Server-side credential gate state
  const [gateStatusLoading, setGateStatusLoading] = useState(true);
  const [gateAvailable, setGateAvailable] = useState<boolean>(true);
  const [gateUsername, setGateUsername] = useState('');
  const [gatePassword, setGatePassword] = useState('');
  const [gateSubmitting, setGateSubmitting] = useState(false);
  const [gateError, setGateError] = useState('');
  const [gateSessionValid, setGateSessionValid] = useState<boolean>(false);

  // Admin workspace state
  const [activeTab, setActiveTab] = useState<AdminTab>('produtos');
  const [search, setSearch] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<GameProduct | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Orders state
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);

  // Check server gate status & validate existing in-memory token
  useEffect(() => {
    let cancelled = false;
    async function checkGate() {
      setGateStatusLoading(true);
      setGateError('');
      try {
        const res = await fetch('/api/admin-gate/status');
        const contentType = res.headers.get('content-type') || '';
        const isJson = contentType.includes('application/json');

        // Static hosts (Vercel/Netlify/GitHub Pages/Firebase Hosting) don't run server.ts.
        // Fall back directly to real Firebase Auth (Google Sign-In enforced by Firestore rules).
        if (res.status === 404 || res.status === 405 || !isJson) {
          if (!cancelled) {
            setGateAvailable(false);
            setGateSessionValid(true);
          }
          return;
        }

        if (!res.ok) {
          if (!cancelled) {
            setGateAvailable(true);
            setGateSessionValid(false);
            setGateError('O servidor de autenticação retornou um erro. Tente novamente.');
          }
          return;
        }

        const data = (await res.json()) as { configured?: boolean };
        // If ADMIN_USERNAME/ADMIN_PASSWORD aren't set on the server, never show a
        // public setup screen — go straight to the authorized Google account login.
        if (!data.configured) {
          if (!cancelled) {
            setGateAvailable(false);
            setGateSessionValid(true);
          }
          return;
        }

        if (!cancelled) {
          setGateAvailable(true);
        }

        if (gateToken) {
          const sessRes = await fetch('/api/admin-gate/session', {
            headers: { Authorization: `Bearer ${gateToken}` },
          });
          if (!cancelled) {
            if (sessRes.ok) {
              setGateSessionValid(true);
            } else {
              setGateSessionValid(false);
              onGateReset();
            }
          }
        } else if (!cancelled) {
          setGateSessionValid(false);
        }
      } catch {
        // Keep gate closed if an existing backend cannot be reached
        if (!cancelled) {
          setGateAvailable(true);
          setGateSessionValid(false);
          setGateError('Não foi possível contatar o servidor de autenticação.');
        }
      } finally {
        if (!cancelled) setGateStatusLoading(false);
      }
    }
    void checkGate();
    return () => {
      cancelled = true;
    };
  }, [gateToken, onGateReset]);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const list = await fetchOrders();
      setOrders(list);
    } catch (err) {
      console.error(err);
      setOrdersError('Não foi possível carregar os pedidos no momento.');
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    if ((gateSessionValid || !gateAvailable) && user && isAdmin) {
      void loadOrders();
    }
  }, [gateSessionValid, gateAvailable, user, isAdmin, loadOrders]);

  const handleGateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setGateError('');
    setGateSubmitting(true);
    try {
      const res = await fetch('/api/admin-gate/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: gateUsername.trim(),
          password: gatePassword,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');

      if (res.status === 404 || res.status === 405 || !isJson) {
        setGateAvailable(false);
        setGateSessionValid(true);
        return;
      }

      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setGateError(data.error || 'Usuário ou senha incorretos.');
        return;
      }
      setGatePassword('');
      setGateSessionValid(true);
      onGateVerified(data.token);
    } catch {
      setGateError('Erro de conexão ao verificar credenciais.');
    } finally {
      setGateSubmitting(false);
    }
  };

  const handleFullLogout = async () => {
    onGateReset();
    setGateSessionValid(!gateAvailable);
    setGateUsername('');
    setGatePassword('');
    setOrders([]);
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // ignore signOut errors
    }
    if (!gateAvailable) {
      onBackToStore();
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = !q
      ? games
      : games.filter(
          (g) =>
            g.name.toLowerCase().includes(q) ||
            (g.code || '').toLowerCase().includes(q) ||
            CATEGORY_LABELS[g.category].toLowerCase().includes(q),
        );
    return [...list].sort(
      (a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)),
    );
  }, [games, search]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.itemsSummary.toLowerCase().includes(q) ||
        ORDER_STATUS_LABELS[o.status].toLowerCase().includes(q),
    );
  }, [orders, orderSearch]);

  const demoCountInDb = useMemo(
    () => games.filter((g) => g.isDemo && !g.isLocalDemo).length,
    [games],
  );

  const stats = useMemo(() => {
    const total = games.length;
    const available = games.filter((g) => g.status === 'disponivel' && g.stock > 0).length;
    const totalStock = games.reduce((sum, g) => sum + g.stock, 0);
    return { total, available, totalStock };
  }, [games]);

  const orderStats = useMemo(() => {
    const total = orders.length;
    const novos = orders.filter((o) => o.status === 'novo').length;
    const concluidos = orders.filter((o) => o.status === 'concluido').length;
    const totalValue = orders
      .filter((o) => o.status !== 'cancelado')
      .reduce((sum, o) => sum + o.finalTotal, 0);
    return { total, novos, concluidos, totalValue };
  }, [orders]);

  const handleLogin = async () => {
    setErrorMsg('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          `Este domínio (${window.location.hostname}) ainda não está autorizado no Firebase. Adicione-o em Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg(
          'O navegador bloqueou a janela de login do Google. Libere pop-ups para este site e tente novamente.',
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Janela de login fechada antes de concluir.');
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('Erro de conexão ao autenticar com o Google. Verifique sua internet.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Falha ao autenticar com Google.');
      }
    }
  };

  const handleSaveGame = async (input: GameFormInput, editingId?: string) => {
    setFeedback('');
    setErrorMsg('');
    if (editingId) {
      await updateGame(editingId, input);
      setFeedback(`"${input.name}" (${input.code}) atualizado com sucesso.`);
    } else {
      await createGame(input);
      setFeedback(`"${input.name}" (${input.code}) publicado no catálogo.`);
    }
    await onRefreshCatalog();
  };

  const handleDeleteGame = async (game: GameProduct) => {
    if (game.isLocalDemo) {
      setErrorMsg('Estes exemplos locais podem ser ocultados clicando em "Remover exemplos".');
      setConfirmDeleteId(null);
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      await deleteGame(game.id);
      setConfirmDeleteId(null);
      setFeedback(`"${game.name}" foi excluído do catálogo.`);
      await onRefreshCatalog();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir jogo.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportDemos = async () => {
    setBusy(true);
    setErrorMsg('');
    setFeedback('');
    try {
      await importDemoGamesToFirestore();
      setFeedback('4 exemplos de demonstração salvos no banco de dados. Você pode editá-los ou removê-los quando quiser.');
      await onRefreshCatalog();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao importar exemplos.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveDemos = async () => {
    setBusy(true);
    setErrorMsg('');
    setFeedback('');
    try {
      await removeAllDemoGamesFromFirestore(games);
      setFeedback('Todos os exemplos de demonstração foram removidos da loja.');
      await onRefreshCatalog();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover exemplos.');
    } finally {
      setBusy(false);
    }
  };

  const handleOrderStatusChange = async (orderId: string, status: OrderStatus) => {
    setOrdersError('');
    setFeedback('');
    try {
      await updateOrderStatus(orderId, status);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, status, updatedAtMs: Date.now() } : o,
        ),
      );
      setFeedback(`Status do pedido atualizado para "${ORDER_STATUS_LABELS[status]}".`);
    } catch (err) {
      console.error(err);
      setOrdersError('Não foi possível atualizar o status do pedido.');
    }
  };

  const handleDeleteOrder = async (order: OrderRecord) => {
    setBusy(true);
    setOrdersError('');
    try {
      await deleteOrder(order.id);
      setConfirmDeleteOrderId(null);
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      setFeedback(`Pedido #${order.orderNumber} removido.`);
    } catch (err) {
      console.error(err);
      setOrdersError('Erro ao remover pedido.');
    } finally {
      setBusy(false);
    }
  };

  if (gateStatusLoading) {
    return (
      <div className="min-h-[80vh] pt-28 flex items-center justify-center text-sm text-[#98A2B8]">
        Verificando acesso...
      </div>
    );
  }

  // Step 1: Server-verified Username & Password Gate (when Node backend is active)
  if (gateAvailable && !gateSessionValid) {
    return (
      <main className="min-h-[86vh] pt-28 pb-20 px-6 flex items-center justify-center">
        <form
          onSubmit={handleGateSubmit}
          className="w-full max-w-sm border border-[#232A3B] bg-[#0D121C] rounded-xl p-7 sm:p-8"
        >
          <div className="w-11 h-11 rounded-xl bg-[#003791]/30 border border-[#2E7CF6]/40 text-[#2E7CF6] flex items-center justify-center mx-auto mb-5">
            <KeyRound className="w-5 h-5" />
          </div>
          <h1 className="font-display text-xl font-semibold text-white text-center mb-1.5">
            Acesso restrito
          </h1>
          <p className="text-xs text-[#98A2B8] text-center leading-relaxed mb-6">
            Informe seu usuário e senha para continuar.
          </p>

          {gateError && (
            <div className="mb-4 rounded-lg border border-[#B91C1C]/60 bg-[#450A0A]/40 px-3.5 py-2.5 text-xs text-[#FECACA]">
              {gateError}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="admin-user" className="block text-xs font-medium text-[#C0C8D8] mb-1.5">
                Usuário
              </label>
              <input
                id="admin-user"
                type="text"
                autoComplete="username"
                required
                maxLength={40}
                value={gateUsername}
                onChange={(e) => setGateUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-sm text-white focus:border-[#2E7CF6] outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-pass" className="block text-xs font-medium text-[#C0C8D8] mb-1.5">
                Senha
              </label>
              <input
                id="admin-pass"
                type="password"
                autoComplete="current-password"
                required
                minLength={4}
                maxLength={128}
                value={gatePassword}
                onChange={(e) => setGatePassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-sm text-white focus:border-[#2E7CF6] outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={gateSubmitting}
              className="w-full px-5 py-3 rounded-lg bg-[#0050C8] hover:bg-[#2E7CF6] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {gateSubmitting ? 'Verificando...' : 'Entrar'}
            </button>
          </div>

          <button
            type="button"
            onClick={onBackToStore}
            className="mt-5 block mx-auto text-xs text-[#98A2B8] hover:text-white transition-colors cursor-pointer"
          >
            Voltar para a loja
          </button>
        </form>
      </main>
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-[80vh] pt-28 flex items-center justify-center text-sm text-[#98A2B8]">
        Verificando autenticação do banco...
      </div>
    );
  }

  // Step 2: Mandatory Google Sign-In so Firestore rules remain strictly enforced
  if (!user) {
    return (
      <main className="min-h-[86vh] pt-28 pb-20 px-6 flex items-center justify-center">
        <div className="w-full max-w-md border border-[#232A3B] bg-[#0D121C] rounded-xl p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#003791]/30 border border-[#2E7CF6]/40 text-[#2E7CF6] flex items-center justify-center mx-auto mb-5">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-white mb-2">
            Confirmar identidade
          </h1>
          <p className="text-sm text-[#98A2B8] leading-relaxed mb-7">
            Por segurança, confirme sua conta Google autorizada para ler pedidos e editar o catálogo no banco de dados da loja.
          </p>

          {errorMsg && (
            <div className="mb-5 rounded-lg border border-[#B91C1C]/60 bg-[#450A0A]/40 px-4 py-3 text-xs text-[#FECACA] text-left">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogin}
            className="w-full px-5 py-3 rounded-lg bg-[#0050C8] hover:bg-[#2E7CF6] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Entrar com Google
          </button>
          <button
            type="button"
            onClick={() => void handleFullLogout()}
            className="mt-4 text-xs text-[#98A2B8] hover:text-white transition-colors cursor-pointer"
          >
            Sair e voltar para a loja
          </button>
        </div>
      </main>
    );
  }

  // Signed in, but not authorized admin
  if (!isAdmin) {
    return (
      <main className="min-h-[86vh] pt-28 pb-20 px-6 flex items-center justify-center">
        <div className="w-full max-w-md border border-[#232A3B] bg-[#0D121C] rounded-xl p-8 text-center">
          <h1 className="font-display text-2xl font-semibold text-white mb-2">
            Acesso restrito
          </h1>
          <p className="text-sm text-[#98A2B8] leading-relaxed mb-4">
            A conta <span className="text-white font-mono text-xs">{user.email}</span> não possui permissão de administrador.
          </p>
          <p className="text-xs text-[#98A2B8] mb-7">
            Administrador principal: <span className="text-[#C0C8D8] font-mono">{ADMIN_EMAIL}</span>
          </p>
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full px-5 py-2.5 rounded-lg bg-[#10141E] border border-[#232A3B] hover:border-[#2E7CF6] text-sm font-medium text-white transition-colors cursor-pointer"
            >
              Trocar de conta
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="text-xs text-[#98A2B8] hover:text-white transition-colors cursor-pointer"
            >
              Voltar para a loja
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen pt-20 sm:pt-28 pb-20 sm:pb-24 px-3.5 sm:px-8 max-w-[1320px] mx-auto">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6 pb-6 sm:pb-8 border-b border-[#232A3B]">
        <div className="min-w-0">
          <p className="text-[11px] sm:text-xs text-[#98A2B8] mb-1.5 sm:mb-2 truncate">
            Administração · <span className="font-mono text-[#C0C8D8]">{user.email}</span>
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-semibold text-white tracking-tight">
            {activeTab === 'produtos' ? 'Gerenciamento de Catálogo' : 'Pedidos Recebidos'}
          </h1>
        </div>

        <div className="grid grid-cols-[1fr_auto] sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
          {activeTab === 'produtos' ? (
            <button
              type="button"
              onClick={() => {
                setEditingGame(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-lg bg-[#0050C8] hover:bg-[#2E7CF6] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
            >
              <Plus className="w-4 h-4" />
              Novo jogo
            </button>
          ) : (
            <button
              type="button"
              disabled={ordersLoading}
              onClick={() => void loadOrders()}
              className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-lg bg-[#10141E] border border-[#232A3B] hover:border-[#2E7CF6] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
            >
              <RefreshCw className={`w-4 h-4 ${ordersLoading ? 'animate-spin' : ''}`} />
              Atualizar pedidos
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleFullLogout()}
            className="inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-lg border border-[#232A3B] bg-[#10141E] hover:border-[#3A4A6B] text-[#C0C8D8] hover:text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
          >
            <LogOut className="w-4 h-4" />
            Sair
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-2 mt-5 sm:mt-6 border-b border-[#232A3B] pb-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('produtos');
            setFeedback('');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'produtos'
              ? 'bg-[#0050C8] text-white'
              : 'text-[#98A2B8] hover:text-white hover:bg-[#10141E]'
          }`}
        >
          <Package className="w-4 h-4" />
          Produtos
          <span className="font-mono tabular-nums text-[11px] opacity-85">({stats.total})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('pedidos');
            setFeedback('');
            void loadOrders();
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'pedidos'
              ? 'bg-[#0050C8] text-white'
              : 'text-[#98A2B8] hover:text-white hover:bg-[#10141E]'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          Pedidos
          <span className="font-mono tabular-nums text-[11px] opacity-85">
            ({orderStats.novos > 0 ? `${orderStats.novos} novos` : orderStats.total})
          </span>
        </button>
      </div>

      {/* Feedback banners */}
      {feedback && (
        <div className="mt-5 rounded-lg border border-[#2E7CF6]/45 bg-[#003791]/25 px-4 py-3 text-xs sm:text-sm text-[#DCE8FF]">
          {feedback}
        </div>
      )}
      {errorMsg && activeTab === 'produtos' && (
        <div className="mt-5 rounded-lg border border-[#B91C1C]/60 bg-[#450A0A]/40 px-4 py-3 text-xs sm:text-sm text-[#FECACA]">
          {errorMsg}
        </div>
      )}
      {ordersError && activeTab === 'pedidos' && (
        <div className="mt-5 rounded-lg border border-[#B91C1C]/60 bg-[#450A0A]/40 px-4 py-3 text-xs sm:text-sm text-[#FECACA]">
          {ordersError}
        </div>
      )}

      {activeTab === 'produtos' ? (
        <>
          {/* Clean KPI strip */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-5 my-5 sm:my-8">
            <div className="border border-[#232A3B] bg-[#0D121C] rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#98A2B8] mb-1 sm:mb-2 truncate">Jogos</p>
              <p className="font-mono tabular-nums text-xl sm:text-3xl font-semibold text-white">{stats.total}</p>
            </div>
            <div className="border border-[#232A3B] bg-[#0D121C] rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#98A2B8] mb-1 sm:mb-2 truncate">Ativos</p>
              <p className="font-mono tabular-nums text-xl sm:text-3xl font-semibold text-white">{stats.available}</p>
            </div>
            <div className="border border-[#232A3B] bg-[#0D121C] rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#98A2B8] mb-1 sm:mb-2 truncate">Estoque</p>
              <p className="font-mono tabular-nums text-xl sm:text-3xl font-semibold text-white">{stats.totalStock}</p>
            </div>
          </div>

          {/* Demo management notice */}
          {(usingLocalDemos || demoCountInDb > 0) && (
            <div className="mb-8 rounded-xl border border-[#232A3B] bg-[#10141E] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Database className="w-5 h-5 text-[#2E7CF6] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-white">
                    {usingLocalDemos
                      ? 'Exemplos de demonstração ativos na vitrine'
                      : `${demoCountInDb} exemplo(s) de demonstração salvos no banco`}
                  </p>
                  <p className="text-xs text-[#98A2B8] mt-1">
                    Você pode importar os exemplos para editá-los no banco ou removê-los definitivamente da loja.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {usingLocalDemos && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleImportDemos}
                    className="px-3.5 py-2 rounded-lg border border-[#2E7CF6]/60 text-xs font-medium text-white hover:bg-[#003791]/40 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Importar para editar
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRemoveDemos}
                  className="px-3.5 py-2 rounded-lg border border-[#232A3B] bg-[#06070B] hover:border-[#B91C1C]/70 text-xs font-medium text-[#C0C8D8] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  Remover exemplos
                </button>
              </div>
            </div>
          )}

          {/* Search Bar */}
          <div className="relative max-w-md mb-6">
            <Search className="w-4 h-4 text-[#98A2B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código, nome ou categoria..."
              aria-label="Pesquisar produtos no painel"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#0D121C] border border-[#232A3B] text-sm text-white placeholder:text-[#98A2B8] focus:border-[#2E7CF6] outline-none"
            />
          </div>

          {/* Mobile Card List (< md) */}
          <div className="md:hidden space-y-3">
            {filtered.length === 0 ? (
              <div className="border border-[#232A3B] bg-[#0D121C] rounded-xl px-5 py-10 text-center text-xs text-[#98A2B8]">
                Nenhum jogo encontrado. Toque em &ldquo;Novo jogo&rdquo; para cadastrar.
              </div>
            ) : (
              filtered.map((game) => {
                const code = game.code || deriveFallbackProductCode(game.id);
                return (
                  <div
                    key={`mob-${game.id}`}
                    className="border border-[#232A3B] bg-[#0D121C] rounded-xl p-3.5 space-y-3"
                  >
                    <div className="flex gap-3">
                      <AdminCoverThumb game={game} />
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-mono text-[#2E7CF6] mb-0.5">{code}</p>
                        <p className="text-sm font-semibold text-white truncate">{game.name}</p>
                        <p className="text-[11px] text-[#98A2B8] mt-0.5 truncate">
                          {CATEGORY_LABELS[game.category]}
                          {game.isFeatured ? ' · Destaque' : ''}
                          {game.isNewRelease ? ' · Lançamento' : ''}
                          {game.isDemo ? ' · Exemplo' : ''}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-2">
                          <span className="font-mono tabular-nums text-sm font-semibold text-white">
                            {formatBRL(game.price)}
                          </span>
                          <span className="text-[11px] text-[#C0C8D8]">
                            {game.status === 'disponivel' && game.stock > 0
                              ? `Estoque: ${game.stock}`
                              : 'Indisponível'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-[#232A3B]/70">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGame(game);
                          setModalOpen(true);
                        }}
                        className="flex items-center justify-center gap-1.5 py-2 rounded-lg border border-[#232A3B] bg-[#10141E] text-xs font-medium text-[#E8ECF4] cursor-pointer min-h-[38px]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar
                      </button>
                      {confirmDeleteId === game.id ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteGame(game)}
                          className="flex items-center justify-center py-2 rounded-lg bg-[#991B1B] text-xs font-semibold text-white cursor-pointer min-h-[38px]"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(game.id)}
                          className="flex items-center justify-center gap-1.5 py-2 rounded-lg border border-[#232A3B] bg-[#06070B] text-xs font-medium text-[#98A2B8] cursor-pointer min-h-[38px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Excluir
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Products Table (md+) */}
          <div className="hidden md:block border border-[#232A3B] bg-[#0D121C] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#232A3B] text-xs font-medium text-[#98A2B8]">
                    <th className="px-5 py-3.5">Código</th>
                    <th className="px-4 py-3.5">Produto</th>
                    <th className="px-4 py-3.5">Categoria</th>
                    <th className="px-4 py-3.5 text-right">Preço</th>
                    <th className="px-4 py-3.5 text-right">Estoque</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232A3B]/70 text-sm">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-[#98A2B8]">
                        Nenhum jogo encontrado. Clique em &ldquo;Novo jogo&rdquo; para cadastrar seu primeiro título físico de PlayStation 2.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((game) => {
                      const code = game.code || deriveFallbackProductCode(game.id);
                      return (
                        <tr key={game.id} className="hover:bg-[#10141E]/80 transition-colors">
                          <td className="px-5 py-4 font-mono text-xs text-[#C0C8D8] whitespace-nowrap">
                            {code}
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-3.5">
                              <AdminCoverThumb game={game} />
                              <div className="min-w-0">
                                <p className="font-medium text-white truncate max-w-[260px]">
                                  {game.name}
                                </p>
                                <p className="text-xs text-[#98A2B8] mt-0.5">
                                  {game.platform}
                                  {game.isFeatured ? ' · Destaque' : ''}
                                  {game.isNewRelease ? ' · Lançamento' : ''}
                                  {game.isDemo ? ' · Exemplo' : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4 text-[#C0C8D8] whitespace-nowrap">
                            {CATEGORY_LABELS[game.category]}
                          </td>
                          <td className="px-4 py-4 text-right font-mono tabular-nums text-white whitespace-nowrap">
                            {formatBRL(game.price)}
                          </td>
                          <td className="px-4 py-4 text-right font-mono tabular-nums text-[#C0C8D8] whitespace-nowrap">
                            {game.stock}
                          </td>
                          <td className="px-4 py-4 text-xs whitespace-nowrap text-[#C0C8D8]">
                            {game.status === 'disponivel' && game.stock > 0 ? 'Disponível' : 'Indisponível'}
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGame(game);
                                  setModalOpen(true);
                                }}
                                aria-label={`Editar ${game.name}`}
                                className="p-2 rounded-lg border border-[#232A3B] text-[#C0C8D8] hover:text-white hover:border-[#2E7CF6] transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteId === game.id ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDeleteGame(game)}
                                  className="px-3 py-1.5 rounded-lg bg-[#991B1B] hover:bg-[#DC2626] text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  Confirmar
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(game.id)}
                                  aria-label={`Excluir ${game.name}`}
                                  className="p-2 rounded-lg border border-[#232A3B] text-[#98A2B8] hover:text-[#FCA5A5] hover:border-[#991B1B] transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Orders KPI Strip */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-5 my-5 sm:my-8">
            <div className="border border-[#232A3B] bg-[#0D121C] rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#98A2B8] mb-1 sm:mb-2 truncate">Pedidos</p>
              <p className="font-mono tabular-nums text-xl sm:text-3xl font-semibold text-white">{orderStats.total}</p>
            </div>
            <div className="border border-[#232A3B] bg-[#0D121C] rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#98A2B8] mb-1 sm:mb-2 truncate">Novos</p>
              <p className="font-mono tabular-nums text-xl sm:text-3xl font-semibold text-[#2E7CF6]">{orderStats.novos}</p>
            </div>
            <div className="border border-[#232A3B] bg-[#0D121C] rounded-xl p-3 sm:p-5">
              <p className="text-[11px] sm:text-xs text-[#98A2B8] mb-1 sm:mb-2 truncate">Volume</p>
              <p className="font-mono tabular-nums text-sm sm:text-2xl font-semibold text-white truncate">
                {formatBRL(orderStats.totalValue)}
              </p>
            </div>
          </div>

          {/* Orders Search */}
          <div className="relative max-w-md mb-6">
            <Search className="w-4 h-4 text-[#98A2B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Buscar por nº do pedido, código ou jogo..."
              aria-label="Pesquisar pedidos"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#0D121C] border border-[#232A3B] text-sm text-white placeholder:text-[#98A2B8] focus:border-[#2E7CF6] outline-none"
            />
          </div>

          {ordersLoading ? (
            <div className="border border-[#232A3B] bg-[#0D121C] rounded-xl px-6 py-12 text-center text-sm text-[#98A2B8]">
              Carregando pedidos...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="border border-[#232A3B] bg-[#0D121C] rounded-xl px-6 py-12 text-center text-sm text-[#98A2B8]">
              Nenhum pedido registrado ainda. Quando alguém clicar em pedir no WhatsApp, ele aparecerá aqui com número e códigos dos produtos.
            </div>
          ) : (
            <>
              {/* Mobile Order Cards */}
              <div className="md:hidden space-y-3">
                {filteredOrders.map((order) => (
                  <div
                    key={`mob-ord-${order.id}`}
                    className="border border-[#232A3B] bg-[#0D121C] rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-sm font-semibold text-white">
                          #{order.orderNumber}
                        </p>
                        <p className="text-[11px] text-[#98A2B8] mt-0.5">
                          {formatOrderDate(order.createdAtMs)} ·{' '}
                          {order.source === 'carrinho' ? 'Carrinho' : 'Produto'}
                        </p>
                      </div>
                      <p className="font-mono tabular-nums text-sm font-semibold text-white shrink-0">
                        {formatBRL(order.finalTotal)}
                      </p>
                    </div>

                    <div className="space-y-1 text-xs text-[#C0C8D8] border-t border-[#232A3B]/70 pt-2.5">
                      {order.items.map((item, idx) => (
                        <p key={`${order.id}-${idx}`} className="leading-snug">
                          <span className="font-mono text-[#2E7CF6]">{item.code}</span>{' '}
                          {item.name} · {item.quantity}x ({formatBRL(item.subtotal)})
                        </p>
                      ))}
                      {order.discount > 0 && (
                        <p className="text-[11px] text-[#98A2B8]">
                          Desconto combo: -{formatBRL(order.discount)}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-[#232A3B]/70">
                      <select
                        value={order.status}
                        aria-label={`Status do pedido ${order.orderNumber}`}
                        onChange={(e) =>
                          void handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                        }
                        className="flex-1 px-3 py-2 rounded-lg bg-[#06070B] border border-[#232A3B] text-xs text-white focus:border-[#2E7CF6] outline-none"
                      >
                        {ORDER_STATUS_ORDER.map((st) => (
                          <option key={st} value={st}>
                            {ORDER_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                      {confirmDeleteOrderId === order.id ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteOrder(order)}
                          className="px-3 py-2 rounded-lg bg-[#991B1B] text-xs font-semibold text-white cursor-pointer"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOrderId(order.id)}
                          aria-label={`Excluir pedido ${order.orderNumber}`}
                          className="p-2 rounded-lg border border-[#232A3B] bg-[#06070B] text-[#98A2B8] hover:text-white cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Orders Table */}
              <div className="hidden md:block border border-[#232A3B] bg-[#0D121C] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#232A3B] text-xs font-medium text-[#98A2B8]">
                        <th className="px-5 py-3.5">Nº do Pedido</th>
                        <th className="px-4 py-3.5">Data</th>
                        <th className="px-4 py-3.5">Origem</th>
                        <th className="px-4 py-3.5">Itens</th>
                        <th className="px-4 py-3.5 text-right">Total</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-5 py-3.5 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#232A3B]/70 text-sm">
                      {filteredOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-[#10141E]/80 transition-colors align-top">
                          <td className="px-5 py-4 font-mono text-xs font-semibold text-white whitespace-nowrap">
                            #{order.orderNumber}
                          </td>
                          <td className="px-4 py-4 text-xs text-[#98A2B8] whitespace-nowrap font-mono tabular-nums">
                            {formatOrderDate(order.createdAtMs)}
                          </td>
                          <td className="px-4 py-4 text-xs text-[#C0C8D8] whitespace-nowrap">
                            {order.source === 'carrinho' ? 'Carrinho' : 'Produto'}
                          </td>
                          <td className="px-4 py-4 text-xs text-[#C0C8D8] max-w-[340px]">
                            <div className="space-y-1">
                              {order.items.map((item, idx) => (
                                <p key={`${order.id}-desk-${idx}`}>
                                  <span className="font-mono text-[#2E7CF6]">{item.code}</span>{' '}
                                  {item.name} · {item.quantity}x
                                </p>
                              ))}
                              {order.discount > 0 && (
                                <p className="text-[11px] text-[#98A2B8]">
                                  Desconto combo: -{formatBRL(order.discount)}
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-4 text-right font-mono tabular-nums text-white whitespace-nowrap">
                            {formatBRL(order.finalTotal)}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <select
                              value={order.status}
                              aria-label={`Status do pedido ${order.orderNumber}`}
                              onChange={(e) =>
                                void handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#06070B] border border-[#232A3B] text-xs text-white focus:border-[#2E7CF6] outline-none cursor-pointer"
                            >
                              {ORDER_STATUS_ORDER.map((st) => (
                                <option key={st} value={st}>
                                  {ORDER_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            {confirmDeleteOrderId === order.id ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDeleteOrder(order)}
                                className="px-3 py-1.5 rounded-lg bg-[#991B1B] hover:bg-[#DC2626] text-xs font-medium text-white transition-colors cursor-pointer"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOrderId(order.id)}
                                aria-label={`Excluir pedido ${order.orderNumber}`}
                                className="p-2 rounded-lg border border-[#232A3B] text-[#98A2B8] hover:text-[#FCA5A5] hover:border-[#991B1B] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      <GameFormModal
        open={modalOpen}
        editingGame={editingGame}
        onClose={() => {
          setModalOpen(false);
          setEditingGame(null);
        }}
        onSubmit={handleSaveGame}
      />
    </main>
  );
}
