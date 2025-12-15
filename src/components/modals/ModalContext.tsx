import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { ConfirmModal } from './ConfirmModal';
import { Modal } from './Modal';

interface ModalContextType {
  showConfirm: (options: ConfirmOptions) => Promise<boolean>;
  showAlert: (message: string, title?: string, variant?: 'success' | 'error' | 'info') => void;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'primary' | 'danger' | 'success';
}

interface AlertConfig {
  message: string;
  title?: string;
  variant?: 'success' | 'error' | 'info';
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export const ModalProvider = ({ children }: { children: ReactNode }) => {
  const [confirmConfig, setConfirmConfig] = useState<ConfirmOptions | null>(null);
  const [resolveConfirm, setResolveConfirm] = useState<((value: boolean) => void) | null>(null);
  const [alertConfig, setAlertConfig] = useState<AlertConfig | null>(null);

  const showConfirm = (options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmConfig(options);
      setResolveConfirm(() => resolve);
    });
  };

  const handleConfirm = () => {
    if (resolveConfirm) resolveConfirm(true);
    setConfirmConfig(null);
    setResolveConfirm(null);
  };

  const handleCancel = () => {
    if (resolveConfirm) resolveConfirm(false);
    setConfirmConfig(null);
    setResolveConfirm(null);
  };

  const showAlert = (message: string, title?: string, variant: 'success' | 'error' | 'info' = 'info') => {
    setAlertConfig({ message, title, variant });
  };

  const handleAlertClose = () => {
    setAlertConfig(null);
  };

  
  return (
    <ModalContext.Provider value={{ showConfirm, showAlert }}>
      {children}
      
      {confirmConfig && (
        <ConfirmModal
          isOpen={true}
          onClose={handleCancel}
          onConfirm={handleConfirm}
          title={confirmConfig.title}
          message={confirmConfig.message}
          confirmText={confirmConfig.confirmText}
          cancelText={confirmConfig.cancelText}
          confirmVariant={confirmConfig.variant}
        />
      )}

      {alertConfig && (
        <Modal isOpen={true} onClose={handleAlertClose} size="sm" showCloseButton={false}>
          <div className="text-center">
            {alertConfig.title && (
              <h3 className="text-lg font-semibold mb-3">{alertConfig.title}</h3>
            )}
            <p className="text-gray-700 mb-6 whitespace-pre-line">{alertConfig.message}</p>
            <button
              onClick={handleAlertClose}
              className="px-6 py-2 bg-rose-500 text-white rounded-lg hover:bg-rose-600 transition-colors"
            >
              Aceptar
            </button>
          </div>
        </Modal>
      )}
    </ModalContext.Provider>
  );
};

export const useModal = () => {
  const context = useContext(ModalContext);
  if (!context) throw new Error('useModal must be used within ModalProvider');
  return context;
};