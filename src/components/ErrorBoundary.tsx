import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Ocorreu um erro inesperado.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught error in [OSG] Old School Games:', error, info);
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#06070B] text-[#E8ECF4] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-[#232A3B] bg-[#10141E] rounded-xl p-8 text-center">
            <p className="font-display text-sm tracking-wider uppercase text-[#2E7CF6] mb-3">
              [OSG] Old School Games
            </p>
            <h1 className="font-display text-2xl font-semibold text-white mb-3">
              Não foi possível carregar esta seção
            </h1>
            <p className="text-sm text-[#98A2B8] leading-relaxed mb-6">
              Algo interrompeu a renderização da loja. Tente recarregar a página para continuar navegando.
            </p>
            {this.state.errorMessage && (
              <p className="text-xs font-mono text-[#98A2B8]/80 bg-[#06070B] border border-[#232A3B] rounded-lg p-3 mb-6 break-words text-left max-h-28 overflow-auto">
                {this.state.errorMessage.slice(0, 240)}
              </p>
            )}
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0050C8] hover:bg-[#2E7CF6] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              Recarregar loja
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
