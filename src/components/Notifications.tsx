import React, { useState, useEffect } from 'react';
import { Trophy, X, GraduationCap, Banknote, Star } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { motion, AnimatePresence } from 'motion/react';

export default function Notifications() {
  const { role, userId } = useAuth();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [visible, setVisible] = useState(true);
  const [lastSeenId, setLastSeenId] = useState<number | null>(null);

  useEffect(() => {
    if (role === 'partner' || role === 'admin') return;

    const fetchNotifications = async () => {
      const targetGroup = role === 'trainee' ? 'trainees' : 'team';
      try {
        const res = await fetch(`/api/notifications?target_group=${targetGroup}&limit=1&exclude_user_id=${userId}`);
        if (res.ok) {
          const data = await res.json();
          if (data.length > 0) {
            const latest = data[0];
            const isRecent = new Date(latest.created_at).getTime() > Date.now() - 24 * 60 * 60 * 1000;
            if (isRecent && latest.id !== lastSeenId) {
              setNotifications(data);
              setVisible(true);
            }
          }
        }
      } catch (error) {
        console.error('Error fetching notifications:', error);
      }
    };

    fetchNotifications();
    // every minute, and only while the app is on screen
    const interval = setInterval(() => { if (document.visibilityState === 'visible') fetchNotifications(); }, 60000);
    const onShow = () => { if (document.visibilityState === 'visible') fetchNotifications(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', onShow); };
  }, [role, userId, lastSeenId]);

  const handleClose = () => {
    setVisible(false);
    if (notifications.length > 0) {
      setLastSeenId(notifications[0].id);
    }
  };

  if (!visible || notifications.length === 0) return null;

  const latest = notifications[0];
  const isPromotion = latest.type === 'promotion';
  const isDisbursement = latest.message?.includes('تم صرف');

  const config = isPromotion
    ? {
        bg: 'linear-gradient(135deg, #4c1d95 0%, #6d28d9 50%, #7c3aed 100%)',
        border: 'rgba(167,139,250,0.4)',
        iconBg: 'linear-gradient(135deg, #7c3aed, #a855f7)',
        iconShadow: '0 4px 12px rgba(139,92,246,0.5)',
        icon: <GraduationCap style={{ width: '1.25rem', height: '1.25rem', color: '#fff' }} />,
        badge: 'ترقية',
        badgeBg: 'rgba(167,139,250,0.25)',
        badgeColor: '#e9d5ff',
        glow: 'rgba(139,92,246,0.3)',
      }
    : isDisbursement
    ? {
        bg: 'linear-gradient(135deg, #064e3b 0%, #065f46 50%, #047857 100%)',
        border: 'rgba(52,211,153,0.4)',
        iconBg: 'linear-gradient(135deg, #059669, #10b981)',
        iconShadow: '0 4px 12px rgba(16,185,129,0.5)',
        icon: <Banknote style={{ width: '1.25rem', height: '1.25rem', color: '#fff' }} />,
        badge: 'صرف مكافأة',
        badgeBg: 'rgba(52,211,153,0.2)',
        badgeColor: '#a7f3d0',
        glow: 'rgba(16,185,129,0.3)',
      }
    : {
        bg: 'linear-gradient(135deg, #78350f 0%, #92400e 50%, #b45309 100%)',
        border: 'rgba(251,191,36,0.4)',
        iconBg: 'linear-gradient(135deg, #d97706, #f59e0b)',
        iconShadow: '0 4px 12px rgba(245,158,11,0.5)',
        icon: <Trophy style={{ width: '1.25rem', height: '1.25rem', color: '#fff' }} />,
        badge: 'مكافأة',
        badgeBg: 'rgba(251,191,36,0.2)',
        badgeColor: '#fde68a',
        glow: 'rgba(245,158,11,0.3)',
      };

  return (
    <AnimatePresence>
      <motion.div
        key={latest.id}
        initial={{ opacity: 0, y: -20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -20, scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 300, damping: 25 }}
        style={{
          position: 'fixed',
          top: '5rem',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9998,
          width: '100%',
          maxWidth: '26rem',
          padding: '0 1rem',
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            pointerEvents: 'auto',
            background: config.bg,
            border: `1px solid ${config.border}`,
            borderRadius: '1rem',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.875rem',
            boxShadow: `0 8px 32px ${config.glow}, 0 2px 8px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.1)`,
            backdropFilter: 'blur(8px)',
          }}
        >
          {/* Icon */}
          <div
            style={{
              background: config.iconBg,
              boxShadow: config.iconShadow,
              borderRadius: '50%',
              width: '2.5rem',
              height: '2.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {config.icon}
          </div>

          {/* Content */}
          <div style={{ flex: 1, minWidth: 0 }}>
            {/* Badge */}
            <span
              style={{
                display: 'inline-block',
                background: config.badgeBg,
                color: config.badgeColor,
                fontSize: '0.65rem',
                fontWeight: 700,
                padding: '0.1rem 0.5rem',
                borderRadius: '999px',
                marginBottom: '0.3rem',
                letterSpacing: '0.05em',
                border: `1px solid ${config.border}`,
              }}
            >
              {config.badge}
            </span>
            {/* Message */}
            <p
              style={{
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.875rem',
                lineHeight: 1.4,
                margin: 0,
                textShadow: '0 1px 3px rgba(0,0,0,0.3)',
              }}
            >
              {latest.message}
            </p>
            {/* Time */}
            <p
              style={{
                color: 'rgba(255,255,255,0.6)',
                fontSize: '0.7rem',
                marginTop: '0.2rem',
                margin: '0.2rem 0 0',
              }}
            >
              {new Date(latest.created_at).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>

          {/* Stars decoration */}
          <Star
            style={{
              width: '0.875rem',
              height: '0.875rem',
              color: 'rgba(255,255,255,0.2)',
              flexShrink: 0,
              fill: 'currentColor',
            }}
          />

          {/* Close */}
          <button
            onClick={handleClose}
            style={{
              color: 'rgba(255,255,255,0.6)',
              background: 'rgba(255,255,255,0.1)',
              border: 'none',
              borderRadius: '50%',
              width: '1.75rem',
              height: '1.75rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
              transition: 'background 0.2s',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.2)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
          >
            <X style={{ width: '0.9rem', height: '0.9rem' }} />
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
