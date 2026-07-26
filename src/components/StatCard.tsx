'use client';

import React from 'react';

interface StatCardProps {
  title: string;
  value: number | string;
  icon: React.ReactNode;
  description?: string;
  accentColor?: string;
}

export default function StatCard({ title, value, icon, description, accentColor = '#3b82f6' }: StatCardProps) {
  return (
    <div className="glass-panel stat-card">
      <div>
        <span className="stat-label">{title}</span>
        <div className="stat-value" style={{ color: accentColor }}>
          {value}
        </div>
        {description && (
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
            {description}
          </span>
        )}
      </div>

      <div className="stat-icon" style={{ borderColor: accentColor, color: accentColor }}>
        {icon}
      </div>
    </div>
  );
}
