/**
 * Advanced Dark Mode Hook
 * Comprehensive theme management with persistence and system detection
 */

import { useState, useEffect, useCallback } from 'react';
import designSystemLogger from '../utils/design-system-logger.js';

const THEME_STORAGE_KEY = 'chat-portal-theme';
const THEME_ATTRIBUTE = 'data-theme';

export const useTheme = () => {
  const [theme, setTheme] = useState('light');
  const [isSystemDark, setIsSystemDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Detect system theme preference
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    setIsSystemDark(mediaQuery.matches);

    const handleSystemThemeChange = (e) => {
      setIsSystemDark(e.matches);
      designSystemLogger.log('INFO', 'System theme changed', { 
        isDark: e.matches,
        timestamp: new Date().toISOString()
      });
    };

    mediaQuery.addEventListener('change', handleSystemThemeChange);
    return () => mediaQuery.removeEventListener('change', handleSystemThemeChange);
  }, []);

  // Initialize theme from storage or system preference
  useEffect(() => {
    try {
      const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      
      if (storedTheme && (storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'auto')) {
        setTheme(storedTheme);
        designSystemLogger.log('INFO', 'Theme loaded from storage', { theme: storedTheme });
      } else {
        // Default to auto if no preference stored
        setTheme('auto');
        designSystemLogger.log('INFO', 'Using default auto theme');
      }
    } catch (error) {
      designSystemLogger.logError('Theme initialization', error);
      setTheme('light'); // Fallback to light theme
    }
    
    setMounted(true);
  }, []);

  // Apply theme to document
  useEffect(() => {
    if (!mounted) return;

    const effectiveTheme = theme === 'auto' 
      ? (isSystemDark ? 'dark' : 'light')
      : theme;

    try {
      // Apply theme attribute to document
      document.documentElement.setAttribute(THEME_ATTRIBUTE, effectiveTheme);
      
      // Apply theme class for CSS targeting
      document.documentElement.classList.remove('theme-light', 'theme-dark');
      document.documentElement.classList.add(`theme-${effectiveTheme}`);

      // Store theme preference
      localStorage.setItem(THEME_STORAGE_KEY, theme);

      designSystemLogger.log('INFO', 'Theme applied successfully', {
        requested_theme: theme,
        effective_theme: effectiveTheme,
        is_system_dark: isSystemDark
      });

    } catch (error) {
      designSystemLogger.logError('Theme application', error, { 
        theme,
        effectiveTheme 
      });
    }
  }, [theme, isSystemDark, mounted]);

  const toggleTheme = useCallback(() => {
    const themeOrder = ['light', 'dark', 'auto'];
    const currentIndex = themeOrder.indexOf(theme);
    const nextTheme = themeOrder[(currentIndex + 1) % themeOrder.length];
    
    setTheme(nextTheme);
    
    designSystemLogger.log('INFO', 'Theme toggled', {
      from: theme,
      to: nextTheme,
      user_action: true
    });
  }, [theme]);

  const setSpecificTheme = useCallback((newTheme) => {
    if (['light', 'dark', 'auto'].includes(newTheme)) {
      setTheme(newTheme);
      designSystemLogger.log('INFO', 'Theme set explicitly', {
        theme: newTheme,
        user_action: true
      });
    } else {
      designSystemLogger.log('WARN', 'Invalid theme requested', { 
        requested: newTheme,
        valid_options: ['light', 'dark', 'auto']
      });
    }
  }, []);

  const getEffectiveTheme = useCallback(() => {
    return theme === 'auto' 
      ? (isSystemDark ? 'dark' : 'light')
      : theme;
  }, [theme, isSystemDark]);

  const isDark = getEffectiveTheme() === 'dark';

  return {
    theme,
    isDark,
    isLight: !isDark,
    isAuto: theme === 'auto',
    isSystemDark,
    effectiveTheme: getEffectiveTheme(),
    mounted,
    toggleTheme,
    setTheme: setSpecificTheme,
    // Utility functions
    getThemeDisplayName: () => {
      const names = {
        light: 'Light Mode',
        dark: 'Dark Mode',
        auto: 'Auto (System)'
      };
      return names[theme] || theme;
    },
    getThemeIcon: () => {
      const icons = {
        light: '☀️',
        dark: '🌙',
        auto: '🔄'
      };
      return icons[theme] || '🎨';
    }
  };
};

export default useTheme;
