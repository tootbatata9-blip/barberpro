import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  info: string | null;
}

// Without this, any error thrown while rendering (a bad value coming back
// from SQLite, a bug in a component, etc.) unmounts the entire React tree
// and leaves nothing behind but the window's plain background color — a
// silent black screen with zero clue about what went wrong. This catches
// that and shows the actual error message + stack instead, so the problem
// can be diagnosed instead of guessed at.
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, info: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Render crash caught by ErrorBoundary:', error, info.componentStack);
    this.setState({ info: info.componentStack ?? null });
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            height: '100vh',
            width: '100vw',
            background: '#101216',
            color: '#eef0f3',
            fontFamily: "'Inter', system-ui, sans-serif",
            padding: 24,
            overflow: 'auto',
            boxSizing: 'border-box',
          }}
        >
          <h1 style={{ color: '#e0554f', fontSize: 20, marginBottom: 8 }}>
            حدث خطأ منع تشغيل البرنامج
          </h1>
          <p style={{ marginBottom: 16, color: '#b7bcc4' }}>
            انسخ الرسالة أدناه وأرسلها للمطوّر — هذا هو السبب الحقيقي للشاشة السوداء.
          </p>
          <pre
            style={{
              background: '#1a1d23',
              padding: 16,
              borderRadius: 8,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontSize: 13,
              lineHeight: 1.5,
              direction: 'ltr',
              textAlign: 'left',
            }}
          >
            {this.state.error.message}
            {'\n\n'}
            {this.state.error.stack}
            {this.state.info ? '\n\nComponent stack:' + this.state.info : ''}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}
