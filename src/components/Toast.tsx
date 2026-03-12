import React, { useEffect } from 'react';
import { CheckCircle, XCircle, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ToastProps {
  message: string;
  type: 'success' | 'error';
  onClose: () => void;
}

export default function Toast({ message, type, onClose }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, 3000);

    return () => clearTimeout(timer);
  }, [onClose]);

  const isSuccess = type === 'success';

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 50, x: '-50%' }}
        animate={{ opacity: 1, y: 0, x: '-50%' }}
        exit={{ opacity: 0, y: 20, x: '-50%' }}
        style={{
          position: 'fixed',
          bottom: '1rem',
          left: '50%',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          padding: '0.75rem 1rem',
          borderRadius: '0.75rem',
          minWidth: '300px',
          maxWidth: '90vw',
          boxShadow: '0 10px 40px rgba(0,0,0,0.35)',
          backgroundColor: isSuccess ? '#16a34a' : '#dc2626',
          color: '#ffffff',
          border: `1px solid ${isSuccess ? '#15803d' : '#b91c1c'}`,
        }}
      >
        {isSuccess ? (
          <CheckCircle style={{ width: '1.25rem', height: '1.25rem', color: '#bbf7d0', flexShrink: 0 }} />
        ) : (
          <XCircle style={{ width: '1.25rem', height: '1.25rem', color: '#fecaca', flexShrink: 0 }} />
        )}
        <p style={{ fontSize: '0.875rem', fontWeight: 600, flex: 1, color: '#ffffff', margin: 0 }}>
          {message}
        </p>
        <button
          onClick={onClose}
          style={{ color: 'rgba(255,255,255,0.75)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, lineHeight: 1, display: 'flex' }}
        >
          <X style={{ width: '1rem', height: '1rem' }} />
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
