import { Component, type ErrorInfo, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { reportClientError } from "@/lib/error-reporting";

type Props = {
  children: ReactNode;
};

type State = {
  hasError: boolean;
};

export class AppErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
  };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    reportClientError({
      context: {
        component_stack: errorInfo.componentStack,
      },
      error,
      tags: { type: "react.error_boundary" },
      title: "React render crash",
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">Er ging iets mis</h1>
            <p className="max-w-md text-sm text-muted-foreground">
              Deze fout is automatisch gelogd. Vernieuw de pagina of keer straks even terug.
            </p>
          </div>
          <Button onClick={() => window.location.reload()}>Pagina vernieuwen</Button>
        </div>
      );
    }

    return this.props.children;
  }
}
