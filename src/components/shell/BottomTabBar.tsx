import React from 'react';
import type { LucideIcon } from 'lucide-react';

export interface TabDefinition {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

interface BottomTabBarProps {
  tabs: TabDefinition[];
  activeTab: string;
  onChange: (id: string) => void;
}

export const BottomTabBar: React.FC<BottomTabBarProps> = ({ tabs, activeTab, onChange }) => {
  return (
    <nav
      aria-label="Navegación principal"
      className="shrink-0 ios-glass border-t border-ink-obsidian/10 px-1.5 pt-2 pb-5 md:pb-6 safe-bottom z-30"
    >
      <div className="flex items-stretch justify-around">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              aria-current={active ? 'page' : undefined}
              className="relative flex-1 min-w-0 min-h-[48px] flex flex-col items-center justify-center gap-0.5 px-0.5 transition-colors active:scale-95"
            >
              <div className="relative">
                <Icon
                  className={`w-[21px] h-[21px] transition-colors ${
                    active ? 'text-terracotta' : 'text-ink-stone'
                  }`}
                  strokeWidth={active ? 2 : 1.5}
                />
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-terracotta text-linen-ivory text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {tab.badge > 9 ? '9+' : tab.badge}
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] leading-tight truncate max-w-full ${
                  active ? 'text-terracotta font-semibold' : 'text-ink-stone font-medium'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
