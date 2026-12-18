import React from 'react';
import Button from './UI/Button';

// If a page crashes, show a way out instead of a blank screen
class ErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="title">This page stopped working</h1>
        <p className="mt-3 text-muted">Your cart and wishlist are safe. Reload the page, or go back to the home page.</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Button onClick={() => window.location.reload()}>Reload page</Button>
          <Button variant="secondary" onClick={() => window.location.assign('/')}>Go to home page</Button>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
