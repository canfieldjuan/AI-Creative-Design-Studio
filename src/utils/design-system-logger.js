/**
 * Design System Migration Logger
 * Robust logging for design token migrations and validations
 */

class DesignSystemLogger {
  constructor() {
    this.logs = [];
    this.config = null;
    this.loadConfig();
  }

  async loadConfig() {
    try {
      const configModule = await import('../config/design-system-config.yaml');
      this.config = configModule.default || {};
      this.log('INFO', 'Design system config loaded successfully');
    } catch (error) {
      this.log('ERROR', `Failed to load config: ${error.message}`);
      // Fallback config
      this.config = {
        logging: {
          level: 'INFO',
          log_migrations: true,
          log_validations: true
        }
      };
    }
  }

  log(level, message, data = null) {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level,
      message,
      data,
      component: 'DesignSystem'
    };

    this.logs.push(logEntry);
    
    // Console output with proper formatting
    const formattedMessage = `[${timestamp}] [${level}] ${message}`;
    
    switch (level) {
      case 'ERROR':
        console.error(formattedMessage, data || '');
        break;
      case 'WARN':
        console.warn(formattedMessage, data || '');
        break;
      case 'INFO':
        console.info(formattedMessage, data || '');
        break;
      case 'DEBUG':
        if (this.config?.environments?.development?.debug_mode) {
          console.debug(formattedMessage, data || '');
        }
        break;
      default:
        console.log(formattedMessage, data || '');
    }
  }

  logMigration(component, oldValue, newValue, status = 'SUCCESS') {
    if (!this.config?.logging?.log_migrations) return;
    
    this.log('INFO', `Migration: ${component}`, {
      old_value: oldValue,
      new_value: newValue,
      status,
      migration_type: 'TOKEN_REPLACEMENT'
    });
  }

  logValidation(rule, passed, details = null) {
    if (!this.config?.logging?.log_validations) return;
    
    const level = passed ? 'INFO' : 'WARN';
    this.log(level, `Validation: ${rule} ${passed ? 'PASSED' : 'FAILED'}`, details);
  }

  logError(operation, error, context = null) {
    this.log('ERROR', `Operation failed: ${operation}`, {
      error: error.message,
      stack: error.stack,
      context
    });
  }

  validateTokenUsage(cssContent, tokenName) {
    try {
      const tokenPattern = new RegExp(`var\\(--${tokenName}\\)`, 'g');
      const matches = cssContent.match(tokenPattern);
      const count = matches ? matches.length : 0;
      
      this.logValidation(`Token usage: ${tokenName}`, count > 0, {
        usage_count: count,
        token: tokenName
      });
      
      return count > 0;
    } catch (error) {
      this.logError('Token validation', error, { token: tokenName });
      return false;
    }
  }

  validateColorContrast(backgroundColor, textColor) {
    try {
      // Simple contrast validation - could be enhanced with actual color parsing
      const isValid = backgroundColor !== textColor;
      
      this.logValidation('Color contrast', isValid, {
        background: backgroundColor,
        text: textColor,
        ratio: isValid ? 'PASS' : 'FAIL'
      });
      
      return isValid;
    } catch (error) {
      this.logError('Color contrast validation', error);
      return false;
    }
  }

  exportLogs() {
    const exportData = {
      timestamp: new Date().toISOString(),
      total_logs: this.logs.length,
      logs: this.logs,
      config: this.config
    };
    
    this.log('INFO', 'Logs exported', { count: this.logs.length });
    return exportData;
  }

  clearLogs() {
    const count = this.logs.length;
    this.logs = [];
    this.log('INFO', `Cleared ${count} log entries`);
  }
}

// Create singleton instance
const designSystemLogger = new DesignSystemLogger();

export default designSystemLogger;
export { DesignSystemLogger };
