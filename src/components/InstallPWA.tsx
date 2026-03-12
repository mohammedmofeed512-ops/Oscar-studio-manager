import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function InstallPWA() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const dismissed = localStorage.getItem('pwa-banner-dismissed');
    if (dismissed) return;

    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !(window.navigator as any).standalone;
    setIsIOS(ios);

    if (ios) {
      setShowBanner(true);
      return;
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowBanner(true);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setShowBanner(false);
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    setShowBanner(false);
    setShowIOSGuide(false);
    localStorage.setItem('pwa-banner-dismissed', '1');
  };

  if (!showBanner) return null;

  if (isIOS) {
    return (
      <div className="fixed bottom-4 left-4 right-4 z-50" dir="rtl">
        {showIOSGuide ? (
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 p-5">
            <div className="flex items-start justify-between mb-3">
              <h3 className="font-bold text-gray-900 text-lg">تثبيت التطبيق على iPhone</h3>
              <button onClick={handleDismiss} className="p-1 text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <ol className="space-y-3 text-sm text-gray-700">
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 bg-indigo-600 text-white rounded-full flex items-center justify-center text-xs font-bold">1</span>
                <span>اضغط على زر <strong>المشاركة</strong> في شريط Safari (الأيقونة ذات السهم للأعلى)</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 bg-indigo-600 text-white rounded-full flex items-center justify-center text-xs font-bold">2</span>
                <span>اختر <strong>"أضف إلى الشاشة الرئيسية"</strong> من القائمة</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 bg-indigo-600 text-white rounded-full flex items-center justify-center text-xs font-bold">3</span>
                <span>اضغط <strong>"إضافة"</strong> — سيظهر التطبيق على شاشتك الرئيسية</span>
              </li>
            </ol>
          </div>
        ) : (
          <div className="bg-indigo-600 rounded-2xl shadow-2xl p-4 flex items-center gap-4">
            <img src="/icons/icon-72x72.png" alt="Oscar" className="w-12 h-12 rounded-xl flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-white font-bold text-sm">ثبّت التطبيق على موبايلك!</p>
              <p className="text-indigo-200 text-xs">وصول سريع من شاشتك الرئيسية</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowIOSGuide(true)}
                className="px-3 py-1.5 bg-white text-indigo-600 rounded-lg text-xs font-bold hover:bg-indigo-50"
              >
                كيف؟
              </button>
              <button onClick={handleDismiss} className="p-1.5 text-indigo-200 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50" dir="rtl">
      <div className="bg-indigo-600 rounded-2xl shadow-2xl p-4 flex items-center gap-4">
        <img src="/icons/icon-72x72.png" alt="Oscar" className="w-12 h-12 rounded-xl flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-white font-bold text-sm">ثبّت التطبيق على موبايلك!</p>
          <p className="text-indigo-200 text-xs">وصول سريع بدون فتح المتصفح</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleInstall}
            className="flex items-center gap-1 px-3 py-1.5 bg-white text-indigo-600 rounded-lg text-xs font-bold hover:bg-indigo-50"
          >
            <Download className="w-3.5 h-3.5" />
            تثبيت
          </button>
          <button onClick={handleDismiss} className="p-1.5 text-indigo-200 hover:text-white"><X className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
}
