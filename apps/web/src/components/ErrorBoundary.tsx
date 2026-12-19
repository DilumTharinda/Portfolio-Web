import { attemptChunkErrorReload, isChunkLoadError } from "@/lib/chunkRecovery";
import { cn } from "@/lib/utils";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  reloading: boolean;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, reloading: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, reloading: false };
  }

  componentDidCatch(error: Error) {
    if (isChunkLoadError(error) && attemptChunkErrorReload()) {
      this.setState({ reloading: true });
    }
  }

  render() {
    if (this.state.reloading) {
      return (
        <div className="flex items-center justify-center min-h-screen p-8 bg-background text-foreground">
          <div className="flex flex-col items-center gap-3 text-center">
            <RotateCcw size={32} className="animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Refreshing to load the latest version...
            </p>
          </div>
        </div>
      );
    }

    if (this.state.hasError) {
      const chunkError = isChunkLoadError(this.state.error);

      return (
        <div className="flex items-center justify-center min-h-screen p-8 bg-background text-foreground">
          <div className="flex flex-col items-center w-full max-w-2xl p-8 text-center">
            <AlertTriangle
              size={48}
              className="text-destructive mb-6 flex-shrink-0"
            />

            <h2 className="text-xl font-semibold text-foreground mb-3">
              {chunkError
                ? "A newer version of this page is available."
                : "An unexpected error occurred."}
            </h2>

            {chunkError ? (
              <p className="text-sm text-muted-foreground mb-6 max-w-md">
                The page could not load an updated script file—usually after a fresh
                deployment or a brief connection drop. Reload to fetch the latest assets.
              </p>
            ) : (
              <div className="p-4 w-full rounded bg-muted overflow-auto mb-6 text-left">
                <pre className="text-sm text-muted-foreground whitespace-break-spaces">
                  {this.state.error?.stack || this.state.error?.message}
                </pre>
              </div>
            )}

            <button
              onClick={() => window.location.reload()}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-lg",
                "bg-primary text-primary-foreground",
                "hover:opacity-90 cursor-pointer"
              )}
            >
              <RotateCcw size={16} />
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
