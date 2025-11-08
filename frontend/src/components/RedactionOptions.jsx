import React, { useState } from 'react';

const REDACTION_TYPES = [
  { id: 'email', label: 'Email Addresses', icon: '📧', description: 'Redact email addresses' },
  { id: 'phone', label: 'Phone Numbers', icon: '📱', description: 'Redact phone numbers' },
  { id: 'name', label: 'Names', icon: '👤', description: 'Redact personal names (not institutions)' },
  { id: 'address', label: 'Addresses', icon: '📍', description: 'Redact physical addresses' },
  { id: 'id', label: 'ID Numbers', icon: '🆔', description: 'Redact government IDs (PAN, Aadhaar, SSN, etc.)' }
];

export default function RedactionOptions({ selectedTypes, onSelectionChange, disabled }) {
  const [isOpen, setIsOpen] = useState(false);

  const toggleType = (typeId) => {
    if (disabled) return;
    
    if (selectedTypes.includes(typeId)) {
      onSelectionChange(selectedTypes.filter(id => id !== typeId));
    } else {
      onSelectionChange([...selectedTypes, typeId]);
    }
  };

  const getSelectedLabel = () => {
    if (selectedTypes.length === 0) {
      return 'Select data types to redact';
    }
    if (selectedTypes.length === REDACTION_TYPES.length) {
      return 'All types selected';
    }
    return `${selectedTypes.length} type${selectedTypes.length > 1 ? 's' : ''} selected`;
  };

  return (
    <div className="redaction-options">
      <div className="dropdown-container">
        <button
          className={`dropdown-toggle ${isOpen ? 'open' : ''} ${disabled ? 'disabled' : ''}`}
          onClick={() => !disabled && setIsOpen(!isOpen)}
          disabled={disabled}
        >
          <span className="dropdown-label">{getSelectedLabel()}</span>
          <span className="dropdown-arrow">{isOpen ? '▲' : '▼'}</span>
        </button>

        {isOpen && (
          <div className="dropdown-menu">
            {REDACTION_TYPES.map((type) => (
              <label
                key={type.id}
                className={`dropdown-item ${selectedTypes.includes(type.id) ? 'selected' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={selectedTypes.includes(type.id)}
                  onChange={() => toggleType(type.id)}
                  disabled={disabled}
                />
                <span className="item-icon">{type.icon}</span>
                <div className="item-content">
                  <span className="item-label">{type.label}</span>
                  <span className="item-description">{type.description}</span>
                </div>
              </label>
            ))}
          </div>
        )}
      </div>

      {selectedTypes.length > 0 && (
        <div className="selected-badges">
          {selectedTypes.map((typeId) => {
            const type = REDACTION_TYPES.find(t => t.id === typeId);
            return (
              <span key={typeId} className="badge">
                {type?.icon} {type?.label}
                <button
                  className="badge-remove"
                  onClick={() => toggleType(typeId)}
                  disabled={disabled}
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div className="info-box">
        <p className="info-text">
          <strong>💡 Smart Redaction:</strong> Our AI uses your prompt.txt file to intelligently 
          avoid redacting institution names, project names, and company names. Only personal 
          information will be redacted.
        </p>
      </div>
    </div>
  );
}

export function OCRToggle({ useOCR, onToggle, disabled }) {
  return (
    <div className="ocr-toggle-container">
      <label className="ocr-toggle-label">
        <input
          type="checkbox"
          checked={useOCR}
          onChange={(e) => onToggle(e.target.checked)}
          disabled={disabled}
        />
        <span className="ocr-toggle-text">
          <span className="ocr-icon">🔍</span>
          Use OCR (for scanned PDFs)
        </span>
        <span className="ocr-hint">Enable this if your PDF is scanned or image-based</span>
      </label>
    </div>
  );
}

