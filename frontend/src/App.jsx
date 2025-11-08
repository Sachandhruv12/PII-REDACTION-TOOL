import React, { useState } from 'react';
import UploadBox from './components/UploadBox';
import RedactionOptions, { OCRToggle } from './components/RedactionOptions';
import StatusMessage from './components/StatusMessage';
import './styles.css';

export default function App() {
  const [fileId, setFileId] = useState(null);
  const [filename, setFilename] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ text: '', type: 'info' });
  const [selectedTypes, setSelectedTypes] = useState([]);
  const [useOCR, setUseOCR] = useState(false);

  const uploadFile = async (file) => {
    const form = new FormData();
    form.append('file', file);

    try {
      setMessage({ text: 'Uploading...', type: 'info' });
      const res = await fetch('http://localhost:8000/upload', {
        method: 'POST',
        body: form
      });

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`Server error: ${res.status} - ${errorText}`);
      }

      const data = await res.json();

      if (data.success && data.file_id) {
        setFileId(data.file_id);
        setFilename(data.filename);
        setMessage({ text: 'File uploaded successfully! ✅', type: 'success' });
      } else {
        setMessage({ text: 'Upload failed ❌', type: 'error' });
      }
    } catch (error) {
      console.error('Upload error:', error);
      if (error.message.includes('Failed to fetch') || error.message.includes('CORS')) {
        setMessage({ text: 'Cannot connect to server. Make sure backend is running on port 8000', type: 'error' });
      } else {
        setMessage({ text: `Error: ${error.message}`, type: 'error' });
      }
    } finally {
      setTimeout(() => setMessage({ text: '', type: 'info' }), 5000);
    }
  };

  const redact = async () => {
    if (!fileId) {
      setMessage({ text: 'Please upload a PDF first', type: 'warning' });
      return;
    }

    if (selectedTypes.length === 0) {
      setMessage({ text: 'Please select at least one data type to redact', type: 'warning' });
      return;
    }

    setLoading(true);
    const messageText = useOCR 
      ? 'Processing scanned PDF with OCR... This may take several minutes' 
      : 'Redacting PDF... This may take a moment';
    setMessage({ text: messageText, type: 'info' });

    try {
      const res = await fetch('http://localhost:8000/redact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          file_id: fileId,
          redact_types: selectedTypes,
          use_ocr: useOCR
        })
      });

      if (!res.ok) {
        let errorMessage = 'Redaction failed';
        try {
          const error = await res.json();
          errorMessage = error.error || errorMessage;
        } catch (e) {
          errorMessage = `Server error: ${res.status}`;
        }
        throw new Error(errorMessage);
      }

      // Download the file
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `redacted_${filename || 'document'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      setMessage({ text: 'Redaction complete! Download started. ✅', type: 'success' });
    } catch (error) {
      console.error('Redaction error:', error);
      setMessage({ text: `Error: ${error.message}`, type: 'error' });
    } finally {
      setLoading(false);
      setTimeout(() => setMessage({ text: '', type: 'info' }), 5000);
    }
  };

  const removeUpload = () => {
    setFileId(null);
    setFilename('');
    setMessage({ text: 'File removed', type: 'info' });
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="header-content">
          <h1 className="app-title">
            <span className="icon">🔒</span>
            SafeText AI
          </h1>
          <p className="app-subtitle">Intelligent PII Redaction with AI</p>
        </div>
      </header>

      <main className="app-main">
        <div className="content-wrapper">
          <div className="card upload-card">
            <h2 className="card-title">Upload Document</h2>
            <UploadBox
              onUpload={uploadFile}
              filename={filename}
              onRemove={removeUpload}
              disabled={loading}
            />
          </div>

          {fileId && (
            <div className="card options-card">
              <h2 className="card-title">Redaction Options</h2>
              <RedactionOptions
                selectedTypes={selectedTypes}
                onSelectionChange={setSelectedTypes}
                disabled={loading}
              />
              <OCRToggle
                useOCR={useOCR}
                onToggle={setUseOCR}
                disabled={loading}
              />
              <button
                className="btn-primary"
                onClick={redact}
                disabled={loading || selectedTypes.length === 0}
              >
                {loading ? (
                  <>
                    <span className="spinner"></span>
                    {useOCR ? 'Processing with OCR...' : 'Processing...'}
                  </>
                ) : (
                  <>
                    <span>🔍</span>
                    Redact & Download PDF
                  </>
                )}
              </button>
            </div>
          )}

          <StatusMessage message={message} />
        </div>
      </main>

      <footer className="app-footer">
        <p>Made with ❤️ by Dhruv | Powered by OpenAI</p>
      </footer>
    </div>
  );
}
