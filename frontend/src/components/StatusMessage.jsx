import React from 'react';

export default function StatusMessage({ message }) {
  if (!message || !message.text) return null;

  const typeClass = `status-message status-${message.type}`;

  return (
    <div className={typeClass}>
      <span className="status-icon">
        {message.type === 'success' && '✅'}
        {message.type === 'error' && '❌'}
        {message.type === 'warning' && '⚠️'}
        {message.type === 'info' && 'ℹ️'}
      </span>
      <span className="status-text">{message.text}</span>
    </div>
  );
}

